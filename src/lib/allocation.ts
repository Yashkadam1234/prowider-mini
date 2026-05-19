import { PrismaClient, Prisma } from '@prisma/client'

// ─── Mandatory Assignment Rules ───────────────────────────────────────────────
// For every new lead:
//   Service 1 → Provider 1 must always receive
//   Service 2 → Provider 5 must always receive
//   Service 3 → Provider 1 AND Provider 4 must always receive
export const MANDATORY_ASSIGNMENTS: Record<number, number[]> = {
  1: [1],
  2: [5],
  3: [1, 4],
}

// ─── Optional Pools (for round-robin fair distribution) ───────────────────────
// After mandatory providers, fill remaining slots from these pools
//   Service 1 → pool: [Provider 2, 3, 4]     (2 mandatory slots → need 2 from pool? No: 1 mandatory → need 2)
//   Service 2 → pool: [Provider 6, 7, 8]     (1 mandatory → need 2)
//   Service 3 → pool: [Provider 2, 3, 5, 6, 7, 8] (2 mandatory → need 1)
export const OPTIONAL_POOLS: Record<number, number[]> = {
  1: [2, 3, 4],
  2: [6, 7, 8],
  3: [2, 3, 5, 6, 7, 8],
}

// Total providers to assign per lead
const TOTAL_ASSIGNMENTS = 3

type TransactionClient = Omit<
  PrismaClient,
  '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'
>

export interface AssignmentResult {
  providerId: number
  providerName: string
  mandatory: boolean
}

/**
 * Core allocation function.
 * MUST be called inside a Prisma interactive transaction.
 *
 * Algorithm:
 * 1. Get mandatory providers for this service
 * 2. Filter out mandatory providers who are at quota
 * 3. Calculate how many optional providers needed (3 - valid mandatory count)
 * 4. Load AllocationState.poolPointer for this service (persisted round-robin position)
 * 5. Walk the optional pool from poolPointer, skip quota-exhausted providers
 * 6. Update poolPointer atomically in same transaction
 * 7. Create LeadAssignment records + increment provider counters
 * 8. Return assigned providers
 */
export async function assignProviders(
  serviceId: number,
  leadId: string,
  tx: TransactionClient
): Promise<AssignmentResult[]> {
  const mandatoryIds = MANDATORY_ASSIGNMENTS[serviceId] ?? []
  const optionalPool = OPTIONAL_POOLS[serviceId] ?? []

  // ─── Step 1: Fetch mandatory providers with quota info ──────────────────────
  const mandatoryProviders = await tx.provider.findMany({
    where: { id: { in: mandatoryIds } },
    select: { id: true, name: true, leadsReceivedThisMonth: true, monthlyQuota: true },
  })

  // ─── Step 2: Filter mandatory providers who still have quota ────────────────
  const validMandatory = mandatoryProviders.filter(
    (p) => p.leadsReceivedThisMonth < p.monthlyQuota
  )

  const assignedProviderIds = new Set<number>(validMandatory.map((p) => p.id))
  const slotsNeeded = TOTAL_ASSIGNMENTS - validMandatory.length

  // ─── Step 3: Load AllocationState (poolPointer) — locked within transaction ──
  const allocationState = await tx.allocationState.findUniqueOrThrow({
    where: { serviceId },
  })

  let pointer = allocationState.poolPointer
  const optionalAssigned: { id: number; name: string }[] = []

  // ─── Step 4: Walk optional pool with round-robin ────────────────────────────
  if (slotsNeeded > 0 && optionalPool.length > 0) {
    // Fetch all optional pool providers
    const poolProviders = await tx.provider.findMany({
      where: { id: { in: optionalPool } },
      select: { id: true, name: true, leadsReceivedThisMonth: true, monthlyQuota: true },
    })

    // Build ordered map: poolIndex → provider
    const orderedPool = optionalPool.map((pid) =>
      poolProviders.find((p) => p.id === pid)
    ).filter(Boolean) as typeof poolProviders

    let checked = 0
    while (optionalAssigned.length < slotsNeeded && checked < orderedPool.length) {
      const idx = pointer % orderedPool.length
      const candidate = orderedPool[idx]

      if (
        candidate &&
        !assignedProviderIds.has(candidate.id) &&
        candidate.leadsReceivedThisMonth < candidate.monthlyQuota
      ) {
        optionalAssigned.push({ id: candidate.id, name: candidate.name })
        assignedProviderIds.add(candidate.id)
        pointer = (idx + 1) % orderedPool.length
      } else {
        // Advance even if skipped to avoid infinite loop on same exhausted slot
        pointer = (idx + 1) % orderedPool.length
      }
      checked++
    }

    // ─── Step 5: Persist updated poolPointer atomically ──────────────────────
    await tx.allocationState.update({
      where: { serviceId },
      data: { poolPointer: pointer },
    })
  }

  // ─── Step 6: Combine final assignment list ───────────────────────────────────
  const finalAssignments: AssignmentResult[] = [
    ...validMandatory.map((p) => ({ providerId: p.id, providerName: p.name, mandatory: true })),
    ...optionalAssigned.map((p) => ({ providerId: p.id, providerName: p.name, mandatory: false })),
  ]

  if (finalAssignments.length === 0) {
    console.warn(`[allocation] No providers available for lead ${leadId} service ${serviceId}`)
    return []
  }

  // ─── Step 7: Create LeadAssignment records + increment counters ──────────────
  await Promise.all(
    finalAssignments.map((assignment) =>
      tx.leadAssignment.create({
        data: {
          leadId,
          providerId: assignment.providerId,
        },
      })
    )
  )

  await Promise.all(
    finalAssignments.map((assignment) =>
      tx.provider.update({
        where: { id: assignment.providerId },
        data: { leadsReceivedThisMonth: { increment: 1 } },
      })
    )
  )

  return finalAssignments
}

// ─── Shared lead creation function (used by both /api/leads and bulk test) ────
export interface LeadInput {
  customerName: string
  phone: string
  city: string
  serviceId: number
  description: string
}

export async function createLeadWithAssignment(
  input: LeadInput,
  prismaClient: PrismaClient
) {
  const result = await prismaClient.$transaction(
    async (tx) => {
      // Check duplicate at DB level (also enforced by unique constraint)
      const existing = await tx.lead.findUnique({
        where: { phone_serviceId: { phone: input.phone, serviceId: input.serviceId } },
      })
      if (existing) {
        const error = new Error('DUPLICATE_LEAD')
        throw error
      }

      // Create lead
      const lead = await tx.lead.create({
        data: {
          customerName: input.customerName,
          phone: input.phone,
          city: input.city,
          description: input.description,
          serviceId: input.serviceId,
        },
        include: { service: true },
      })

      // Assign providers
      const assignments = await assignProviders(input.serviceId, lead.id, tx)

      return { lead, assignments }
    },
    {
      // Serializable isolation prevents race conditions on AllocationState
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 10000,
      timeout: 15000,
    }
  )

  return result
}

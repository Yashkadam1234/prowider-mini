import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { createLeadWithAssignment } from '@/lib/allocation'
import { broadcastLeadUpdate } from '@/lib/sse'

export async function POST() {
  const timestamp = Date.now()
  const services = [1, 2, 3]

  // Generate 10 test leads with unique phones and rotating services
  const testLeads = Array.from({ length: 10 }, (_, i) => ({
    customerName: `Test Customer ${i + 1}`,
    phone: `${9000000000 + timestamp % 1000000 + i}`.slice(0, 10),
    city: ['Mumbai', 'Delhi', 'Bangalore', 'Chennai', 'Hyderabad'][i % 5],
    serviceId: services[i % 3],
    description: `Bulk test lead #${i + 1} generated at ${new Date().toISOString()}`,
  }))

  // Fire all 10 concurrently — this tests the concurrency safety
  const results = await Promise.allSettled(
    testLeads.map((lead) => createLeadWithAssignment(lead, prisma))
  )

  let successCount = 0
  let failedCount = 0
  const details: object[] = []

  for (let i = 0; i < results.length; i++) {
    const result = results[i]
    if (result.status === 'fulfilled') {
      successCount++
      details.push({
        index: i + 1,
        status: 'success',
        leadId: result.value.lead.id,
        phone: testLeads[i].phone,
        serviceId: testLeads[i].serviceId,
        assignedProviders: result.value.assignments.map((a) => ({
          id: a.providerId,
          name: a.providerName,
          mandatory: a.mandatory,
        })),
      })

      // Broadcast each created lead
      broadcastLeadUpdate({
        type: 'lead_assigned',
        lead: result.value.lead,
        assignedProviders: result.value.assignments,
      })
    } else {
      failedCount++
      details.push({
        index: i + 1,
        status: 'failed',
        phone: testLeads[i].phone,
        serviceId: testLeads[i].serviceId,
        reason: (result.reason as Error)?.message ?? 'Unknown error',
      })
    }
  }

  return NextResponse.json({
    success: true,
    summary: {
      total: 10,
      succeeded: successCount,
      failed: failedCount,
    },
    results: details,
  })
}

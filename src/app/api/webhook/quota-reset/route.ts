import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import prisma from '@/lib/prisma'
import { broadcastLeadUpdate } from '@/lib/sse'

const WebhookSchema = z.object({
  idempotencyKey: z.string().min(1, 'idempotencyKey is required'),
  eventType: z.literal('quota_reset'),
  providerId: z.number().int().optional(),
})

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()

    // Validate schema
    const parsed = WebhookSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid payload', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      )
    }

    const { idempotencyKey, eventType, providerId } = parsed.data

    // ── IDEMPOTENCY CHECK ──────────────────────────────────────────────────────
    // Check BEFORE doing anything. If this key was already processed, return early.
    const existing = await prisma.webhookEvent.findUnique({
      where: { id: idempotencyKey },
    })

    if (existing) {
      return NextResponse.json({
        success: true,
        alreadyProcessed: true,
        message: 'Webhook already processed — no changes made',
        processedAt: existing.processedAt,
      })
    }

    // ── PROCESS WEBHOOK IN TRANSACTION ────────────────────────────────────────
    // Insert WebhookEvent FIRST (within transaction) to act as a distributed lock.
    // If two concurrent requests slip through the check above, the DB unique
    // constraint on WebhookEvent.id will reject the second one (P2002).
    try {
      await prisma.$transaction(async (tx) => {
        // Insert event record FIRST — this is the idempotency lock
        await tx.webhookEvent.create({
          data: {
            id: idempotencyKey,
            eventType,
            payload: { providerId: providerId ?? null },
          },
        })

        // Reset quotas
        if (providerId !== undefined) {
          // Reset specific provider
          await tx.provider.update({
            where: { id: providerId },
            data: { leadsReceivedThisMonth: 0 },
          })
        } else {
          // Reset ALL providers
          await tx.provider.updateMany({
            data: { leadsReceivedThisMonth: 0 },
          })
          // Also reset allocation state pointers so round-robin restarts fresh
          await tx.allocationState.updateMany({
            data: { poolPointer: 0 },
          })
        }
      })
    } catch (txError: unknown) {
      const err = txError as { code?: string }
      // P2002 = unique constraint violation on WebhookEvent.id
      // This means a concurrent request already processed this key
      if (err.code === 'P2002') {
        return NextResponse.json({
          success: true,
          alreadyProcessed: true,
          message: 'Webhook already processed (concurrent) — no changes made',
        })
      }
      throw txError
    }

    // Broadcast dashboard refresh
    broadcastLeadUpdate({ type: 'quota_reset' })

    return NextResponse.json({
      success: true,
      alreadyProcessed: false,
      message: providerId
        ? `Quota reset for Provider ${providerId}`
        : 'All provider quotas reset to 10',
      processedAt: new Date().toISOString(),
    })
  } catch (error) {
    console.error('[POST /api/webhook/quota-reset]', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

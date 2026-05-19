import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import prisma from '@/lib/prisma'
import { createLeadWithAssignment } from '@/lib/allocation'
import { broadcastLeadUpdate } from '@/lib/sse'

const LeadSchema = z.object({
  customerName: z.string().min(2, 'Name must be at least 2 characters'),
  phone: z
    .string()
    .regex(/^\d{10}$/, 'Phone number must be exactly 10 digits'),
  city: z.string().min(2, 'City must be at least 2 characters'),
  serviceId: z.number().int().min(1).max(3),
  description: z.string().min(10, 'Description must be at least 10 characters'),
})

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()

    // Validate input
    const parsed = LeadSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'Validation failed',
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 422 }
      )
    }

    const { customerName, phone, city, serviceId, description } = parsed.data

    // Create lead + assign providers (atomic transaction)
    const { lead, assignments } = await createLeadWithAssignment(
      { customerName, phone, city, serviceId, description },
      prisma
    )

    // Fetch full lead data for broadcast
    const fullLead = await prisma.lead.findUnique({
      where: { id: lead.id },
      include: {
        service: true,
        assignments: {
          include: { provider: true },
        },
      },
    })

    // Broadcast to all connected dashboard SSE clients
    broadcastLeadUpdate({
      type: 'lead_assigned',
      lead: fullLead,
      assignedProviders: assignments,
    })

    return NextResponse.json(
      {
        success: true,
        lead: fullLead,
        assignedProviders: assignments,
      },
      { status: 201 }
    )
  } catch (error: unknown) {
    const err = error as Error & { code?: string }

    // Duplicate lead (unique constraint or our manual check)
    if (
      err.message === 'DUPLICATE_LEAD' ||
      err.code === 'P2002'
    ) {
      return NextResponse.json(
        { error: 'You have already submitted a lead for this service.' },
        { status: 409 }
      )
    }

    console.error('[POST /api/leads] Error:', err)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function GET() {
  try {
    const leads = await prisma.lead.findMany({
      include: {
        service: true,
        assignments: {
          include: { provider: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json(leads)
  } catch (error) {
    console.error('[GET /api/leads]', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

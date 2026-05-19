import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function GET() {
  try {
    const providers = await prisma.provider.findMany({
      orderBy: { id: 'asc' },
      include: {
        assignments: {
          orderBy: { assignedAt: 'desc' },
          include: {
            lead: {
              include: { service: true },
            },
          },
        },
      },
    })

    const enriched = providers.map((p) => ({
      id: p.id,
      name: p.name,
      monthlyQuota: p.monthlyQuota,
      leadsReceivedThisMonth: p.leadsReceivedThisMonth,
      remainingQuota: Math.max(0, p.monthlyQuota - p.leadsReceivedThisMonth),
      assignments: p.assignments.map((a) => ({
        id: a.id,
        assignedAt: a.assignedAt,
        lead: {
          id: a.lead.id,
          customerName: a.lead.customerName,
          phone: a.lead.phone,
          city: a.lead.city,
          description: a.lead.description,
          service: a.lead.service,
          createdAt: a.lead.createdAt,
        },
      })),
    }))

    return NextResponse.json(enriched)
  } catch (error) {
    console.error('[GET /api/dashboard]', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

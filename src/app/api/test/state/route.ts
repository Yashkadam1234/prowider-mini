import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'

export async function GET() {
  try {
    const [allocationStates, providers] = await Promise.all([
      prisma.allocationState.findMany({
        include: { service: true },
        orderBy: { serviceId: 'asc' },
      }),
      prisma.provider.findMany({
        orderBy: { id: 'asc' },
        select: {
          id: true,
          name: true,
          monthlyQuota: true,
          leadsReceivedThisMonth: true,
        },
      }),
    ])

    return NextResponse.json({
      allocationStates: allocationStates.map((s) => ({
        serviceId: s.serviceId,
        serviceName: s.service.name,
        poolPointer: s.poolPointer,
        updatedAt: s.updatedAt,
      })),
      providers: providers.map((p) => ({
        ...p,
        remainingQuota: p.monthlyQuota - p.leadsReceivedThisMonth,
      })),
    })
  } catch (error) {
    console.error('[GET /api/test/state]', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

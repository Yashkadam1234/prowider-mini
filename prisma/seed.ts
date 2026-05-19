import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  console.log('🌱 Seeding database...')

  // Seed Services
  const services = [
    { id: 1, name: 'Service 1' },
    { id: 2, name: 'Service 2' },
    { id: 3, name: 'Service 3' },
  ]

  for (const service of services) {
    await prisma.service.upsert({
      where: { id: service.id },
      update: { name: service.name },
      create: service,
    })
  }
  console.log('✅ Services seeded')

  // Seed Providers
  const providers = [
    { id: 1, name: 'Provider 1', monthlyQuota: 10, leadsReceivedThisMonth: 0 },
    { id: 2, name: 'Provider 2', monthlyQuota: 10, leadsReceivedThisMonth: 0 },
    { id: 3, name: 'Provider 3', monthlyQuota: 10, leadsReceivedThisMonth: 0 },
    { id: 4, name: 'Provider 4', monthlyQuota: 10, leadsReceivedThisMonth: 0 },
    { id: 5, name: 'Provider 5', monthlyQuota: 10, leadsReceivedThisMonth: 0 },
    { id: 6, name: 'Provider 6', monthlyQuota: 10, leadsReceivedThisMonth: 0 },
    { id: 7, name: 'Provider 7', monthlyQuota: 10, leadsReceivedThisMonth: 0 },
    { id: 8, name: 'Provider 8', monthlyQuota: 10, leadsReceivedThisMonth: 0 },
  ]

  for (const provider of providers) {
    await prisma.provider.upsert({
      where: { id: provider.id },
      update: { name: provider.name },
      create: provider,
    })
  }
  console.log('✅ Providers seeded')

  // Seed AllocationState (one per service)
  for (const service of services) {
    await prisma.allocationState.upsert({
      where: { serviceId: service.id },
      update: {},
      create: { serviceId: service.id, poolPointer: 0 },
    })
  }
  console.log('✅ Allocation states seeded')

  console.log('🎉 Seeding complete!')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })

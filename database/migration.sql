-- ============================================================
-- PROWIDER MINI — Prisma Migration (auto-generated equivalent)
-- This is what Prisma generates under prisma/migrations/
-- You can run this manually if not using Prisma CLI
-- ============================================================

-- CreateTable: services
CREATE TABLE IF NOT EXISTS "services" (
    "id"        SERIAL NOT NULL,
    "name"      TEXT   NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "services_pkey" PRIMARY KEY ("id")
);

-- CreateTable: providers
CREATE TABLE IF NOT EXISTS "providers" (
    "id"                     SERIAL NOT NULL,
    "name"                   TEXT   NOT NULL,
    "monthlyQuota"           INTEGER NOT NULL DEFAULT 10,
    "leadsReceivedThisMonth" INTEGER NOT NULL DEFAULT 0,
    "createdAt"              TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "providers_pkey" PRIMARY KEY ("id")
);

-- CreateTable: leads
CREATE TABLE IF NOT EXISTS "leads" (
    "id"           TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "phone"        TEXT NOT NULL,
    "city"         TEXT NOT NULL,
    "description"  TEXT NOT NULL,
    "serviceId"    INTEGER NOT NULL,
    "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "leads_pkey" PRIMARY KEY ("id")
);

-- CreateTable: lead_assignments
CREATE TABLE IF NOT EXISTS "lead_assignments" (
    "id"         TEXT NOT NULL,
    "leadId"     TEXT NOT NULL,
    "providerId" INTEGER NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "lead_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable: allocation_states
CREATE TABLE IF NOT EXISTS "allocation_states" (
    "id"          SERIAL NOT NULL,
    "serviceId"   INTEGER NOT NULL,
    "poolPointer" INTEGER NOT NULL DEFAULT 0,
    "updatedAt"   TIMESTAMP(3) NOT NULL,
    CONSTRAINT "allocation_states_pkey" PRIMARY KEY ("id")
);

-- CreateTable: webhook_events
CREATE TABLE IF NOT EXISTS "webhook_events" (
    "id"          TEXT NOT NULL,
    "eventType"   TEXT NOT NULL,
    "payload"     JSONB NOT NULL,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: unique service name
CREATE UNIQUE INDEX IF NOT EXISTS "services_name_key" ON "services"("name");

-- CreateIndex: unique provider name
CREATE UNIQUE INDEX IF NOT EXISTS "providers_name_key" ON "providers"("name");

-- CreateIndex: unique phone + service (no duplicate leads)
CREATE UNIQUE INDEX IF NOT EXISTS "leads_phone_serviceId_key" ON "leads"("phone", "serviceId");

-- CreateIndex: unique lead + provider assignment
CREATE UNIQUE INDEX IF NOT EXISTS "lead_assignments_leadId_providerId_key" ON "lead_assignments"("leadId", "providerId");

-- CreateIndex: unique serviceId in allocation
CREATE UNIQUE INDEX IF NOT EXISTS "allocation_states_serviceId_key" ON "allocation_states"("serviceId");

-- AddForeignKey: leads → services
ALTER TABLE "leads" ADD CONSTRAINT "leads_serviceId_fkey"
    FOREIGN KEY ("serviceId") REFERENCES "services"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey: lead_assignments → leads
ALTER TABLE "lead_assignments" ADD CONSTRAINT "lead_assignments_leadId_fkey"
    FOREIGN KEY ("leadId") REFERENCES "leads"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey: lead_assignments → providers
ALTER TABLE "lead_assignments" ADD CONSTRAINT "lead_assignments_providerId_fkey"
    FOREIGN KEY ("providerId") REFERENCES "providers"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey: allocation_states → services
ALTER TABLE "allocation_states" ADD CONSTRAINT "allocation_states_serviceId_fkey"
    FOREIGN KEY ("serviceId") REFERENCES "services"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- ============================================================
-- PROWIDER MINI — Complete PostgreSQL Setup Script
-- Run this in psql or any PostgreSQL client (pgAdmin, DBeaver, etc.)
-- ============================================================
-- USAGE:
--   1. Create your database first (skip if already created):
--      CREATE DATABASE prowider_mini;
--   2. Connect to it:
--      \c prowider_mini
--   3. Paste and run this entire script
-- ============================================================


-- ────────────────────────────────────────────────────────────
-- STEP 0: Drop tables if re-running (safe to skip on first run)
-- ────────────────────────────────────────────────────────────
DROP TABLE IF EXISTS webhook_events CASCADE;
DROP TABLE IF EXISTS allocation_states CASCADE;
DROP TABLE IF EXISTS lead_assignments CASCADE;
DROP TABLE IF EXISTS leads CASCADE;
DROP TABLE IF EXISTS providers CASCADE;
DROP TABLE IF EXISTS services CASCADE;


-- ────────────────────────────────────────────────────────────
-- STEP 1: Create Tables
-- ────────────────────────────────────────────────────────────

-- 1. services
CREATE TABLE services (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(255) NOT NULL UNIQUE,
    "createdAt" TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 2. providers
CREATE TABLE providers (
    id                       SERIAL PRIMARY KEY,
    name                     VARCHAR(255) NOT NULL UNIQUE,
    "monthlyQuota"           INT          NOT NULL DEFAULT 10,
    "leadsReceivedThisMonth" INT          NOT NULL DEFAULT 0,
    "createdAt"              TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 3. leads
--    UNIQUE (phone, "serviceId") enforces: same phone cannot submit same service twice
CREATE TABLE leads (
    id             UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    "customerName" VARCHAR(255) NOT NULL,
    phone          VARCHAR(20)  NOT NULL,
    city           VARCHAR(255) NOT NULL,
    description    TEXT         NOT NULL,
    "serviceId"    INT          NOT NULL REFERENCES services(id) ON DELETE RESTRICT,
    "createdAt"    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_lead_phone_service UNIQUE (phone, "serviceId")
);

-- 4. lead_assignments
--    UNIQUE (leadId, providerId) prevents same provider assigned twice to same lead
CREATE TABLE lead_assignments (
    id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    "leadId"     UUID        NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    "providerId" INT         NOT NULL REFERENCES providers(id) ON DELETE RESTRICT,
    "assignedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_assignment_lead_provider UNIQUE ("leadId", "providerId")
);

-- 5. allocation_states
--    Persists round-robin pointer per service pool (survives server restart)
CREATE TABLE allocation_states (
    id           SERIAL PRIMARY KEY,
    "serviceId"  INT         NOT NULL UNIQUE REFERENCES services(id) ON DELETE CASCADE,
    "poolPointer" INT        NOT NULL DEFAULT 0,
    "updatedAt"  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. webhook_events
--    Idempotency table — stores processed webhook keys to prevent double-processing
CREATE TABLE webhook_events (
    id             VARCHAR(255) PRIMARY KEY,   -- idempotency key (UUID from caller)
    "eventType"    VARCHAR(100) NOT NULL,
    payload        JSONB        NOT NULL DEFAULT '{}',
    "processedAt"  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);


-- ────────────────────────────────────────────────────────────
-- STEP 2: Indexes (performance)
-- ────────────────────────────────────────────────────────────

-- Fast lookup: leads by service
CREATE INDEX idx_leads_service_id ON leads("serviceId");

-- Fast lookup: leads by phone (for duplicate check)
CREATE INDEX idx_leads_phone ON leads(phone);

-- Fast lookup: assignments by lead
CREATE INDEX idx_assignments_lead_id ON lead_assignments("leadId");

-- Fast lookup: assignments by provider
CREATE INDEX idx_assignments_provider_id ON lead_assignments("providerId");

-- Fast lookup: recent leads (dashboard)
CREATE INDEX idx_leads_created_at ON leads("createdAt" DESC);

-- Fast lookup: recent assignments
CREATE INDEX idx_assignments_assigned_at ON lead_assignments("assignedAt" DESC);


-- ────────────────────────────────────────────────────────────
-- STEP 3: Seed Data
-- ────────────────────────────────────────────────────────────

-- Services
INSERT INTO services (id, name, "createdAt") VALUES
    (1, 'Service 1', NOW()),
    (2, 'Service 2', NOW()),
    (3, 'Service 3', NOW())
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;

-- Reset sequence after explicit ID insert
SELECT setval('services_id_seq', (SELECT MAX(id) FROM services));

-- Providers (8 total, each with 10 quota)
INSERT INTO providers (id, name, "monthlyQuota", "leadsReceivedThisMonth", "createdAt") VALUES
    (1, 'Provider 1', 10, 0, NOW()),
    (2, 'Provider 2', 10, 0, NOW()),
    (3, 'Provider 3', 10, 0, NOW()),
    (4, 'Provider 4', 10, 0, NOW()),
    (5, 'Provider 5', 10, 0, NOW()),
    (6, 'Provider 6', 10, 0, NOW()),
    (7, 'Provider 7', 10, 0, NOW()),
    (8, 'Provider 8', 10, 0, NOW())
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    "monthlyQuota" = EXCLUDED."monthlyQuota";

-- Reset sequence
SELECT setval('providers_id_seq', (SELECT MAX(id) FROM providers));

-- Allocation States (one row per service — tracks round-robin position)
INSERT INTO allocation_states ("serviceId", "poolPointer", "updatedAt") VALUES
    (1, 0, NOW()),
    (2, 0, NOW()),
    (3, 0, NOW())
ON CONFLICT ("serviceId") DO NOTHING;


-- ────────────────────────────────────────────────────────────
-- STEP 4: Verify Setup
-- ────────────────────────────────────────────────────────────

SELECT '=== SETUP COMPLETE ===' AS status;

SELECT 'services' AS table_name, COUNT(*) AS row_count FROM services
UNION ALL
SELECT 'providers', COUNT(*) FROM providers
UNION ALL
SELECT 'allocation_states', COUNT(*) FROM allocation_states
UNION ALL
SELECT 'leads', COUNT(*) FROM leads
UNION ALL
SELECT 'lead_assignments', COUNT(*) FROM lead_assignments
UNION ALL
SELECT 'webhook_events', COUNT(*) FROM webhook_events;


-- ────────────────────────────────────────────────────────────
-- USEFUL QUERIES (for debugging / verification)
-- ────────────────────────────────────────────────────────────

-- View all leads with their assigned providers:
-- SELECT
--     l.id,
--     l."customerName",
--     l.phone,
--     l.city,
--     s.name AS service,
--     STRING_AGG(p.name, ', ' ORDER BY p.id) AS assigned_providers,
--     COUNT(la.id) AS provider_count,
--     l."createdAt"
-- FROM leads l
-- JOIN services s ON l."serviceId" = s.id
-- JOIN lead_assignments la ON la."leadId" = l.id
-- JOIN providers p ON la."providerId" = p.id
-- GROUP BY l.id, l."customerName", l.phone, l.city, s.name, l."createdAt"
-- ORDER BY l."createdAt" DESC;

-- View current provider quotas:
-- SELECT
--     id,
--     name,
--     "monthlyQuota",
--     "leadsReceivedThisMonth",
--     "monthlyQuota" - "leadsReceivedThisMonth" AS remaining
-- FROM providers
-- ORDER BY id;

-- View allocation state (round-robin pointers):
-- SELECT
--     ast.id,
--     s.name AS service,
--     ast."poolPointer",
--     ast."updatedAt"
-- FROM allocation_states ast
-- JOIN services s ON ast."serviceId" = s.id;

-- Reset all quotas manually (use webhook in app instead):
-- UPDATE providers SET "leadsReceivedThisMonth" = 0;
-- UPDATE allocation_states SET "poolPointer" = 0;

-- Clear all leads and assignments (for testing):
-- TRUNCATE lead_assignments, leads, webhook_events RESTART IDENTITY CASCADE;
-- UPDATE providers SET "leadsReceivedThisMonth" = 0;
-- UPDATE allocation_states SET "poolPointer" = 0;

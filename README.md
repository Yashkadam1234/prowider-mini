# Prowider Mini — Lead Distribution System

A production-grade lead generation and distribution platform built with Next.js 14, PostgreSQL, and Prisma.

## Live Demo
> Add your Vercel URL here after deployment

---

## Tech Stack
- **Next.js 14** (App Router, TypeScript)
- **PostgreSQL** + **Prisma ORM**
- **Server-Sent Events** (real-time dashboard)
- **Tailwind CSS** (styling)
- **Zod** (validation)
- **Vercel** (deployment)

---

## Quick Start (Local)

### Prerequisites
- Node.js 18+
- PostgreSQL running locally OR a free Neon/Supabase account

### 1. Clone & Install
```bash
git clone https://github.com/YOUR_USERNAME/prowider-mini.git
cd prowider-mini
npm install
```

### 2. Environment Setup
```bash
cp .env.example .env.local
# Edit .env.local and fill in your DATABASE_URL
```

### Option A: Use Prisma (Recommended)
```bash
# Generate Prisma client
npx prisma generate

# Run migrations (creates all tables)
npx prisma migrate dev --name init

# Seed the database (services, providers, allocation states)
npx prisma db seed
```

### Option B: Manual SQL (if not using Prisma CLI)
```bash
# Connect to PostgreSQL and run:
psql -U postgres -d prowider_mini -f database/setup.sql
```

### 3. Run Development Server
```bash
npm run dev
# Open http://localhost:3000
```

---

## Routes

| Route | Description |
|-------|-------------|
| `/request-service` | Customer lead submission form |
| `/dashboard` | Real-time provider dashboard |
| `/test-tools` | Internal testing panel (not in nav) |

---

## PostgreSQL Setup (Manual Queries)

If you are managing PostgreSQL manually, here are the key queries:

### Create Database
```sql
CREATE DATABASE prowider_mini;
\c prowider_mini
```

### Run Full Setup
```sql
-- Run the complete script:
\i database/setup.sql
```

### Verify Data
```sql
-- Check all tables seeded
SELECT 'services' AS tbl, COUNT(*) FROM services
UNION ALL SELECT 'providers', COUNT(*) FROM providers
UNION ALL SELECT 'allocation_states', COUNT(*) FROM allocation_states;

-- Should return: 3 services, 8 providers, 3 allocation states
```

### View Lead Assignments
```sql
SELECT
    l."customerName",
    l.phone,
    s.name AS service,
    STRING_AGG(p.name, ', ' ORDER BY p.id) AS providers,
    COUNT(la.id) AS total_providers,
    l."createdAt"
FROM leads l
JOIN services s ON l."serviceId" = s.id
JOIN lead_assignments la ON la."leadId" = l.id
JOIN providers p ON la."providerId" = p.id
GROUP BY l.id, l."customerName", l.phone, s.name, l."createdAt"
ORDER BY l."createdAt" DESC;
```

### Check Provider Quotas
```sql
SELECT
    id, name,
    "monthlyQuota",
    "leadsReceivedThisMonth",
    "monthlyQuota" - "leadsReceivedThisMonth" AS remaining
FROM providers ORDER BY id;
```

### Check Round-Robin State
```sql
SELECT ast.*, s.name AS service
FROM allocation_states ast
JOIN services s ON ast."serviceId" = s.id;
```

### Reset All Quotas Manually
```sql
-- Use the webhook at /test-tools instead, but this works too:
UPDATE providers SET "leadsReceivedThisMonth" = 0;
UPDATE allocation_states SET "poolPointer" = 0;
```

### Clear All Test Data
```sql
TRUNCATE lead_assignments, leads, webhook_events RESTART IDENTITY CASCADE;
UPDATE providers SET "leadsReceivedThisMonth" = 0;
UPDATE allocation_states SET "poolPointer" = 0;
```

---

## Architecture

### Allocation Algorithm

**Mandatory assignments** (always assigned first):
- Service 1 → Provider 1
- Service 2 → Provider 5
- Service 3 → Provider 1 + Provider 4

**Optional pools** (round-robin, fills remaining slots to total 3):
- Service 1 pool: [Provider 2, 3, 4]
- Service 2 pool: [Provider 6, 7, 8]
- Service 3 pool: [Provider 2, 3, 5, 6, 7, 8]

**Algorithm steps** (all inside a single Prisma transaction):
1. Load mandatory providers, filter out quota-exhausted ones
2. Calculate remaining slots needed (3 - valid mandatory count)
3. Load `AllocationState.poolPointer` for this service
4. Walk the pool starting from pointer, skip quota-exhausted or already-assigned providers
5. Advance pointer by slots filled, save back to `AllocationState`
6. Create `LeadAssignment` records + increment `leadsReceivedThisMonth`

The `poolPointer` persists in the database, so round-robin fairness survives server restarts.

### Concurrency Handling

- All lead creation + assignment wrapped in a single **Prisma interactive transaction** with `Serializable` isolation level
- `UNIQUE (phone, serviceId)` constraint on `leads` table prevents duplicate leads at DB level
- `UNIQUE (leadId, providerId)` constraint on `lead_assignments` prevents duplicate assignments
- Serializable transactions prevent two concurrent requests from reading the same `poolPointer` and advancing it the same amount
- `Promise.allSettled()` used in bulk test to handle partial failures without crashing

### Webhook Idempotency

1. Each webhook call must include a unique `idempotencyKey` (UUID)
2. System checks `webhook_events` table for the key **before** any processing
3. If found: return `alreadyProcessed: true` immediately — no side effects
4. If not found: insert `WebhookEvent` record **first** (within transaction), then reset quotas
5. If two concurrent requests slip through step 2, the DB `PRIMARY KEY` on `webhook_events.id` rejects the second insert (P2002 error → caught → return `alreadyProcessed`)

This guarantees: calling the webhook N times with the same key resets quota exactly once.

### Real-Time Updates

- Dashboard opens a persistent `EventSource` connection to `GET /api/sse`
- Server maintains a `Set<ReadableStreamDefaultController>` of active connections
- When a lead is created (after transaction commits), `broadcastLeadUpdate()` pushes SSE message to all connected clients
- Dashboard receives the event and re-fetches `/api/dashboard`
- Heartbeat sent every 25s to prevent proxy timeouts
- Client auto-reconnects after 3s on disconnect

---

## Deployment (Vercel + Neon)

### 1. Set Up Neon PostgreSQL (Free)
1. Go to [neon.tech](https://neon.tech) → Create account → New project
2. Copy the connection string (looks like: `postgresql://user:pass@ep-xxx.neon.tech/prowider_mini?sslmode=require`)

### 2. Push to GitHub
```bash
git init
git add .
git commit -m "feat: initial prowider mini implementation"
git remote add origin https://github.com/YOUR_USERNAME/prowider-mini.git
git push -u origin main
```

### 3. Deploy on Vercel
1. Go to [vercel.com](https://vercel.com) → Import Git Repository
2. Add environment variable: `DATABASE_URL` = your Neon connection string
3. Deploy (build command from `vercel.json` runs migrations automatically)

### 4. Seed Production Database
```bash
# After deployment, run seed against production DB:
DATABASE_URL="your-neon-connection-string" npx prisma db seed
```

---

## API Reference

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/leads` | Create lead + trigger allocation |
| GET | `/api/leads` | List all leads |
| GET | `/api/services` | List all services |
| GET | `/api/dashboard` | All providers with assignments |
| GET | `/api/sse` | SSE stream for real-time updates |
| POST | `/api/webhook/quota-reset` | Reset provider quotas (idempotent) |
| POST | `/api/test/bulk-leads` | Generate 10 concurrent leads |
| GET | `/api/test/state` | View allocation state + provider quotas |

---

## Business Rules Implemented

✅ Exactly 3 providers assigned per lead  
✅ Mandatory provider rules per service  
✅ Round-robin fair distribution from optional pools  
✅ Pool pointer persists in DB (survives restart)  
✅ Monthly quota respected (skip exhausted providers)  
✅ Duplicate phone+service blocked at DB level  
✅ Real-time dashboard via SSE  
✅ Webhook idempotency via `WebhookEvent` table  
✅ Concurrency safe via Serializable transactions  
✅ Quota reset ONLY via webhook  

---

## Assumptions & Limitations

- SSE uses in-process `Set` — for multi-instance production, replace with Redis pub/sub
- `Serializable` isolation may cause transaction retries under very high load — acceptable for this use case
- Seed data must be inserted before first use
- Webhook `idempotencyKey` must be supplied by the caller (simulated payment gateway)

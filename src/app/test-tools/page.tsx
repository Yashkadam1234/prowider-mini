'use client'

import { useState, useEffect } from 'react'
import { v4 as uuidv4 } from 'uuid'

interface AllocationState {
  serviceId: number
  serviceName: string
  poolPointer: number
  updatedAt: string
}

interface ProviderState {
  id: number
  name: string
  monthlyQuota: number
  leadsReceivedThisMonth: number
  remainingQuota: number
}

interface SystemState {
  allocationStates: AllocationState[]
  providers: ProviderState[]
}

interface BulkResult {
  index: number
  status: 'success' | 'failed'
  leadId?: string
  phone?: string
  serviceId?: number
  assignedProviders?: { id: number; name: string; mandatory: boolean }[]
  reason?: string
}

interface LogEntry {
  id: string
  time: string
  type: 'success' | 'error' | 'info' | 'warning'
  message: string
  detail?: string
}

function log(
  setLogs: React.Dispatch<React.SetStateAction<LogEntry[]>>,
  type: LogEntry['type'],
  message: string,
  detail?: string
) {
  setLogs((prev) => [
    {
      id: uuidv4(),
      time: new Date().toLocaleTimeString(),
      type,
      message,
      detail,
    },
    ...prev.slice(0, 49),
  ])
}

export default function TestToolsPage() {
  const [systemState, setSystemState] = useState<SystemState | null>(null)
  const [stateLoading, setStateLoading] = useState(false)
  const [webhookLoading, setWebhookLoading] = useState(false)
  const [bulkLoading, setBulkLoading] = useState(false)
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [lastBulkResult, setLastBulkResult] = useState<{
    summary: { total: number; succeeded: number; failed: number }
    results: BulkResult[]
  } | null>(null)

  const addLog = (type: LogEntry['type'], message: string, detail?: string) =>
    log(setLogs, type, message, detail)

  const fetchState = async () => {
    setStateLoading(true)
    try {
      const res = await fetch('/api/test/state')
      const data = await res.json()
      setSystemState(data)
    } catch {
      addLog('error', 'Failed to fetch system state')
    } finally {
      setStateLoading(false)
    }
  }

  useEffect(() => {
    fetchState()
  }, [])

  // ── Webhook: Reset All Quotas ──────────────────────────────────────────────
  const handleResetQuota = async () => {
    const key = uuidv4()
    setWebhookLoading(true)
    addLog('info', `Sending quota reset webhook`, `idempotencyKey: ${key}`)

    try {
      const res = await fetch('/api/webhook/quota-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idempotencyKey: key, eventType: 'quota_reset' }),
      })
      const data = await res.json()

      if (data.alreadyProcessed) {
        addLog('warning', 'Already processed', JSON.stringify(data))
      } else {
        addLog('success', 'Quota reset successful!', data.message)
      }
      fetchState()
    } catch {
      addLog('error', 'Webhook call failed')
    } finally {
      setWebhookLoading(false)
    }
  }

  // ── Webhook: Idempotency Test ─────────────────────────────────────────────
  const handleIdempotencyTest = async () => {
    const key = uuidv4()
    setWebhookLoading(true)
    addLog('info', `Testing idempotency — sending same key 3 times`, `Key: ${key}`)

    try {
      const calls = await Promise.allSettled(
        [1, 2, 3].map((n) =>
          fetch('/api/webhook/quota-reset', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idempotencyKey: key, eventType: 'quota_reset' }),
          }).then((r) => r.json())
        )
      )

      let processed = 0
      let alreadyProcessed = 0

      calls.forEach((result, i) => {
        if (result.status === 'fulfilled') {
          if (result.value.alreadyProcessed) {
            alreadyProcessed++
            addLog('warning', `Call ${i + 1}: Already processed (correct!)`, JSON.stringify(result.value))
          } else {
            processed++
            addLog('success', `Call ${i + 1}: Processed`, result.value.message)
          }
        } else {
          addLog('error', `Call ${i + 1}: Failed`)
        }
      })

      addLog(
        processed === 1 && alreadyProcessed === 2 ? 'success' : 'error',
        `Idempotency result: ${processed} processed, ${alreadyProcessed} already-processed`,
        processed === 1 && alreadyProcessed === 2
          ? '✅ PASS: Quota was reset exactly once'
          : '❌ FAIL: Expected 1 processed and 2 already-processed'
      )

      fetchState()
    } catch {
      addLog('error', 'Idempotency test failed')
    } finally {
      setWebhookLoading(false)
    }
  }

  // ── Concurrency Test: Bulk Leads ─────────────────────────────────────────
  const handleBulkLeads = async () => {
    setBulkLoading(true)
    setLastBulkResult(null)
    addLog('info', 'Firing 10 leads simultaneously...')

    try {
      const res = await fetch('/api/test/bulk-leads', { method: 'POST' })
      const data = await res.json()
      setLastBulkResult(data)

      addLog(
        data.summary.failed === 0 ? 'success' : 'warning',
        `Bulk test complete: ${data.summary.succeeded} succeeded, ${data.summary.failed} failed`,
        `Total: ${data.summary.total}`
      )

      data.results.forEach((r: BulkResult) => {
        if (r.status === 'success') {
          addLog(
            'success',
            `Lead ${r.index}: Assigned to ${r.assignedProviders?.map((p) => p.name).join(', ')}`,
            `Phone: ${r.phone} | Service: ${r.serviceId}`
          )
        } else {
          addLog('error', `Lead ${r.index}: ${r.reason}`, `Phone: ${r.phone}`)
        }
      })

      fetchState()
    } catch {
      addLog('error', 'Bulk leads test failed')
    } finally {
      setBulkLoading(false)
    }
  }

  const logColors = {
    success: 'text-[#4ade80]',
    error: 'text-red-400',
    info: 'text-[#818cf8]',
    warning: 'text-[#facc15]',
  }

  const logBg = {
    success: 'bg-[#4ade80]/5 border-[#4ade80]/20',
    error: 'bg-red-500/5 border-red-500/20',
    info: 'bg-[#818cf8]/5 border-[#818cf8]/20',
    warning: 'bg-[#facc15]/5 border-[#facc15]/20',
  }

  return (
    <div className="max-w-7xl mx-auto px-6 py-10">
      {/* Header */}
      <div className="mb-8 fade-up">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#f97316]/10 border border-[#f97316]/20 text-[#f97316] text-xs font-medium mb-4">
          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
          </svg>
          Internal Testing Panel
        </div>
        <h1 className="text-3xl font-bold text-white tracking-tight">Test Tools</h1>
        <p className="text-[#888896] text-sm mt-1">
          Not linked from navigation — for internal evaluation only.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Controls */}
        <div className="lg:col-span-1 space-y-5">
          {/* Webhook: Reset Quota */}
          <div className="bg-[#17171c] border border-white/7 rounded-2xl p-5 fade-up">
            <h2 className="text-sm font-bold text-white mb-1 flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-[#4ade80]/10 flex items-center justify-center">
                <svg className="w-3 h-3 text-[#4ade80]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
              </span>
              Webhook: Reset Quotas
            </h2>
            <p className="text-xs text-[#888896] mb-4">
              Simulates a payment webhook. Each click generates a unique idempotency key, so the quota resets.
            </p>
            <button
              onClick={handleResetQuota}
              disabled={webhookLoading}
              className="w-full py-2.5 rounded-xl bg-[#4ade80] text-[#0e0e11] text-sm font-semibold hover:bg-[#22c55e] transition-colors disabled:opacity-50"
            >
              {webhookLoading ? 'Processing...' : 'Reset All Provider Quotas'}
            </button>
          </div>

          {/* Idempotency Test */}
          <div className="bg-[#17171c] border border-white/7 rounded-2xl p-5 fade-up">
            <h2 className="text-sm font-bold text-white mb-1 flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-[#facc15]/10 flex items-center justify-center">
                <svg className="w-3 h-3 text-[#facc15]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              </span>
              Idempotency Test
            </h2>
            <p className="text-xs text-[#888896] mb-4">
              Sends the SAME webhook key 3 times. Quota must reset exactly once. Expect: 1 success + 2 "already processed".
            </p>
            <button
              onClick={handleIdempotencyTest}
              disabled={webhookLoading}
              className="w-full py-2.5 rounded-xl bg-[#facc15] text-[#0e0e11] text-sm font-semibold hover:bg-yellow-300 transition-colors disabled:opacity-50"
            >
              {webhookLoading ? 'Testing...' : 'Test Same Key × 3'}
            </button>
          </div>

          {/* Concurrency Test */}
          <div className="bg-[#17171c] border border-white/7 rounded-2xl p-5 fade-up">
            <h2 className="text-sm font-bold text-white mb-1 flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-[#818cf8]/10 flex items-center justify-center">
                <svg className="w-3 h-3 text-[#818cf8]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </span>
              Concurrency Test
            </h2>
            <p className="text-xs text-[#888896] mb-4">
              Fires 10 leads simultaneously using Promise.allSettled(). Tests that DB transactions handle concurrent allocation correctly.
            </p>
            <button
              onClick={handleBulkLeads}
              disabled={bulkLoading}
              className="w-full py-2.5 rounded-xl bg-[#818cf8] text-white text-sm font-semibold hover:bg-indigo-400 transition-colors disabled:opacity-50"
            >
              {bulkLoading ? 'Firing leads...' : 'Fire 10 Leads Now'}
            </button>

            {lastBulkResult && (
              <div className="mt-3 p-3 rounded-xl bg-[#1e1e25] border border-white/5 text-xs">
                <div className="flex gap-4">
                  <div>
                    <p className="text-[#888896]">Succeeded</p>
                    <p className="text-[#4ade80] font-bold text-lg">{lastBulkResult.summary.succeeded}</p>
                  </div>
                  <div>
                    <p className="text-[#888896]">Failed</p>
                    <p className="text-red-400 font-bold text-lg">{lastBulkResult.summary.failed}</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Refresh State */}
          <button
            onClick={fetchState}
            disabled={stateLoading}
            className="w-full py-2.5 rounded-xl bg-[#17171c] border border-white/10 text-[#888896] text-sm font-medium hover:border-white/20 hover:text-white transition-colors disabled:opacity-50"
          >
            {stateLoading ? 'Refreshing...' : '↻ Refresh System State'}
          </button>
        </div>

        {/* Right Column: State + Logs */}
        <div className="lg:col-span-2 space-y-5">
          {/* System State */}
          {systemState && (
            <div className="bg-[#17171c] border border-white/7 rounded-2xl p-5 fade-up">
              <h2 className="text-sm font-bold text-white mb-4">System State</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
                {/* Allocation Pointers */}
                <div>
                  <p className="text-[10px] font-semibold text-[#888896] uppercase tracking-wider mb-2">
                    Round-Robin Pointers
                  </p>
                  <div className="space-y-2">
                    {systemState.allocationStates.map((s) => (
                      <div
                        key={s.serviceId}
                        className="flex items-center justify-between bg-[#1e1e25] rounded-lg px-3 py-2"
                      >
                        <span className="text-xs text-[#888896]">{s.serviceName}</span>
                        <span className="mono text-xs text-[#818cf8] font-medium">
                          ptr={s.poolPointer}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Provider Quotas */}
                <div>
                  <p className="text-[10px] font-semibold text-[#888896] uppercase tracking-wider mb-2">
                    Provider Quotas
                  </p>
                  <div className="space-y-1.5">
                    {systemState.providers.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center gap-2 bg-[#1e1e25] rounded-lg px-3 py-1.5"
                      >
                        <span className="text-xs text-[#888896] w-20 shrink-0">{p.name}</span>
                        <div className="flex-1 bg-[#2a2a35] rounded-full h-1.5">
                          <div
                            className="h-1.5 rounded-full transition-all"
                            style={{
                              width: `${(p.leadsReceivedThisMonth / p.monthlyQuota) * 100}%`,
                              backgroundColor: p.remainingQuota === 0 ? '#ef4444' : '#4ade80',
                            }}
                          />
                        </div>
                        <span className="mono text-[10px] text-[#888896] shrink-0">
                          {p.leadsReceivedThisMonth}/{p.monthlyQuota}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Activity Log */}
          <div className="bg-[#17171c] border border-white/7 rounded-2xl p-5 fade-up">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold text-white">Activity Log</h2>
              {logs.length > 0 && (
                <button
                  onClick={() => setLogs([])}
                  className="text-xs text-[#555] hover:text-[#888896]"
                >
                  Clear
                </button>
              )}
            </div>
            {logs.length === 0 ? (
              <p className="text-[#555] text-xs text-center py-8">
                No activity yet. Run a test above.
              </p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {logs.map((entry) => (
                  <div
                    key={entry.id}
                    className={`rounded-lg px-3 py-2.5 border text-xs ${logBg[entry.type]}`}
                  >
                    <div className="flex items-start gap-2">
                      <span className="text-[#555] shrink-0 mono">{entry.time}</span>
                      <div className="flex-1 min-w-0">
                        <p className={`font-medium ${logColors[entry.type]}`}>
                          {entry.message}
                        </p>
                        {entry.detail && (
                          <p className="text-[#555] mt-0.5 truncate mono text-[10px]">
                            {entry.detail}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

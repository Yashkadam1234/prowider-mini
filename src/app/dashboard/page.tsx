'use client'

import { useState, useEffect, useCallback, useRef } from 'react'

interface LeadInfo {
  id: string
  customerName: string
  phone: string
  city: string
  description: string
  service: { id: number; name: string }
  createdAt: string
}

interface Assignment {
  id: string
  assignedAt: string
  lead: LeadInfo
}

interface ProviderData {
  id: number
  name: string
  monthlyQuota: number
  leadsReceivedThisMonth: number
  remainingQuota: number
  assignments: Assignment[]
}

type SSEStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected'

export default function DashboardPage() {
  const [providers, setProviders] = useState<ProviderData[]>([])
  const [loading, setLoading] = useState(true)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [sseStatus, setSseStatus] = useState<SSEStatus>('connecting')
  const [selectedProvider, setSelectedProvider] = useState<number | null>(null)
  const esRef = useRef<EventSource | null>(null)
  const reconnectTimer = useRef<ReturnType<typeof setTimeout>>()

  const fetchDashboard = useCallback(async () => {
    try {
      const res = await fetch('/api/dashboard')
      const data: ProviderData[] = await res.json()
      setProviders(data)
      setLastUpdated(new Date())
    } catch (err) {
      console.error('[Dashboard] Fetch error:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  const connectSSE = useCallback(() => {
    if (esRef.current) {
      esRef.current.close()
    }

    setSseStatus('connecting')
    const es = new EventSource('/api/sse')
    esRef.current = es

    es.onopen = () => setSseStatus('connected')

    es.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data)
        if (data.type === 'lead_assigned' || data.type === 'quota_reset') {
          fetchDashboard()
        }
      } catch {
        // ignore parse errors
      }
    }

    es.onerror = () => {
      setSseStatus('reconnecting')
      es.close()
      reconnectTimer.current = setTimeout(() => {
        connectSSE()
      }, 3000)
    }
  }, [fetchDashboard])

  useEffect(() => {
    fetchDashboard()
    connectSSE()

    return () => {
      esRef.current?.close()
      clearTimeout(reconnectTimer.current)
    }
  }, [fetchDashboard, connectSSE])

  const sseStatusConfig = {
    connected: { color: '#4ade80', label: 'Live', pulse: true },
    connecting: { color: '#facc15', label: 'Connecting...', pulse: false },
    reconnecting: { color: '#f97316', label: 'Reconnecting...', pulse: false },
    disconnected: { color: '#ef4444', label: 'Disconnected', pulse: false },
  }[sseStatus]

  const activeProvider = selectedProvider !== null
    ? providers.find((p) => p.id === selectedProvider)
    : null

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <svg className="w-8 h-8 animate-spin text-[#4ade80] mx-auto mb-3" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <p className="text-[#888896] text-sm">Loading dashboard...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-7xl mx-auto px-6 py-10">
      {/* Header */}
      <div className="flex items-start justify-between mb-8 fade-up">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Provider Dashboard</h1>
          <p className="text-[#888896] text-sm mt-1">
            Real-time lead assignments across all providers
          </p>
        </div>
        <div className="flex items-center gap-4">
          {lastUpdated && (
            <span className="text-xs text-[#555]">
              Updated {lastUpdated.toLocaleTimeString()}
            </span>
          )}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#17171c] border border-white/7 text-xs font-medium">
            <span
              className={`w-2 h-2 rounded-full ${sseStatusConfig.pulse ? 'live-pulse' : ''}`}
              style={{ backgroundColor: sseStatusConfig.color }}
            />
            <span style={{ color: sseStatusConfig.color }}>{sseStatusConfig.label}</span>
          </div>
        </div>
      </div>

      {/* Summary Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8 fade-up">
        {[
          {
            label: 'Total Providers',
            value: providers.length,
            color: '#818cf8',
          },
          {
            label: 'Total Leads Assigned',
            value: providers.reduce((sum, p) => sum + p.leadsReceivedThisMonth, 0),
            color: '#4ade80',
          },
          {
            label: 'Providers at Quota',
            value: providers.filter((p) => p.remainingQuota === 0).length,
            color: '#f97316',
          },
          {
            label: 'Available Quota',
            value: providers.reduce((sum, p) => sum + p.remainingQuota, 0),
            color: '#facc15',
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="bg-[#17171c] border border-white/7 rounded-xl p-4"
          >
            <p className="text-[#888896] text-xs font-medium uppercase tracking-wider mb-1">
              {stat.label}
            </p>
            <p className="text-2xl font-bold" style={{ color: stat.color }}>
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {/* Provider Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {providers.map((provider, i) => {
          const pct = (provider.leadsReceivedThisMonth / provider.monthlyQuota) * 100
          const isAtQuota = provider.remainingQuota === 0
          const isSelected = selectedProvider === provider.id

          return (
            <button
              key={provider.id}
              onClick={() =>
                setSelectedProvider(isSelected ? null : provider.id)
              }
              className={`text-left bg-[#17171c] border rounded-xl p-4 transition-all hover:border-white/20 fade-up ${
                isSelected
                  ? 'border-[#4ade80]/50 ring-1 ring-[#4ade80]/30'
                  : 'border-white/7'
              }`}
              style={{ animationDelay: `${i * 40}ms` }}
            >
              <div className="flex items-center justify-between mb-3">
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold"
                  style={{
                    background: isAtQuota
                      ? 'rgba(239,68,68,0.15)'
                      : 'rgba(74,222,128,0.1)',
                    color: isAtQuota ? '#ef4444' : '#4ade80',
                  }}
                >
                  P{provider.id}
                </div>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                    isAtQuota
                      ? 'bg-red-500/10 text-red-400'
                      : 'bg-[#4ade80]/10 text-[#4ade80]'
                  }`}
                >
                  {isAtQuota ? 'FULL' : `${provider.remainingQuota} left`}
                </span>
              </div>

              <p className="text-sm font-semibold text-white mb-1">{provider.name}</p>
              <p className="text-xs text-[#888896] mb-3">
                {provider.leadsReceivedThisMonth} / {provider.monthlyQuota} leads
              </p>

              {/* Quota bar */}
              <div className="w-full bg-[#1e1e25] rounded-full h-1.5">
                <div
                  className="h-1.5 rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.min(pct, 100)}%`,
                    backgroundColor: isAtQuota
                      ? '#ef4444'
                      : pct > 70
                      ? '#f97316'
                      : '#4ade80',
                  }}
                />
              </div>

              <p className="text-[10px] text-[#555] mt-2">
                Click to view leads →
              </p>
            </button>
          )
        })}
      </div>

      {/* Lead Detail Panel */}
      {activeProvider && (
        <div className="bg-[#17171c] border border-white/7 rounded-2xl p-6 fade-up">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-lg font-bold text-white">
                {activeProvider.name} — Assigned Leads
              </h2>
              <p className="text-xs text-[#888896] mt-0.5">
                {activeProvider.assignments.length} lead{activeProvider.assignments.length !== 1 ? 's' : ''} assigned this month
              </p>
            </div>
            <button
              onClick={() => setSelectedProvider(null)}
              className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center transition-colors"
            >
              <svg className="w-4 h-4 text-[#888896]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {activeProvider.assignments.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-[#555] text-sm">No leads assigned yet.</p>
            </div>
          ) : (
            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {activeProvider.assignments.map((assignment) => (
                <div
                  key={assignment.id}
                  className="bg-[#1e1e25] rounded-xl p-4 border border-white/5"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <p className="text-sm font-semibold text-white truncate">
                          {assignment.lead.customerName}
                        </p>
                        <span className="shrink-0 text-[10px] px-2 py-0.5 rounded-full bg-[#818cf8]/10 text-[#818cf8] font-medium">
                          {assignment.lead.service.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-[#888896]">
                        <span className="mono">{assignment.lead.phone}</span>
                        <span>·</span>
                        <span>{assignment.lead.city}</span>
                      </div>
                      <p className="text-xs text-[#555] mt-1.5 line-clamp-2">
                        {assignment.lead.description}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[10px] text-[#555]">
                        {new Date(assignment.assignedAt).toLocaleDateString()}
                      </p>
                      <p className="text-[10px] text-[#555]">
                        {new Date(assignment.assignedAt).toLocaleTimeString()}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* All Leads Table */}
      <div className="mt-8 bg-[#17171c] border border-white/7 rounded-2xl overflow-hidden fade-up">
        <div className="px-6 py-4 border-b border-white/7">
          <h2 className="text-base font-semibold text-white">All Lead Assignments</h2>
          <p className="text-xs text-[#888896] mt-0.5">Complete allocation overview</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/5">
                {['Provider', 'Quota Used', 'Remaining', 'Service Breakdown'].map((h) => (
                  <th
                    key={h}
                    className="px-6 py-3 text-left text-[10px] font-semibold text-[#888896] uppercase tracking-wider"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {providers.map((p, i) => {
                const s1 = p.assignments.filter((a) => a.lead.service.id === 1).length
                const s2 = p.assignments.filter((a) => a.lead.service.id === 2).length
                const s3 = p.assignments.filter((a) => a.lead.service.id === 3).length

                return (
                  <tr
                    key={p.id}
                    className={`border-b border-white/3 hover:bg-white/2 transition-colors cursor-pointer ${
                      selectedProvider === p.id ? 'bg-[#4ade80]/5' : ''
                    }`}
                    onClick={() => setSelectedProvider(selectedProvider === p.id ? null : p.id)}
                  >
                    <td className="px-6 py-3 font-medium text-white">{p.name}</td>
                    <td className="px-6 py-3">
                      <span className="mono text-[#4ade80]">
                        {p.leadsReceivedThisMonth}
                      </span>
                      <span className="text-[#555]"> / {p.monthlyQuota}</span>
                    </td>
                    <td className="px-6 py-3">
                      <span
                        className={`mono font-medium ${
                          p.remainingQuota === 0
                            ? 'text-red-400'
                            : p.remainingQuota <= 3
                            ? 'text-[#f97316]'
                            : 'text-[#888896]'
                        }`}
                      >
                        {p.remainingQuota}
                      </span>
                    </td>
                    <td className="px-6 py-3">
                      <div className="flex items-center gap-2">
                        {s1 > 0 && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400">
                            S1: {s1}
                          </span>
                        )}
                        {s2 > 0 && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-400">
                            S2: {s2}
                          </span>
                        )}
                        {s3 > 0 && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400">
                            S3: {s3}
                          </span>
                        )}
                        {p.leadsReceivedThisMonth === 0 && (
                          <span className="text-[#555] text-xs">—</span>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

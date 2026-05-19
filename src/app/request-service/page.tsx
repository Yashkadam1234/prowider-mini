'use client'

import { useState, useEffect } from 'react'

interface Service {
  id: number
  name: string
}

interface FieldErrors {
  customerName?: string[]
  phone?: string[]
  city?: string[]
  serviceId?: string[]
  description?: string[]
}

export default function RequestServicePage() {
  const [services, setServices] = useState<Service[]>([])
  const [form, setForm] = useState({
    customerName: '',
    phone: '',
    city: '',
    serviceId: '',
    description: '',
  })
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})

  useEffect(() => {
    fetch('/api/services')
      .then((r) => r.json())
      .then(setServices)
      .catch(console.error)
  }, [])

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }))
    setFieldErrors((prev) => ({ ...prev, [e.target.name]: undefined }))
    setError('')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    setSuccess(false)
    setFieldErrors({})

    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          serviceId: Number(form.serviceId),
        }),
      })

      const data = await res.json()

      if (res.status === 201) {
        setSuccess(true)
        setForm({ customerName: '', phone: '', city: '', serviceId: '', description: '' })
      } else if (res.status === 409) {
        setError(data.error)
      } else if (res.status === 422) {
        setFieldErrors(data.details ?? {})
      } else {
        setError(data.error ?? 'Something went wrong. Please try again.')
      }
    } catch {
      setError('Network error. Please check your connection.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg fade-up">
        {/* Header */}
        <div className="mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#4ade80]/10 border border-[#4ade80]/20 text-[#4ade80] text-xs font-medium mb-4">
            <span className="w-1.5 h-1.5 rounded-full bg-[#4ade80] live-pulse" />
            New Service Request
          </div>
          <h1 className="text-3xl font-bold text-white tracking-tight">
            Request a Service
          </h1>
          <p className="mt-2 text-[#888896] text-sm">
            Fill in your details and we'll connect you with the right providers.
          </p>
        </div>

        {/* Success Banner */}
        {success && (
          <div className="mb-6 p-4 rounded-xl bg-[#4ade80]/10 border border-[#4ade80]/30 flex items-start gap-3">
            <svg className="w-5 h-5 text-[#4ade80] mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
            <div>
              <p className="text-[#4ade80] font-semibold text-sm">Enquiry Submitted!</p>
              <p className="text-[#4ade80]/70 text-xs mt-0.5">
                Your request has been saved and providers have been assigned automatically.
              </p>
            </div>
          </div>
        )}

        {/* Error Banner */}
        {error && (
          <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/30 flex items-start gap-3">
            <svg className="w-5 h-5 text-red-400 mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-red-400 text-sm">{error}</p>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="bg-[#17171c] border border-white/7 rounded-2xl p-6 space-y-5">
          {/* Name */}
          <div>
            <label className="block text-xs font-semibold text-[#888896] uppercase tracking-wider mb-1.5">
              Full Name
            </label>
            <input
              type="text"
              name="customerName"
              value={form.customerName}
              onChange={handleChange}
              placeholder="e.g. Rajesh Kumar"
              required
              className="w-full bg-[#1e1e25] border border-white/8 rounded-lg px-4 py-2.5 text-sm text-white placeholder-[#444] transition-colors"
            />
            {fieldErrors.customerName && (
              <p className="mt-1 text-xs text-red-400">{fieldErrors.customerName[0]}</p>
            )}
          </div>

          {/* Phone */}
          <div>
            <label className="block text-xs font-semibold text-[#888896] uppercase tracking-wider mb-1.5">
              Phone Number
            </label>
            <input
              type="tel"
              name="phone"
              value={form.phone}
              onChange={handleChange}
              placeholder="10-digit number"
              maxLength={10}
              required
              className="w-full bg-[#1e1e25] border border-white/8 rounded-lg px-4 py-2.5 text-sm text-white placeholder-[#444] transition-colors mono"
            />
            {fieldErrors.phone && (
              <p className="mt-1 text-xs text-red-400">{fieldErrors.phone[0]}</p>
            )}
          </div>

          {/* City */}
          <div>
            <label className="block text-xs font-semibold text-[#888896] uppercase tracking-wider mb-1.5">
              City
            </label>
            <input
              type="text"
              name="city"
              value={form.city}
              onChange={handleChange}
              placeholder="e.g. Mumbai"
              required
              className="w-full bg-[#1e1e25] border border-white/8 rounded-lg px-4 py-2.5 text-sm text-white placeholder-[#444] transition-colors"
            />
            {fieldErrors.city && (
              <p className="mt-1 text-xs text-red-400">{fieldErrors.city[0]}</p>
            )}
          </div>

          {/* Service Type */}
          <div>
            <label className="block text-xs font-semibold text-[#888896] uppercase tracking-wider mb-1.5">
              Service Type
            </label>
            <select
              name="serviceId"
              value={form.serviceId}
              onChange={handleChange}
              required
              className="w-full bg-[#1e1e25] border border-white/8 rounded-lg px-4 py-2.5 text-sm text-white transition-colors appearance-none cursor-pointer"
            >
              <option value="" disabled>Select a service...</option>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            {fieldErrors.serviceId && (
              <p className="mt-1 text-xs text-red-400">{fieldErrors.serviceId[0]}</p>
            )}
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-[#888896] uppercase tracking-wider mb-1.5">
              Description
            </label>
            <textarea
              name="description"
              value={form.description}
              onChange={handleChange}
              placeholder="Describe your service requirement in detail..."
              required
              rows={4}
              className="w-full bg-[#1e1e25] border border-white/8 rounded-lg px-4 py-2.5 text-sm text-white placeholder-[#444] transition-colors resize-none"
            />
            {fieldErrors.description && (
              <p className="mt-1 text-xs text-red-400">{fieldErrors.description[0]}</p>
            )}
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#4ade80] text-[#0e0e11] font-semibold py-3 rounded-xl text-sm hover:bg-[#22c55e] transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Submitting...
              </>
            ) : (
              'Submit Enquiry'
            )}
          </button>
        </form>

        <p className="text-center text-xs text-[#555] mt-4">
          Providers will be automatically assigned based on your service type.
        </p>
      </div>
    </div>
  )
}

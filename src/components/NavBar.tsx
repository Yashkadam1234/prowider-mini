'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

export default function NavBar() {
  const pathname = usePathname()

  const links = [
    { href: '/request-service', label: 'Request Service' },
    { href: '/dashboard', label: 'Dashboard' },
  ]

  const isTestTools = pathname === '/test-tools'

  return (
    <header className="fixed top-0 left-0 right-0 z-50 border-b border-white/5 bg-[#0e0e11]/90 backdrop-blur-sm">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-[#4ade80] flex items-center justify-center">
            <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4">
              <path
                d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"
                fill="#0e0e11"
                strokeWidth="1"
              />
            </svg>
          </div>
          <span className="font-semibold text-[15px] tracking-tight text-white">
            Prowider <span className="text-[#4ade80]">Mini</span>
          </span>
        </Link>

        <nav className="flex items-center gap-1">
          {links.map((link) => {
            const active = pathname === link.href
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${
                  active
                    ? 'bg-[#4ade80]/10 text-[#4ade80]'
                    : 'text-[#888896] hover:text-white hover:bg-white/5'
                }`}
              >
                {link.label}
              </Link>
            )
          })}

          {/* Divider */}
          <span className="w-px h-4 bg-white/10 mx-1" />

          {/* Test Tools — visually distinct to signal internal/dev tool */}
          <Link
            href="/test-tools"
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all border ${
              isTestTools
                ? 'bg-[#f97316]/10 text-[#f97316] border-[#f97316]/30'
                : 'text-[#f97316]/60 border-[#f97316]/20 hover:text-[#f97316] hover:bg-[#f97316]/10 hover:border-[#f97316]/30'
            }`}
          >
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            </svg>
            Test Tools
          </Link>
        </nav>
      </div>
    </header>
  )
}

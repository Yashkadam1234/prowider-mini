import type { Metadata } from 'next'
import './globals.css'
import NavBar from '@/components/NavBar'

export const metadata: Metadata = {
  title: 'Prowider Mini — Lead Distribution System',
  description: 'A simplified lead generation and distribution platform',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700&family=DM+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[#0e0e11] text-[#e8e8ec] min-h-screen font-sans antialiased">
        <NavBar />
        <main className="pt-16">{children}</main>
        <footer className="border-t border-white/5 mt-16 py-8 text-center text-xs text-[#666]">
          Prowider Mini — Lead Distribution System &copy; {new Date().getFullYear()}
        </footer>
      </body>
    </html>
  )
}

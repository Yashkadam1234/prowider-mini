/** @type {import('next').NextConfig} */
const nextConfig = {
  // Required for SSE streaming in App Router
  experimental: {
    serverComponentsExternalPackages: ['@prisma/client'],
  },
}

module.exports = nextConfig

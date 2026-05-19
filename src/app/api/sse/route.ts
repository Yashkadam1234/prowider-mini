import { NextRequest } from 'next/server'
import { addSSEClient, removeSSEClient } from '@/lib/sse'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const encoder = new TextEncoder()
  let heartbeatInterval: ReturnType<typeof setInterval>

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      // Register this client
      addSSEClient(controller)

      // Send initial connected event
      controller.enqueue(
        encoder.encode(`data: ${JSON.stringify({ type: 'connected' })}\n\n`)
      )

      // Heartbeat every 25 seconds to keep connection alive through proxies
      heartbeatInterval = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': heartbeat\n\n'))
        } catch {
          clearInterval(heartbeatInterval)
          removeSSEClient(controller)
        }
      }, 25000)

      // Handle client abort (tab closed, navigation, etc.)
      req.signal.addEventListener('abort', () => {
        clearInterval(heartbeatInterval)
        removeSSEClient(controller)
        try {
          controller.close()
        } catch {
          // Already closed
        }
      })
    },
    cancel(controller) {
      clearInterval(heartbeatInterval)
      removeSSEClient(controller)
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no', // Disable Nginx buffering
      'Access-Control-Allow-Origin': '*',
    },
  })
}

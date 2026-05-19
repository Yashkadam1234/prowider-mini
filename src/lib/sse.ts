/**
 * Server-Sent Events (SSE) manager.
 *
 * Maintains a set of active ReadableStream controllers.
 * When a new lead is created, broadcastLeadUpdate() pushes a message
 * to all connected dashboard clients.
 *
 * Note: This uses an in-process Set. For multi-instance deployments,
 * replace with Redis pub/sub (e.g. ioredis + subscribe pattern).
 */

type SSEController = ReadableStreamDefaultController<Uint8Array>

// Module-level set — persists for the lifetime of the Node.js process
const clients = new Set<SSEController>()

export function addSSEClient(controller: SSEController): void {
  clients.add(controller)
}

export function removeSSEClient(controller: SSEController): void {
  clients.delete(controller)
}

export function broadcastLeadUpdate(data: object): void {
  const payload = `data: ${JSON.stringify(data)}\n\n`
  const encoded = new TextEncoder().encode(payload)

  const dead: SSEController[] = []

  for (const controller of clients) {
    try {
      controller.enqueue(encoded)
    } catch {
      // Controller is closed/disconnected — mark for removal
      dead.push(controller)
    }
  }

  // Cleanup dead controllers
  for (const controller of dead) {
    clients.delete(controller)
  }
}

export function getClientCount(): number {
  return clients.size
}

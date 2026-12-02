import { createServer, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { PageFile } from './files.ts'
import { refusal } from './guard.ts'
import type { Hub } from './hub.ts'

/** The only address the hub listens on. Never 0.0.0.0: the page shows private work. */
export const ADDRESS = '127.0.0.1'

const HEADERS = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy':
    "default-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
}

export type Running = { server: Server; port: number; close: () => Promise<void> }

type Options = { port: number; hub: Hub; page: Map<string, PageFile>; everyMs?: number }

export async function start({ port, hub, page, everyMs = 5000 }: Options): Promise<Running> {
  const streams = new Set<ServerResponse>()

  const server = createServer((request, response) => {
    const say = (status: number, text: string) =>
      response
        .writeHead(status, { ...HEADERS, 'Content-Type': 'text/plain; charset=utf-8' })
        .end(text)

    const refused = refusal(request, (server.address() as AddressInfo).port)
    if (refused) return say(403, refused)
    if (request.method !== 'GET') return say(405, 'The hub only reads.')

    const path = (request.url ?? '/').split('?')[0] ?? '/'
    if (path === '/events') {
      response.writeHead(200, { ...HEADERS, 'Content-Type': 'text/event-stream' })
      const send = (event: string, data: unknown) =>
        response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
      send('hub', hub.state())
      send('tree', hub.tree())
      send('merged', hub.merged())
      send('needs', hub.needs())
      const unsubscribe = hub.subscribe(send)
      streams.add(response)
      response.on('close', () => {
        unsubscribe()
        streams.delete(response)
      })
      return
    }

    const file = page.get(path)
    if (!file) return say(404, 'Not found.')
    response.writeHead(200, { ...HEADERS, 'Content-Type': file.type }).end(file.body)
  })

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, ADDRESS, resolve)
  })
  const beat = setInterval(() => hub.publish(), everyMs)

  return {
    server,
    port: (server.address() as AddressInfo).port,
    close: () =>
      new Promise((resolve) => {
        clearInterval(beat)
        server.close(() => resolve())
        for (const stream of streams) stream.end()
        server.closeAllConnections()
      }),
  }
}

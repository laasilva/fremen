import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { AgentDetail, Said } from './events.ts'
import type { PageFile } from './files.ts'
import { ownHosts, refusal } from './guard.ts'
import type { Hub } from './hub.ts'
import type { Codes } from './signin/codes.ts'
import { bodyOf, POLICY, refusedAct, STARTING, tokenOf, UNSIGNED } from './signin/gate.ts'
import type { Sessions } from './signin/sessions.ts'

/** The only address the hub listens on. Never 0.0.0.0: the page shows private work. */
export const ADDRESS = '127.0.0.1'

const HEADERS = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy': POLICY,
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
}

export type Running = {
  server: Server
  port: number
  /** Every path that answers with something of the hub, so a test can try each one. */
  routes: string[]
  close: () => Promise<void>
}

/** The browsers that signed in, once the hub has read them, and the code that waits. */
export type SignIn = { sessions: Sessions | null; codes: Codes }

type Options = {
  port: number
  hub: Hub
  page: Map<string, PageFile>
  signIn: SignIn
  /** The messages between two agents of the roster. The one answer that holds message text. */
  conversation?: (a: string, b: string) => Promise<Said[]>
  /** What an agent's panel shows of it, with the agent's own words. Null for a name not in the roster. */
  agent?: (name: string) => Promise<AgentDetail | null>
  everyMs?: number
  /** For tests only: a route that stands in for the first act, behind the act's checks. */
  standIn?: boolean
}

type Route = (request: IncomingMessage, response: ServerResponse, said: Say) => void
type Say = (status: number, text: string) => void

export async function start({
  port,
  hub,
  page,
  signIn,
  conversation = async () => [],
  agent = async () => null,
  everyMs = 5000,
  standIn = false,
}: Options): Promise<Running> {
  const streams = new Set<ServerResponse>()
  const json = (response: ServerResponse, value: unknown) =>
    response.writeHead(200, { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(value))
  const asked = (request: IncomingMessage) => new URL(request.url ?? '/', 'http://localhost').searchParams

  // Every route here needs a browser that signed in. Nothing else answers with anything of the hub.
  const routes: Record<string, { method: 'GET' | 'POST'; answer: Route }> = {
    '/events': {
      method: 'GET',
      answer: (_, response) => {
        response.writeHead(200, { ...HEADERS, 'Content-Type': 'text/event-stream' })
        const send = (event: string, data: unknown) =>
          response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        send('hub', hub.state())
        send('tree', hub.tree())
        send('merged', hub.merged())
        send('needs', hub.needs())
        send('pending', hub.pending())
        send('activity', hub.activity())
        send('spending', hub.spending())
        const unsubscribe = hub.subscribe(send)
        streams.add(response)
        response.on('close', () => {
          unsubscribe()
          streams.delete(response)
        })
      },
    },
    '/conversation': {
      method: 'GET',
      answer: (request, response, say) => {
        const q = asked(request)
        conversation(q.get('a') ?? '', q.get('b') ?? '').then(
          (said) => json(response, said),
          () => say(500, 'The conversation could not be read.'),
        )
      },
    },
    '/agent': {
      method: 'GET',
      answer: (request, response, say) => {
        agent(asked(request).get('name') ?? '').then(
          (detail) => (detail ? json(response, detail) : say(404, 'Not found.')),
          () => say(500, 'The agent could not be read.'),
        )
      },
    },
  }
  if (standIn)
    routes['/stand-in'] = {
      method: 'POST',
      answer: (request, response, say) => {
        const refused = refusedAct(request, origins())
        if (refused) return say(403, refused)
        json(response, { done: true })
      },
    }

  const origins = () => ownHosts((server.address() as AddressInfo).port).map((h) => `http://${h}`)

  const server = createServer((request, response) => {
    const say: Say = (status, text) =>
      response.writeHead(status, { ...HEADERS, 'Content-Type': 'text/plain; charset=utf-8' }).end(text)

    const refused = refusal(request, ownHosts((server.address() as AddressInfo).port))
    if (refused) return say(403, refused)
    const path = (request.url ?? '/').split('?')[0] ?? '/'

    // The page's own files hold no data, so they are the only answers without a sign-in.
    const file = page.get(path)
    if (file) {
      if (request.method !== 'GET') return say(405, 'The page is only read.')
      return response.writeHead(200, { ...HEADERS, 'Content-Type': file.type }).end(file.body)
    }

    // Until the hub has read its sign-in, a token can't be told good or forgotten: saying 401 then would
    // make a page that reconnects during a restart drop a good one.
    const sessions = signIn.sessions
    if (!sessions) return say(503, STARTING)

    if (path === '/sign-in') {
      if (request.method !== 'POST') return say(405, 'A code is sent with POST.')
      return void bodyOf(request).then((body) => {
        const code = (body as { code?: unknown } | null)?.code
        if (!signIn.codes.spend(code)) return say(401, UNSIGNED)
        let token: string
        try {
          token = sessions.make()
        } catch (error) {
          // Writing the file failed, on a full disk say. The hub stays up, and its terminal says why.
          console.error(`Fremen couldn't keep a browser's sign-in: ${(error as Error).message}`)
          return say(500, "Fremen couldn't keep the sign-in: its terminal says why.")
        }
        json(response, { token })
      })
    }

    // Cut off, not ended: a forgotten browser gets nothing more, not even what waits to be sent.
    const over = sessions.hold(tokenOf(request), () => response.destroy())
    if (!over) return say(401, UNSIGNED)
    response.on('close', over)

    const route = routes[path]
    if (!route) return say(404, 'Not found.')
    if (request.method !== route.method) return say(405, route.method === 'GET' ? 'The hub only reads here.' : 'Not here.')
    route.answer(request, response, say)
  })

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, ADDRESS, resolve)
  })
  const beat = setInterval(() => {
    // First, so that a sign-in that has run out gets no more.
    try {
      signIn.sessions?.expire()
    } catch (error) {
      console.error(`Fremen couldn't write its sign-ins: ${(error as Error).message}`)
    }
    hub.publish()
  }, everyMs)

  return {
    server,
    port: (server.address() as AddressInfo).port,
    routes: Object.keys(routes),
    close: () =>
      new Promise((resolve) => {
        clearInterval(beat)
        server.close(() => resolve())
        for (const stream of streams) stream.end()
        server.closeAllConnections()
      }),
  }
}

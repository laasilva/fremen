import { get, request } from 'node:http'
import { connect } from 'node:net'
import { networkInterfaces } from 'node:os'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { parseConfig } from './config.ts'
import type { HubState } from './events.ts'
import { Hub } from './hub.ts'
import { start, type Running } from './server.ts'

const config = parseConfig(
  JSON.stringify({
    port: 4747,
    workspaceFolders: ['/work/example'],
    repositories: [],
    roster: [{ name: 'Ada', role: 'Planner', project: 'Example', plans: true }],
  }),
)
const page = new Map([['/', { type: 'text/html', body: Buffer.from('the page') }]])

let running: Running
beforeEach(async () => {
  running = await start({ port: 0, hub: new Hub(config), page, everyMs: 20 })
})
afterEach(() => running.close())

type Asked = { path?: string; method?: string; headers?: Record<string, string> }

/** node:http, because fetch doesn't let a test choose the Host header. */
const ask = ({ path = '/', method = 'GET', headers = {} }: Asked) =>
  new Promise<{ status: number; body: string }>((resolve, reject) => {
    request({ host: '127.0.0.1', port: running.port, path, method, headers }, (res) => {
      let body = ''
      res.on('data', (d) => (body += d))
      res.on('end', () => resolve({ status: res.statusCode!, body }))
    })
      .on('error', reject)
      .end()
  })

describe('who may ask', () => {
  it('answers its own page, as 127.0.0.1 and as localhost', async () => {
    const { port } = running
    expect(await ask({})).toEqual({ status: 200, body: 'the page' })
    const headers = { Host: `localhost:${port}`, Origin: `http://localhost:${port}` }
    expect((await ask({ headers })).status).toBe(200)
  })

  it.each(['/', '/events'])('refuses another host name on %s', async (path) => {
    const headers = { Host: `rebound.example:${running.port}` }
    expect((await ask({ path, headers })).status).toBe(403)
    expect((await ask({ path, headers: { Host: '127.0.0.1:1' } })).status).toBe(403)
  })

  it.each(['/', '/events'])('refuses another origin on %s', async (path) => {
    for (const Origin of ['https://other.example', 'http://localhost:1', 'null'])
      expect((await ask({ path, headers: { Origin } })).status).toBe(403)
  })

  it('refuses to be loaded by another page without an Origin, but lets a link open it', async () => {
    for (const site of ['cross-site', 'same-site']) {
      const from = (mode: string, dest: string) =>
        ask({ headers: { 'Sec-Fetch-Site': site, 'Sec-Fetch-Mode': mode, 'Sec-Fetch-Dest': dest } })
      expect((await from('no-cors', 'script')).status).toBe(403)
      expect((await from('navigate', 'iframe')).status).toBe(403)
      expect((await from('navigate', 'document')).status).toBe(200)
    }
  })

  it('only reads', async () => {
    expect((await ask({ method: 'POST' })).status).toBe(405)
  })
})

describe('a conversation', () => {
  it('is answered to the page only, with what the two names ask for', async () => {
    const said = [{ from: 'Ada', at: '2030-01-01T10:00:00Z', text: 'Hello', failed: false }]
    const asked: string[][] = []
    await running.close()
    running = await start({
      port: 0,
      hub: new Hub(config),
      page,
      conversation: async (a, b) => (asked.push([a, b]), said),
    })
    const path = '/conversation?a=Ada&b=Grace%20Hopper'
    expect(JSON.parse((await ask({ path })).body)).toEqual(said)
    expect(asked).toEqual([['Ada', 'Grace Hopper']])
    const others: Record<string, string>[] = [
      { Origin: 'https://other.example' },
      { Host: 'rebound.example' },
    ]
    for (const headers of others) expect((await ask({ path, headers })).status).toBe(403)
    expect(asked).toHaveLength(1)
  })
})

describe("what an agent's panel asks for", () => {
  it('is answered to the page only, and is nothing for a name the roster does not have', async () => {
    const detail = { sessions: [], reply: 'Both are up.', turns: [], known: [] }
    await running.close()
    running = await start({ port: 0, hub: new Hub(config), page, agent: async (name) => (name === 'Grace Hopper' ? detail : null) })
    const path = '/agent?name=Grace%20Hopper'
    expect(JSON.parse((await ask({ path })).body)).toEqual(detail)
    expect((await ask({ path: '/agent?name=Stranger' })).status).toBe(404)
    expect((await ask({ path, headers: { Origin: 'https://other.example' } })).status).toBe(403)
    expect((await ask({ path, headers: { Host: 'rebound.example' } })).status).toBe(403)
  })
})

describe('where it listens', () => {
  it('is 127.0.0.1 and nothing else', async () => {
    expect(running.server.address()).toMatchObject({ address: '127.0.0.1', family: 'IPv4' })
    const others = Object.values(networkInterfaces())
      .flatMap((i) => i ?? [])
      .filter((i) => !i.internal && i.family === 'IPv4')
    for (const { address } of others) {
      const reached = await new Promise((resolve) => {
        const socket = connect({ host: address, port: running.port, timeout: 1000 })
        const end = (answer: boolean) => {
          socket.destroy()
          resolve(answer)
        }
        socket.on('connect', () => end(true))
        socket.on('error', () => end(false))
        socket.on('timeout', () => end(false))
      })
      expect(reached).toBe(false)
    }
  })
})

describe('the stream', () => {
  it("sends the hub's state at once, then again without being asked", async () => {
    const states = await new Promise<HubState[]>((resolve, reject) => {
      get({ host: '127.0.0.1', port: running.port, path: '/events' }, (res) => {
        let text = ''
        res.on('data', (d) => {
          text += d
          const sent = [...text.matchAll(/event: hub\ndata: (.*)\n\n/g)]
          if (sent.length < 2) return
          res.destroy()
          resolve(sent.map((m) => JSON.parse(m[1]!) as HubState))
        })
      }).on('error', reject)
    })
    expect(states[0]!.startedAt).toBe(states[1]!.startedAt)
    expect(Date.parse(states[1]!.sentAt)).toBeGreaterThanOrEqual(Date.parse(states[0]!.sentAt))
    expect(states[0]!.sources.map((s) => [s.id, s.covers, s.lastReadAt !== null])).toEqual([
      ['configuration', '1 agent in the roster', true],
      ['sessions', '1 workspace folder', false],
      ['github', '0 repositories', false],
      ['issues', '0 repositories', false],
      ['activity', '1 workspace folder', false],
    ])
  })

  it('keeps the time of the last list of sessions that could be read', async () => {
    let now = new Date('2030-01-01T10:00:00Z')
    const hub = new Hub(config, false, () => now)
    expect(hub.readAt('sessions')).toBeNull()
    await hub.refreshSessions(async () => [])
    now = new Date('2030-01-01T11:00:00Z')
    await hub.refreshSessions(() => Promise.reject(new Error('It is gone.')))
    expect(hub.readAt('sessions')).toEqual(new Date('2030-01-01T10:00:00Z'))
  })

  it('never carries the name of a session the roster does not know', async () => {
    const hub = new Hub(config)
    const session = { pid: 1, status: 'busy', statusSince: null, startedAt: null, desktopId: null }
    const typed = 'Please fix the sign-up page before Friday'
    await hub.refreshSessions(async () => [
      { ...session, id: '1', name: typed, folder: '/work/example/app' },
      { ...session, id: '2', name: 'Ada', folder: '/work/example' },
    ])
    const own = await start({ port: 0, hub, page, everyMs: 20 })
    const sent = await new Promise<string>((resolve, reject) => {
      get({ host: '127.0.0.1', port: own.port, path: '/events' }, (res) => {
        let text = ''
        res.on('data', (d) => {
          text += d
          if ((text.match(/event: hub/g) ?? []).length < 3) return
          res.destroy()
          resolve(text)
        })
      }).on('error', reject)
    })
    await own.close()
    expect(sent).toContain('"folder":"app"')
    for (const word of [typed, 'sign-up', 'Friday', '/work']) expect(sent).not.toContain(word)
  })

  it('is closed when the hub stops', async () => {
    const ended = new Promise((resolve) =>
      get({ host: '127.0.0.1', port: running.port, path: '/events' }, (res) => {
        res.resume()
        res.on('close', () => resolve('closed'))
        void running.close()
      }),
    )
    expect(await ended).toBe('closed')
  })
})

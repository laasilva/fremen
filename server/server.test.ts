import { chmodSync, mkdtempSync, rmSync } from 'node:fs'
import { get, request } from 'node:http'
import { connect } from 'node:net'
import { networkInterfaces, tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseConfig } from './config.ts'
import type { HubState } from './events.ts'
import { Hub } from './hub.ts'
import { start, type Running, type SignIn } from './server.ts'
import { Codes } from './signin/codes.ts'
import { POLICY, STARTING, UNSIGNED } from './signin/gate.ts'
import { Sessions } from './signin/sessions.ts'

const config = parseConfig(
  JSON.stringify({
    port: 4747,
    workspaceFolders: ['/work/example'],
    repositories: [],
    roster: [{ name: 'Ada', role: 'Planner', project: 'Example', plans: true }],
  }),
)
const page = new Map([['/', { type: 'text/html', body: Buffer.from('the page') }]])

const folders: string[] = []
afterAll(() => folders.forEach((f) => rmSync(f, { recursive: true, force: true })))

/** A sign-in of its own, in a temporary folder, with one browser signed in. */
function signedIn(now: () => number = Date.now): { signIn: SignIn; token: string } {
  const folder = mkdtempSync(join(tmpdir(), 'fremen-signin-'))
  chmodSync(folder, 0o700)
  folders.push(folder)
  const sessions = Sessions.load(folder, now)
  return { signIn: { sessions, codes: new Codes(now) }, token: sessions.make() }
}

let running: Running
let signIn: SignIn
let token: string
type More = Omit<Parameters<typeof start>[0], 'port' | 'hub' | 'page' | 'signIn'> & { hub?: Hub }
const begin = (more: More = {}) => {
  ;({ signIn, token } = signedIn())
  return start({ port: 0, hub: new Hub(config), page, everyMs: 20, signIn, ...more })
}
beforeEach(async () => {
  running = await begin()
})
afterEach(() => running.close())

type Asked = { path?: string; method?: string; headers?: Record<string, string>; body?: string; as?: string | null }

/** node:http, because fetch doesn't let a test choose the Host header. Signed in, unless `as` says otherwise. */
const ask = ({ path = '/', method = 'GET', headers = {}, body, as = token }: Asked) =>
  new Promise<{ status: number; body: string }>((resolve, reject) => {
    const signed = as === null ? {} : { Authorization: `Bearer ${as}` }
    request({ host: '127.0.0.1', port: running.port, path, method, headers: { ...signed, ...headers } }, (res) => {
      let said = ''
      res.on('data', (d) => (said += d))
      res.on('end', () => resolve({ status: res.statusCode!, body: said }))
    })
      .on('error', reject)
      .end(body)
  })
const signed = () => ({ Authorization: `Bearer ${token}` })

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
    running = await begin({ conversation: async (a, b) => (asked.push([a, b]), said) })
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
    running = await begin({ agent: async (name) => (name === 'Grace Hopper' ? detail : null) })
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
      get({ host: '127.0.0.1', port: running.port, path: '/events', headers: signed() }, (res) => {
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
    const session = { pid: 1, status: 'busy', waitingFor: null, statusSince: null, startedAt: null, desktopId: null }
    const typed = 'Please fix the sign-up page before Friday'
    await hub.refreshSessions(async () => [
      { ...session, id: '1', name: typed, folder: '/work/example/app' },
      { ...session, id: '2', name: 'Ada', folder: '/work/example' },
    ])
    const own = await start({ port: 0, hub, page, everyMs: 20, signIn })
    const sent = await new Promise<string>((resolve, reject) => {
      get({ host: '127.0.0.1', port: own.port, path: '/events', headers: signed() }, (res) => {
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
      get({ host: '127.0.0.1', port: running.port, path: '/events', headers: signed() }, (res) => {
        res.resume()
        res.on('close', () => resolve('closed'))
        void running.close()
      }),
    )
    expect(await ended).toBe('closed')
  })
})

describe('the sign-in', () => {
  const own = () => ({ Origin: `http://127.0.0.1:${running.port}` })
  const send = (code: unknown, headers: Record<string, string> = own()) =>
    ask({ path: '/sign-in', method: 'POST', as: null, headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ code }) })

  it('gives nothing of the hub without it, on every route and on a path that is none, by every method', async () => {
    await running.close()
    running = await begin({ standIn: true })
    const forgotten = signIn.sessions!.make()
    signIn.sessions!.forget(2)
    expect(running.routes).toEqual(['/events', '/conversation', '/agent', '/stand-in'])
    const wrong: string[] = []
    for (const path of [...running.routes, '/nothing-here', '/agent?name=Ada'])
      for (const method of ['GET', 'POST'])
        for (const as of [null, 'not-a-token', forgotten]) {
          const { status, body } = await ask({ path, method, as })
          if (status !== 401 || body !== UNSIGNED) wrong.push(`${method} ${path} as ${as}: ${status} ${body.slice(0, 40)}`)
        }
    expect(wrong).toEqual([])
  })

  /** An open page's stream: how many events it got, and whether it was cut. */
  const listen = async (as: string) => {
    const page = { heard: 0, cut: false }
    await new Promise<void>((resolve, reject) => {
      get({ host: '127.0.0.1', port: running.port, path: '/events', headers: { Authorization: `Bearer ${as}` } }, (res) => {
        res.on('data', () => (page.heard++, resolve()))
        res.on('error', () => {})
        res.on('close', () => (page.cut = true))
      }).on('error', reject)
    })
    return page
  }
  const fast = async (now: () => number = Date.now) => {
    await running.close()
    ;({ signIn, token } = signedIn(now))
    running = await start({ port: 0, hub: new Hub(config), page, signIn, everyMs: 10 })
  }

  it('cuts what a forgotten browser has open, at once, and no other browser', async () => {
    await fast()
    const other = signIn.sessions!.make()
    const [first, second, stays] = [await listen(other), await listen(other), await listen(token)]
    signIn.sessions!.forget(2)
    await vi.waitFor(() => expect([first.cut, second.cut]).toEqual([true, true]))
    const [had, went] = [first.heard + second.heard, stays.heard]
    await vi.waitFor(() => expect(stays.heard).toBeGreaterThan(went + 3))
    expect(first.heard + second.heard).toBe(had)
    expect(stays.cut).toBe(false)
    expect(await ask({ path: '/events', as: other })).toEqual({ status: 401, body: UNSIGNED })
  })

  it('cuts what a browser has open when its sign-in runs out, and no other browser', async () => {
    let now = Date.parse('2030-01-01T10:00:00Z')
    await fast(() => now)
    const left = await listen(token)
    now += 20 * 24 * 3600_000
    const later = await listen(signIn.sessions!.make())
    expect(left.cut).toBe(false)
    now += 10 * 24 * 3600_000
    await vi.waitFor(() => expect(left.cut).toBe(true))
    const [had, went] = [left.heard, later.heard]
    await vi.waitFor(() => expect(later.heard).toBeGreaterThan(went + 3))
    expect(left.heard).toBe(had)
    expect(later.cut).toBe(false)
    expect(signIn.sessions!.list()).toHaveLength(1)
  })

  it('answers 503, not 401, while it is still reading its sign-in, so a page that reconnects keeps its token', async () => {
    const sessions = signIn.sessions
    signIn.sessions = null
    const code = signIn.codes.make()
    expect(await ask({ path: '/events' })).toEqual({ status: 503, body: STARTING })
    expect(await ask({ path: '/agent?name=Ada' })).toEqual({ status: 503, body: STARTING })
    expect(await send(code)).toEqual({ status: 503, body: STARTING })
    expect(await ask({ as: null })).toEqual({ status: 200, body: 'the page' })
    signIn.sessions = sessions
    expect((await ask({ path: '/agent?name=Ada' })).status).toBe(404)
    expect((await send(code)).status).toBe(200)
  })

  it("stays up when it can't keep a browser's sign-in, and says so", async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {})
    const code = signIn.codes.make()
    signIn.sessions!.make = () => {
      throw new Error('No space left on device.')
    }
    expect(await send(code)).toEqual({ status: 500, body: "Fremen couldn't keep the sign-in: its terminal says why." })
    expect(said).toHaveBeenCalledWith("Fremen couldn't keep a browser's sign-in: No space left on device.")
    expect((await ask({ path: '/agent?name=Ada' })).status).toBe(404)
    said.mockRestore()
  })

  it("serves the page's own files without it, and only them", async () => {
    expect(await ask({ as: null })).toEqual({ status: 200, body: 'the page' })
    expect((await ask({ as: null, method: 'POST' })).status).toBe(405)
  })

  it('takes a code once, for a token that then opens the hub', async () => {
    const code = signIn.codes.make()
    const first = await send(code)
    expect(first.status).toBe(200)
    const given = (JSON.parse(first.body) as { token: string }).token
    expect(given).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect((await ask({ path: '/agent?name=Ada', as: given })).status).toBe(404)
    expect(await send(code)).toEqual({ status: 401, body: UNSIGNED })
    expect(signIn.sessions!.list()).toHaveLength(2)
  })

  it('takes no code after a minute, nor after five wrong ones', async () => {
    let now = Date.parse('2030-01-01T10:00:00Z')
    await running.close()
    ;({ signIn, token } = signedIn(() => now))
    running = await start({ port: 0, hub: new Hub(config), page, signIn })
    const late = signIn.codes.make()
    now += 60_001
    expect((await send(late)).status).toBe(401)
    const tried = signIn.codes.make()
    for (let i = 0; i < 5; i++) expect((await send('wrong')).status).toBe(401)
    expect((await send(tried)).status).toBe(401)
  })

  it('refuses a code sent by another page, and that spends none of its tries', async () => {
    const code = signIn.codes.make()
    for (const Origin of ['https://other.example', 'http://127.0.0.1:1', 'null'])
      for (let i = 0; i < 5; i++) expect((await send('wrong', { Origin })).status).toBe(403)
    expect((await send(code)).status).toBe(200)
  })

  it('lets the stand-in act be done only by the signed-in page, with every part of an act', async () => {
    await running.close()
    running = await begin({ standIn: true })
    const act = { 'Content-Type': 'application/json', Origin: `http://127.0.0.1:${running.port}`, 'Sec-Fetch-Site': 'same-origin' }
    const tryIt = (headers: Record<string, string>, more: Partial<Asked> = {}) =>
      ask({ path: '/stand-in', method: 'POST', headers, body: '{}', ...more })
    expect(await tryIt(act)).toEqual({ status: 200, body: '{"done":true}' })
    const without = (name: keyof typeof act) => Object.fromEntries(Object.entries(act).filter(([k]) => k !== name))
    expect((await tryIt(without('Content-Type'))).status).toBe(403)
    expect((await tryIt(without('Origin'))).status).toBe(403)
    expect((await tryIt(without('Sec-Fetch-Site'))).status).toBe(403)
    expect((await tryIt({ ...act, 'Sec-Fetch-Site': 'same-site' })).status).toBe(403)
    expect((await tryIt({ ...act, 'Content-Type': 'text/plain' })).status).toBe(403)
    expect((await tryIt({ ...act, Origin: 'https://other.example' })).status).toBe(403)
    expect((await tryIt(act, { as: null })).status).toBe(401)
    expect((await tryIt(act, { method: 'GET' })).status).toBe(405)
  })

  it('carries the policy that keeps every script but its own off the page', async () => {
    const answer = await new Promise<string | undefined>((resolve) =>
      get({ host: '127.0.0.1', port: running.port, path: '/' }, (res) => (res.resume(), resolve(res.headers['content-security-policy'] as string | undefined))),
    )
    expect(answer).toBe(POLICY)
    expect(answer).toMatch(/^default-src 'self';/)
    expect(answer).not.toMatch(/unsafe|\*|https?:|-src(?<!default-src)/)
  })

  it('writes nothing of a code, a token or a request anywhere it could be read', async () => {
    const out = [vi.spyOn(console, 'log'), vi.spyOn(console, 'error'), vi.spyOn(console, 'warn'), vi.spyOn(console, 'info')]
    const writes = [vi.spyOn(process.stdout, 'write'), vi.spyOn(process.stderr, 'write')]
    const code = signIn.codes.make()
    await send('wrong')
    await send(code)
    await ask({ path: '/events', as: 'not-a-token' })
    await ask({ path: '/agent?name=Ada', as: null })
    const said = [...out, ...writes].flatMap((spy) => spy.mock.calls.map((c) => String(c[0])))
    for (const spy of [...out, ...writes]) spy.mockRestore()
    expect(said.filter((s) => s.includes(code) || s.includes(token) || s.includes('/sign-in'))).toEqual([])
    expect(said).toEqual([])
  })
})

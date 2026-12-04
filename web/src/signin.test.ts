import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ask, begin, follow, onSignedOut, signIn, takeCode, tokenIn } from './signin.ts'

const store = () => {
  const kept = new Map<string, string>()
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) }
}
const at = (hash = '', search = '') => ({ hash, search, pathname: '/' })
const answer = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status })

describe('the code in the address', () => {
  it('is taken after the "#", or from the query, and wiped from the address and its history entry', () => {
    const wiped: string[] = []
    const past = { replaceState: (_: unknown, __: string, url?: string | URL | null) => void wiped.push(String(url)) }
    expect(takeCode(at('#open=Abc_123-x'), past)).toBe('Abc_123-x')
    expect(takeCode(at('', '?open=Abc_123'), past)).toBe('Abc_123')
    expect(takeCode(at('#open=<script>'), past)).toBeNull()
    expect(wiped).toEqual(['/', '/', '/'])
    expect(takeCode(at('#other'), past)).toBeNull()
    expect(wiped).toHaveLength(3)
  })

  it('is out of the address before anything is fetched', async () => {
    const order: string[] = []
    const past = { replaceState: () => void order.push('wiped') }
    const get = (async (url: string) => (order.push(`fetched ${url}`), answer(200, { token: 'T' }))) as typeof fetch
    const kept = store()
    expect(await begin(at('#open=abc'), past, kept, get)).toBe(true)
    expect(order).toEqual(['wiped', 'fetched /sign-in'])
    expect(tokenIn(kept)).toBe('T')
  })

  it('keeps the token there was when a code is late or spent', async () => {
    const kept = store()
    kept.setItem('fremen.token', 'old')
    expect(await signIn('late', kept, (async () => answer(401)) as typeof fetch)).toBe(false)
    expect(tokenIn(kept)).toBe('old')
  })
})

describe('a request to the hub', () => {
  it("carries the browser's token in a header, and a 401 signs the page out", async () => {
    const kept = store()
    kept.setItem('fremen.token', 'T')
    const sent: RequestInit[] = []
    let out = 0
    const stop = onSignedOut(() => out++)
    await ask('/agent?name=Ada', {}, kept, (async (_: string, init: RequestInit) => (sent.push(init), answer(200))) as typeof fetch)
    expect(sent[0]!.headers).toEqual({ Authorization: 'Bearer T' })
    await ask('/agent?name=Ada', {}, kept, (async () => answer(401)) as typeof fetch)
    expect([out, tokenIn(kept)]).toEqual([1, null])
    stop()
  })
})

describe('the stream', () => {
  const stream = (text: string) =>
    new Response(new ReadableStream({ start: (c) => (c.enqueue(new TextEncoder().encode(text)), c.close()) }), { status: 200 })

  it('hears each event, reconnects after an end waiting longer each time, and stops on a 401', async () => {
    const kept = store()
    kept.setItem('fremen.token', 'T')
    const answers = [
      stream('event: hub\ndata: {"a":1}\n\nevent: tree\ndata: {}\n\n'),
      stream('event: hub\ndata: {"a":2}\n\n'),
      answer(401),
    ]
    const heard: string[] = []
    const states: boolean[] = []
    const waits: number[] = []
    let next: (() => void) | null = null
    const get = (async () => answers.shift()!) as typeof fetch
    follow('/events', (e, d) => heard.push(`${e} ${d}`), (s) => states.push(s), kept, get, (then, ms) => ((next = then), waits.push(ms)))
    const settle = () => new Promise((r) => setTimeout(r, 20))
    await settle()
    next!()
    await settle()
    next!()
    await settle()
    expect(heard).toEqual(['hub {"a":1}', 'tree {}', 'hub {"a":2}'])
    expect(states).toEqual([true, false, true, false, false])
    expect(waits).toEqual([500, 500])
    expect(tokenIn(kept)).toBeNull()
  })

  it('keeps the token and tries again while the hub is starting', async () => {
    const kept = store()
    kept.setItem('fremen.token', 'T')
    const answers = [answer(503), stream('event: hub\ndata: {}\n\n')]
    const heard: string[] = []
    let next: (() => void) | null = null
    const get = (async () => answers.shift()!) as typeof fetch
    follow('/events', (e, d) => heard.push(`${e} ${d}`), () => {}, kept, get, (then) => (next = then))
    await new Promise((r) => setTimeout(r, 20))
    expect(tokenIn(kept)).toBe('T')
    next!()
    await new Promise((r) => setTimeout(r, 20))
    expect(heard).toEqual(['hub {}'])
    expect(tokenIn(kept)).toBe('T')
  })

  it('waits longer each time the hub does not answer, up to five seconds', async () => {
    const waits: number[] = []
    let next: (() => void) | null = null
    const get = (async () => Promise.reject(new Error('gone'))) as typeof fetch
    follow('/events', () => {}, () => {}, store(), get, (then, ms) => ((next = then), waits.push(ms)))
    for (let i = 0; i < 6; i++) {
      await new Promise((r) => setTimeout(r, 5))
      next!()
    }
    expect(waits.slice(0, 6)).toEqual([500, 1000, 2000, 4000, 5000, 5000])
  })
})

it('writes no markup from text anywhere in the page: the policy and this keep scripts off', () => {
  const dir = join(import.meta.dirname)
  const files = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
  const found = files.filter((f) => /innerHTML|dangerouslySetInnerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function\(/.test(readFileSync(join(dir, f), 'utf8')))
  expect(files.length).toBeGreaterThan(20)
  expect(found).toEqual([])
})

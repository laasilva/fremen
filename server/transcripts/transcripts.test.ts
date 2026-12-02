import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { OpenSession } from '../sessions/read.ts'
import { activities, conversation } from './activity.ts'
import { spendings } from '../spending.ts'
import { Transcripts } from './follow.ts'

// Every line here is invented. No line of a real transcript belongs in this repository.
let home: string
let record: string
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'fremen-'))
  record = join(home, 'local', 'transcripts.json')
  mkdirSync(join(home, 'projects', 'example'), { recursive: true })
})
afterEach(() => rmSync(home, { recursive: true }))

const at = (minute: number) => new Date(2030, 0, 2, 10, minute).toISOString()
const now = new Date(2030, 0, 2, 10, 30)
const path = (id: string) => join(home, 'projects', 'example', `${id}.jsonl`)
const line = (value: object) => `${JSON.stringify(value)}\n`
const call = (id: string, name: string, minute: number, input: object = {}) =>
  line({
    parentUuid: null,
    type: 'assistant',
    timestamp: at(minute),
    message: {
      content: [
        { type: 'thinking', thinking: 'SECRET model thought' },
        { type: 'text', text: 'SECRET model text' },
        { type: 'tool_use', id, name, input },
      ],
    },
  })
const result = (id: string, minute: number, content: unknown = 'SECRET tool output') =>
  line({
    parentUuid: null,
    type: 'user',
    timestamp: at(minute),
    message: { content: [{ type: 'tool_result', tool_use_id: id, content }] },
    toolUseResult: 'SECRET tool output again',
  })
const typed = (minute: number) =>
  line({
    parentUuid: null,
    type: 'user',
    timestamp: at(minute),
    origin: { kind: 'human' },
    message: { content: 'SECRET prompt the owner typed' },
  })
const sendsTo = (id: string, to: string, minute: number, message: string) =>
  call(id, 'SendMessage', minute, { to, message, summary: 'SECRET summary' })
const sent = (id: string, minute: number, messageId: string, ok = true) =>
  result(id, minute, [{ type: 'text', text: JSON.stringify({ success: ok, message: 'SECRET', msg_id: messageId }) }])
const got = (from: string, minute: number, messageId: string, body: string) =>
  line({
    parentUuid: null,
    type: 'user',
    timestamp: at(minute),
    origin: { kind: 'peer', name: from, msg_id: messageId, body },
    message: { content: `SECRET wrapped ${body}` },
  })
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const session = (id: string, name: string | null, change: Partial<OpenSession> = {}): OpenSession => ({
  id,
  pid: 1,
  name,
  folder: '/work/example',
  status: 'busy',
  statusSince: null,
  startedAt: null,
  desktopId: null,
  ...change,
})
const names = new Set(['Ada', 'Grace', 'Alan'])
const see = async (sessions: OpenSession[], follower = new Transcripts(home, record)) => {
  const digests = await follower.read(
    sessions.map((s) => ({ id: s.id, owner: s.name })),
    now,
  )
  await follower.save(now)
  const text = follower.text.bind(follower)
  return {
    shown: await activities(names, sessions, digests, text, now),
    talk: (a: string, b: string) => conversation(names, sessions, digests, text, a, b),
  }
}

describe('what leaves a transcript', () => {
  it('is never a prompt, a tool input or output, a file, or the model text', async () => {
    writeFileSync(
      path('a'),
      line({ type: 'api-request-blob', message: 'SECRET request' }) +
        line({ type: 'last-prompt', lastPrompt: 'SECRET last prompt' }) +
        typed(1) +
        call('t1', 'Read', 2, { file_path: '/SECRET/path' }) +
        result('t1', 3) +
        call('t2', 'Bash', 4, { command: 'SECRET command' }) +
        sendsTo('t3', 'Grace', 5, 'Hello Grace, the list is ready.\nSecond line.') +
        sent('t3', 6, uuid(1)),
    )
    const { shown, talk } = await see([session('a', 'Ada')])
    const everything = JSON.stringify([shown, await talk('Ada', 'Grace'), readFileSync(record, 'utf8')])
    expect(everything).not.toContain('SECRET')
    expect(shown.Ada!.calls.map((c) => c.name)).toEqual(['SendMessage', 'Bash', 'Read'])
    expect(shown.Ada!.exchanges).toEqual([
      {
        with: 'Grace',
        out: true,
        at: at(5),
        firstLine: 'Hello Grace, the list is ready.',
        failed: false,
        count: 1,
      },
    ])
    expect(readFileSync(record, 'utf8')).not.toContain('Hello')
  })

  it('opens a conversation in full, each message once, and says when sending failed', async () => {
    writeFileSync(
      path('a'),
      sendsTo('m1', 'Grace', 1, 'One\nand more') +
        sent('m1', 1, uuid(1)) +
        got('Grace', 2, uuid(2), 'Two') +
        sendsTo('m3', 'uds:/run/socks/77.sock', 3, 'Three') +
        sent('m3', 3, uuid(3), false),
    )
    writeFileSync(
      path('g'),
      got('Ada', 1, uuid(1), 'One\nand more') + sendsTo('n2', 'Ada', 2, 'Two') + sent('n2', 2, uuid(2)),
    )
    const { talk, shown } = await see([session('a', 'Ada'), session('g', 'Grace', { pid: 77 })])
    const expected = [
      { from: 'Ada', at: at(1), text: 'One\nand more', failed: false },
      { from: 'Grace', at: at(2), text: 'Two', failed: false },
      { from: 'Ada', at: at(3), text: 'Three', failed: true },
    ]
    expect(await talk('Ada', 'Grace')).toEqual(expected)
    expect(await talk('Grace', 'Ada')).toEqual(expected)
    expect(shown.Grace!.exchanges[0]).toMatchObject({ with: 'Ada', out: false, failed: true, count: 3 })
  })

  it('only counts messages with a session the roster does not know, and opens none of them', async () => {
    writeFileSync(
      path('a'),
      got('Please fix the sign-up page', 1, uuid(1), 'Private words') + sendsTo('m', 'Stranger', 2, 'More private words'),
    )
    const { shown, talk } = await see([session('a', 'Ada')])
    expect(shown.Ada).toMatchObject({ exchanges: [], others: 2 })
    expect(await talk('Ada', 'Stranger')).toEqual([])
    expect(JSON.stringify(shown)).not.toMatch(/sign-up|rivate/)
  })
})

it('does not count a send with no text, such as a request to hear when another is idle', async () => {
  writeFileSync(path('a'), call('m1', 'SendMessage', 1, { to: 'Grace', notify_when_idle: true }))
  expect((await see([session('a', 'Ada')])).shown.Ada!.exchanges).toEqual([])
})

describe('what an agent is doing', () => {
  it('says the call in progress, and the day in five-minute parts', async () => {
    writeFileSync(path('a'), call('t1', 'Read', 0) + result('t1', 11) + call('t2', 'Bash', 20))
    const { shown } = await see([session('a', 'Ada')])
    expect(shown.Ada!.calls).toEqual([
      { name: 'Bash', at: at(20), end: null },
      { name: 'Read', at: at(0), end: at(11) },
    ])
    expect(shown.Ada!.lastHour).toBe(2)
    expect(shown.Ada!.strip).toEqual([120, 121, 122, 124])
    const idle = await see([session('a', 'Ada', { status: 'idle' })])
    expect(idle.shown.Ada!.calls[0]).toMatchObject({ name: 'Bash', end: at(20) })
  })
})

it('keeps the strip of today when an older line comes after it', async () => {
  const yesterday = call('t2', 'Read', 0).replace(at(0), new Date(2030, 0, 1, 9).toISOString())
  writeFileSync(path('a'), call('t1', 'Read', 0) + yesterday)
  expect((await see([session('a', 'Ada')])).shown.Ada!.strip).toEqual([120])
})

describe('the tokens', () => {
  const answer = (id: string, minute: number, tokens: number[], change: object = {}) =>
    line({
      parentUuid: null,
      type: 'assistant',
      timestamp: at(minute),
      message: {
        id,
        model: 'model-a',
        content: [],
        usage: {
          input_tokens: tokens[0],
          cache_creation_input_tokens: tokens[1]! + tokens[2]!,
          cache_creation: { ephemeral_5m_input_tokens: tokens[1], ephemeral_1h_input_tokens: tokens[2] },
          cache_read_input_tokens: tokens[3],
          output_tokens: tokens[4],
        },
        ...change,
      },
    })
  const prices = {
    date: '2030-01-01',
    models: { 'model-a': { input: 4, write5m: 5, write1h: 8, read: 0.5, output: 20 } },
  }
  const spend = async (sessions: OpenSession[]) => {
    const follower = new Transcripts(home, record)
    const digests = await follower.read(sessions.map((s) => ({ id: s.id, owner: s.name })), now)
    const contexts = new Map(sessions.map((s) => [s.name!, digests.get(s.id)?.context ?? 0]))
    await follower.save(now)
    return spendings(names, follower.used(), contexts, prices, now)
  }

  it('match a count done by hand, and an answer repeated on several lines counts once', async () => {
    writeFileSync(
      path('a'),
      answer('msg_1', 1, [100, 200, 1000, 10_000, 50]).repeat(3) +
        answer('msg_2', 2, [10, 0, 500, 12_000, 150]) +
        answer('msg_x', 3, [9, 9, 9, 9, 9], { model: '<synthetic>' }),
    )
    const { agents, unpriced } = await spend([session('a', 'Ada')])
    const today = agents.Ada!.week.at(-1)!
    // In: 100+200+1000+10000 and 10+500+12000. Out: 50+150.
    expect([today.input, today.output]).toEqual([11_300 + 12_510, 200])
    // 110*4 + 200*5 + 1500*8 + 22000*0.5 + 200*20 = 28440, for a million tokens.
    expect(today.cost).toBeCloseTo(0.02844, 10)
    expect(agents.Ada!.week.slice(0, 6).every((d) => d.input === 0 && d.cost === 0)).toBe(true)
    expect(agents.Ada!.context).toBe(12_510)
    expect(unpriced).toEqual([])
  })

  it('count an answer once when two files hold it, and a helper as its session', async () => {
    writeFileSync(path('a'), answer('msg_1', 1, [100, 0, 0, 0, 10]))
    writeFileSync(path('g'), answer('msg_1', 1, [100, 0, 0, 0, 10]) + answer('msg_2', 2, [5, 0, 0, 0, 1]))
    mkdirSync(join(home, 'projects', 'example', 'a', 'subagents'), { recursive: true })
    writeFileSync(
      join(home, 'projects', 'example', 'a', 'subagents', 'h.jsonl'),
      answer('msg_3', 3, [7, 0, 0, 0, 2]).replace('"type"', '"isSidechain":true,"type"'),
    )
    const { agents } = await spend([session('a', 'Ada'), session('g', 'Grace')])
    expect(agents.Ada!.week.at(-1)).toMatchObject({ input: 107, output: 12 })
    expect(agents.Grace!.week.at(-1)).toMatchObject({ input: 5, output: 1 })
    expect(agents.Ada!.context).toBe(100)
  })

  it('still count after the session has closed and the hub was started again', async () => {
    writeFileSync(path('a'), answer('msg_1', 1, [100, 0, 0, 0, 10]))
    await spend([session('a', 'Ada')])
    expect((await spend([])).agents.Ada!.week.at(-1)).toMatchObject({ input: 100, output: 10 })
  })

  it('give no money for a model without a price, rather than a part of it', async () => {
    writeFileSync(
      path('a'),
      answer('msg_1', 1, [100, 0, 0, 0, 10]) + answer('msg_2', 2, [1, 0, 0, 0, 1], { model: 'model-b' }),
    )
    const { agents, unpriced } = await spend([session('a', 'Ada')])
    expect(agents.Ada!.week.at(-1)).toEqual({ input: 101, output: 11, cost: null })
    expect(unpriced).toEqual(['model-b'])
  })
})

describe('following a transcript', () => {
  it('waits for an unfinished line, then reads only what is new', async () => {
    const follower = new Transcripts(home, record)
    const whole = call('t2', 'Edit', 2)
    writeFileSync(path('a'), call('t1', 'Read', 1) + whole.slice(0, 40))
    const tools = async () =>
      (await see([session('a', 'Ada')], follower)).shown.Ada!.calls.map((c) => c.name)
    expect(await tools()).toEqual(['Read'])
    appendFileSync(path('a'), whole.slice(40))
    expect(await tools()).toEqual(['Edit', 'Read'])
    expect(JSON.parse(readFileSync(record, 'utf8')).sessions.a.digest.offset).toBe(
      readFileSync(path('a')).length,
    )
  })

  it('goes on after a restart from where it was, and starts again for a shorter file', async () => {
    writeFileSync(path('a'), call('t1', 'Read', 1) + sendsTo('m1', 'Grace', 2, 'Still here'))
    await see([session('a', 'Ada')])
    // What was read is not read again: breaking it changes nothing.
    const length = readFileSync(path('a')).length
    const kept = readFileSync(path('a'), 'utf8')
    writeFileSync(path('a'), `${' '.repeat(20)}${kept.slice(20)}${call('t3', 'Grep', 3)}`)
    const { shown } = await see([session('a', 'Ada')])
    expect(shown.Ada!.calls.map((c) => c.name)).toEqual(['Grep', 'SendMessage', 'Read'])
    expect(shown.Ada!.exchanges[0]!.firstLine).toBe('Still here')
    writeFileSync(path('a'), call('t9', 'Glob', 5))
    expect(readFileSync(path('a')).length).toBeLessThan(length)
    expect((await see([session('a', 'Ada')])).shown.Ada!.calls.map((c) => c.name)).toEqual(['Glob'])
  })

  it('opens no file for a session it is not given, or whose id is not a file name', async () => {
    writeFileSync(path('b'), call('t1', 'Read', 1))
    const follower = new Transcripts(home, record)
    expect([...(await follower.read([
      { id: '../example/b', owner: 'Ada' },
      { id: 'missing', owner: 'Ada' },
    ]))]).toEqual([])
  })
})

import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { OpenSession } from '../sessions/read.ts'
import { activities, conversation } from './activity.ts'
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
  const digests = await follower.read(sessions.map((s) => s.id))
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
    expect([...(await follower.read(['../example/b', 'missing']))]).toEqual([])
  })
})

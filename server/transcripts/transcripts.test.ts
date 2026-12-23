import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { OpenSession } from '../sessions/read.ts'
import { Stops, activities, conversation } from './activity.ts'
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
  waitingFor: null,
  statusSince: null,
  startedAt: null,
  desktopId: null,
  ...change,
})
const names = new Set(['Ada', 'Grace', 'Alan'])
const see = async (sessions: OpenSession[], follower = new Transcripts(home, record), stops = new Stops()) => {
  const digests = await follower.read(
    sessions.map((s) => ({ id: s.id, owner: s.name })),
    now,
  )
  await follower.save(now)
  const text = follower.text.bind(follower)
  return {
    shown: await activities(names, sessions, digests, text, now, stops, follower.helped()),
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
    const { talk, shown } = await see([session('a', 'Ada'), session('g', 'Grace', { pid: 77, startedAt: 0 })])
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

describe('a session stopped on the owner', () => {
  const ask = (minute: number) =>
    call('q1', 'AskUserQuestion', minute, {
      questions: [{ question: 'SECRET question', header: 'SECRET', multiSelect: false, options: [{ label: 'SECRET choice', description: 'SECRET' }] }],
    })

  it('is a record that ends with a question and nothing after it, with the tool and when, and never its words', async () => {
    writeFileSync(path('a'), typed(1) + call('t1', 'Read', 2) + result('t1', 3) + ask(4))
    const { shown } = await see([session('a', 'Ada', { status: 'idle' })])
    expect(shown.Ada!.stopped).toEqual({ on: 'question', tool: 'AskUserQuestion', since: at(4), call: at(4) })
    expect(JSON.stringify(shown)).not.toContain('SECRET')
  })
  it('is a plan to approve', async () => {
    writeFileSync(path('a'), typed(1) + call('p1', 'ExitPlanMode', 4, { plan: 'SECRET plan' }))
    const { shown } = await see([session('a', 'Ada')])
    expect(shown.Ada!.stopped).toEqual({ on: 'plan', tool: 'ExitPlanMode', since: at(4), call: at(4) })
    expect(JSON.stringify(shown)).not.toContain('SECRET')
  })
  it.each([
    ['an answer', () => result('q1', 6, 'SECRET answer')],
    ['a new message', () => typed(6)],
  ])('clears with %s', async (_, after) => {
    writeFileSync(path('a'), typed(1) + ask(4) + after())
    expect((await see([session('a', 'Ada')])).shown.Ada!.stopped).toBeNull()
  })
  it('stays while a message from another agent waits, and other lines that are not work come', async () => {
    const waits = line({
      parentUuid: null,
      type: 'attachment',
      timestamp: at(6),
      attachment: { type: 'queued_command', prompt: 'SECRET prompt', origin: { kind: 'peer', name: 'Grace', msg_id: uuid(7), body: 'SECRET body' } },
    })
    const queue = line({ type: 'queue-operation', operation: 'enqueue', timestamp: at(7) })
    writeFileSync(path('a'), typed(1) + ask(4) + waits + queue)
    const { shown } = await see([session('a', 'Ada')])
    expect(shown.Ada!.stopped).toEqual({ on: 'question', tool: 'AskUserQuestion', since: at(4), call: at(4) })
  })
  it('is never an idle session that finished, nor any other tool left running', async () => {
    writeFileSync(path('a'), typed(1) + call('t1', 'Read', 2) + result('t1', 3) + call('t2', 'Bash', 4))
    writeFileSync(path('b'), typed(1) + call('t3', 'Read', 2) + result('t3', 3))
    const { shown } = await see([session('a', 'Ada', { status: 'idle' }), session('b', 'Grace', { status: 'idle' })])
    expect([shown.Ada!.stopped, shown.Grace!.stopped]).toEqual([null, null])
  })
  it('is the longest wait of an agent with two sessions', async () => {
    writeFileSync(path('a'), typed(1) + ask(9))
    writeFileSync(path('b'), typed(1) + call('q2', 'AskUserQuestion', 5))
    const { shown } = await see([session('a', 'Ada'), session('b', 'Ada', { pid: 2 })])
    expect(shown.Ada!.stopped?.since).toBe(at(5))
  })
})

describe('a session that Claude Code says is waiting', () => {
  const waits = (waitingFor: string | null, change: Partial<OpenSession> = {}) =>
    session('a', 'Ada', { status: 'waiting', waitingFor, statusSince: Date.parse(at(5)), ...change })
  const stopOf = async (own: OpenSession) => {
    const { shown } = await see([own])
    expect(JSON.stringify(shown)).not.toContain('SECRET')
    return shown.Ada!.stopped
  }
  const wants = (...tools: string[]) =>
    typed(1) + tools.map((name, i) => call(`w${i}`, name, 4, { command: 'SECRET command', description: 'SECRET line' })).join('')

  it('waits on a permission for the one tool with no end, since the status changed, and never says the command', async () => {
    writeFileSync(path('a'), typed(1) + call('t1', 'Read', 2) + result('t1', 3) + call('t2', 'Bash', 4, { command: 'SECRET command' }))
    expect(await stopOf(waits('permission prompt'))).toEqual({ on: 'permission', tool: 'Bash', since: at(5), call: at(4) })
    expect(await stopOf(waits('permission prompt', { statusSince: null }))).toEqual({ on: 'permission', tool: 'Bash', since: at(4), call: at(4) })
  })
  it.each([
    ['two tools are open', ['Bash', 'Edit'], null, null],
    ['two calls of one tool are open', ['Bash', 'Bash'], 'Bash', null],
    ['a helper may be the one that asks', ['Agent'], null, null],
    ['none is', [], null, null],
  ])('names a tool only when it is sure: %s', async (_, tools, tool, at4) => {
    writeFileSync(path('a'), wants(...tools))
    expect(await stopOf(waits('permission prompt'))).toEqual({ on: 'permission', tool, since: at(5), call: at4 })
  })
  it('leaves out a call that an earlier turn was cut off in', async () => {
    writeFileSync(path('a'), typed(1) + call('t1', 'Read', 2) + typed(3) + call('t2', 'Bash', 4))
    expect((await stopOf(waits('permission prompt')))?.tool).toBe('Bash')
  })
  it.each([
    ['input needed', 'question'],
    ['dialog open', 'screen'],
    ['sandbox request', 'permission'],
    ['worker request', 'unknown'],
    ['SECRET word of a later version', 'unknown'],
    [null, 'unknown'],
  ])('says what it knows of "%s"', async (waitingFor, on) => {
    writeFileSync(path('a'), wants('Bash'))
    expect(await stopOf(waits(waitingFor))).toEqual({ on, tool: null, since: at(5), call: null })
  })
  it.each(['input needed', 'permission prompt'])('is one question when the record has it too, and Claude Code says "%s"', async (waitingFor) => {
    writeFileSync(path('a'), typed(1) + call('q1', 'AskUserQuestion', 4, { questions: ['SECRET'] }))
    const fromRecord = (await see([session('a', 'Ada')])).shown.Ada!.stopped
    expect(await stopOf(waits(waitingFor))).toEqual(fromRecord)
    expect(fromRecord).toEqual({ on: 'question', tool: 'AskUserQuestion', since: at(4), call: at(4) })
  })
  it('names no tool while a background helper is in the middle of a call, since the prompt can be its own', async () => {
    const helpers = join(home, 'projects', 'example', 'a', 'subagents')
    mkdirSync(helpers, { recursive: true })
    writeFileSync(path('a'), typed(1) + call('h1', 'Agent', 2) + result('h1', 3) + call('t1', 'Bash', 4))
    const aside = (text: string) => text.replaceAll('"type"', '"isSidechain":true,"type"')
    writeFileSync(join(helpers, 'h.jsonl'), aside(call('t2', 'Edit', 4)))
    expect(await stopOf(waits('permission prompt'))).toEqual({ on: 'permission', tool: null, since: at(5), call: null })
    writeFileSync(join(helpers, 'h.jsonl'), aside(call('t2', 'Edit', 4) + result('t2', 4)))
    expect((await stopOf(waits('permission prompt')))?.tool).toBe('Bash')
  })
  describe('at the next look', () => {
    const asks = (id: string, minute: number) => call(id, 'AskUserQuestion', minute)
    const looks = () => {
      const stops = new Stops()
      const follower = new Transcripts(home, record)
      return async (text: string, own: OpenSession) => {
        writeFileSync(path('a'), text)
        return (await see([own], follower, stops)).shown.Ada!.stopped?.since
      }
    }
    it.each(['input needed', 'permission prompt'])('is the same stop when it was answered and the status, "%s", is one reading old', async (waitingFor) => {
      const look = looks()
      const asked = typed(1) + asks('q1', 4)
      expect(await look(asked, waits(waitingFor))).toBe(at(4))
      expect(await look(asked + result('q1', 6), waits(waitingFor))).toBe(at(4))
      expect(await look(asked + result('q1', 6), session('a', 'Ada'))).toBeUndefined()
    })
    it.each(['input needed', 'permission prompt'])('is the same stop when the status, "%s", was read before the record had the question', async (waitingFor) => {
      const look = looks()
      expect(await look(typed(1), waits(waitingFor))).toBe(at(5))
      expect(await look(typed(1) + asks('q1', 4), waits(waitingFor))).toBe(at(5))
    })
    it('is another stop with another call, another wait, or after work', async () => {
      const look = looks()
      const first = typed(1) + asks('q1', 4)
      const second = first + result('q1', 6) + asks('q2', 7)
      expect(await look(first, waits('input needed'))).toBe(at(4))
      expect(await look(second, waits('input needed'))).toBe(at(7))
      const after = second + result('q2', 8)
      expect(await look(after, waits('input needed', { statusSince: Date.parse(at(9)) }))).toBe(at(9))
      expect(await look(after, session('a', 'Ada'))).toBeUndefined()
      expect(await look(after, waits('input needed', { statusSince: null }))).toBeNull()
    })
  })
  it('clears when the status changes, though its tool runs on', async () => {
    writeFileSync(path('a'), wants('Bash'))
    expect(await stopOf(session('a', 'Ada'))).toBeNull()
  })
  it('can wait before it has a record, and with no time', async () => {
    expect(await stopOf(waits('dialog open', { statusSince: null }))).toEqual({ on: 'screen', tool: null, since: null, call: null })
  })
})

describe('when an agent was last open', () => {
  const day = (n: number, hour = 10) => new Date(2030, 0, n, hour)
  const ada = (change: object = {}) => ({ id: 'a', owner: 'Ada', since: null, ...change })
  const line1 = () => writeFileSync(path('a'), call('t1', 'Read', 5))

  it('is the last moment its transcript recorded, also after a restart', async () => {
    line1()
    await new Transcripts(home, record).read([ada()], day(2))
    const after = new Transcripts(home, record)
    await after.read([], day(4))
    expect(after.lastOpen()).toEqual(new Map([['Ada', at(5)]]))
  })

  it('is its last change of status when that is later', async () => {
    line1()
    const follower = new Transcripts(home, record)
    await follower.read([ada({ since: Date.parse(at(9)) })], day(2))
    await follower.save(day(2))
    const after = new Transcripts(home, record)
    await after.read([], day(4))
    expect(after.lastOpen().get('Ada')).toBe(at(9))
  })

  it('is when the hub last saw it, so one that sat idle for days has not been closed for days', async () => {
    line1()
    const follower = new Transcripts(home, record)
    await follower.read([ada()], day(2))
    await follower.read([ada()], day(4))
    const written = readFileSync(record, 'utf8')
    // Seen again and nothing new recorded: the file isn't written for that alone.
    await follower.read([ada()], day(4, 11))
    expect(readFileSync(record, 'utf8')).toBe(written)
    await follower.read([], day(4, 12))
    expect(follower.lastOpen().get('Ada')).toBe(day(4, 11).toISOString())
  })

  it('counts when the hub last saw it at once, before the next reading of the transcripts', async () => {
    line1()
    const follower = new Transcripts(home, record)
    await follower.read([ada()], day(4))
    expect(follower.lastOpen().get('Ada')).toBe(day(4).toISOString())
  })

  it('is when the list of sessions was last read, not when an old list was looked at again', async () => {
    line1()
    const follower = new Transcripts(home, record)
    await follower.read([ada()], day(3), day(3))
    await follower.read([ada()], day(5), day(3))
    expect(follower.lastOpen().get('Ada')).toBe(day(3).toISOString())
    await follower.read([], day(5, 11), day(5, 11))
    expect(follower.lastOpen().get('Ada')).toBe(day(3).toISOString())
  })

  it('is when the hub stopped, for one that was open then', async () => {
    line1()
    const follower = new Transcripts(home, record)
    await follower.read([ada()], day(3))
    await follower.stop()
    const after = new Transcripts(home, record)
    await after.read([], day(5))
    expect(after.lastOpen().get('Ada')).toBe(day(3).toISOString())
  })

  it('is of its latest session, and of nobody the roster does not know', async () => {
    line1()
    writeFileSync(path('b'), call('t1', 'Read', 20))
    writeFileSync(path('c'), call('t1', 'Read', 25))
    await new Transcripts(home, record).read([ada({ id: 'b' }), ada(), { id: 'c', owner: null, since: null }], day(2))
    const after = new Transcripts(home, record)
    await after.read([], day(4))
    expect(after.lastOpen()).toEqual(new Map([['Ada', at(20)]]))
  })

  it('comes from what an older record holds, which says no last moment', async () => {
    line1()
    const follower = new Transcripts(home, record)
    await follower.read([ada()], day(2))
    const old = JSON.parse(readFileSync(record, 'utf8'))
    delete old.sessions.a.digest.last
    for (const extra of ['since', 'seen']) delete old.sessions.a[extra]
    writeFileSync(record, JSON.stringify(old))
    const after = new Transcripts(home, record)
    await after.read([], day(4))
    expect(after.lastOpen().get('Ada')).toBe(at(5))
  })
})

describe('who an agent last wrote to', () => {
  // Each case is read from the start, not from where the one before it ended.
  const afresh = () => rmSync(record, { force: true })
  const lastOf = async (lines: string) => {
    afresh()
    writeFileSync(path('a'), lines)
    return (await see([session('a', 'Ada', { status: 'idle' })])).shown.Ada!.lastWrote
  }
  const toGrace = sendsTo('m1', 'Grace', 5, 'One') + sent('m1', 5, uuid(1))

  it('says when nothing came back since, and when something did', async () => {
    expect(await lastOf(toGrace)).toEqual({ to: 'Grace', at: at(5), back: false })
    expect(await lastOf(got('Grace', 4, uuid(2), 'Before') + toGrace)).toMatchObject({ back: false })
    expect(await lastOf(toGrace + got('Alan', 6, uuid(2), 'Another'))).toMatchObject({ back: false })
    expect(await lastOf(toGrace + got('Grace', 6, uuid(2), 'After'))).toEqual({ to: 'Grace', at: at(5), back: true })
  })

  it('takes what came back from the other agent\'s own record too', async () => {
    writeFileSync(path('a'), toGrace)
    writeFileSync(path('g'), sendsTo('n1', 'Ada', 7, 'Back') + sent('n1', 7, uuid(3)))
    const { shown } = await see([session('a', 'Ada', { status: 'idle' }), session('g', 'Grace')])
    expect(shown.Ada!.lastWrote).toEqual({ to: 'Grace', at: at(5), back: true })
    expect(shown.Grace!.lastWrote).toEqual({ to: 'Ada', at: at(7), back: false })
  })

  describe('when the receiver records a message later than the sender', () => {
    const both = async (ada: string, grace: string) => {
      afresh()
      writeFileSync(path('a'), ada)
      writeFileSync(path('g'), grace)
      return (await see([session('a', 'Ada', { status: 'idle' }), session('g', 'Grace')])).shown.Ada!.lastWrote
    }
    const late = got('Ada', 15, uuid(1), 'One')

    it('takes the sender\'s time', async () => {
      const toAlan = sendsTo('m2', 'Alan', 10, 'Two') + sent('m2', 10, uuid(2))
      expect(await both(toGrace + toAlan, late)).toEqual({ to: 'Alan', at: at(10), back: false })
      const toStranger = sendsTo('m2', 'Stranger', 10, 'Two') + sent('m2', 10, uuid(2))
      expect(await both(toGrace + toStranger, late)).toBeNull()
      const back = sendsTo('n1', 'Ada', 8, 'Back') + sent('n1', 8, uuid(3))
      expect(await both(toGrace, back + late)).toEqual({ to: 'Grace', at: at(5), back: true })
    })

    it('counts one that arrived after, though it was sent before', async () => {
      const before = sendsTo('n1', 'Ada', 3, 'Before') + sent('n1', 3, uuid(3))
      expect(await both(toGrace, before)).toMatchObject({ back: false })
      expect(await both(toGrace + got('Grace', 9, uuid(3), 'Before'), before)).toMatchObject({ back: true })
    })
  })

  it('claims nothing when the last one went to a session the roster does not know', async () => {
    expect(await lastOf(toGrace + sendsTo('m2', 'Stranger', 6, 'Two') + sent('m2', 6, uuid(4)))).toBeNull()
    expect(await lastOf(call('t1', 'Read', 1))).toBeNull()
  })

  it('does not count one that could not be delivered, sent or received', async () => {
    expect(await lastOf(toGrace + sendsTo('m2', 'Alan', 6, 'Two') + sent('m2', 6, uuid(4), false))).toMatchObject({ to: 'Grace' })
    afresh()
    writeFileSync(path('a'), toGrace)
    writeFileSync(path('g'), sendsTo('n1', 'Ada', 7, 'Back') + sent('n1', 7, uuid(3), false))
    const { shown } = await see([session('a', 'Ada'), session('g', 'Grace')])
    expect(shown.Ada!.lastWrote).toMatchObject({ back: false })
  })
})

describe('what a line can get wrong', () => {
  const arrives = (minute: number, origin: object) =>
    line({
      parentUuid: null,
      type: 'attachment',
      timestamp: at(minute),
      attachment: { type: 'queued_command', prompt: 'SECRET prompt', origin },
    })
  const peer = (name: string, body: string) => ({ kind: 'peer', name, msg_id: uuid(7), body })

  it('is whose process id it was, when a later session has the same one', async () => {
    const to = 'uds:/run/example/77.sock'
    writeFileSync(
      path('a'),
      sendsTo('t1', to, 1, 'SECRET for another') + sent('t1', 1, uuid(1)) +
        sendsTo('t2', to, 20, 'For Grace') + sent('t2', 20, uuid(2)),
    )
    const ada = session('a', 'Ada')
    const grace = (startedAt: number | null) => session('g', 'Grace', { pid: 77, startedAt })
    const known = await see([ada, grace(Date.parse(at(15)))])
    expect((await known.talk('Ada', 'Grace')).map((m) => m.text)).toEqual(['For Grace'])
    expect(known.shown.Ada!.others).toBe(1)
    const unknown = await see([ada, grace(null)])
    expect(await unknown.talk('Ada', 'Grace')).toEqual([])
    expect(unknown.shown.Ada!.others).toBe(2)
  })

  it('is a message that arrives while the agent works', async () => {
    writeFileSync(path('a'), call('t1', 'Read', 1) + arrives(2, peer('Grace', 'One more thing.')))
    const { shown, talk } = await see([session('a', 'Ada')])
    expect(await talk('Ada', 'Grace')).toEqual([
      { from: 'Grace', at: at(2), text: 'One more thing.', failed: false },
    ])
    expect(shown.Ada!.strip).toEqual([120])
  })

  it('is what a person typed, or a helper reported, while the agent works', async () => {
    writeFileSync(
      path('a'),
      call('t1', 'Read', 1) +
        arrives(2, { kind: 'human', name: 'Grace', body: 'SECRET typed' }) +
        arrives(3, { ...peer('Grace', 'SECRET report'), handback: true }) +
        arrives(4, { ...peer('Grace', 'SECRET report'), senderTaskId: 'x' }),
    )
    const { shown, talk } = await see([session('a', 'Ada')])
    expect(await talk('Ada', 'Grace')).toEqual([])
    expect(JSON.stringify([shown, readFileSync(record, 'utf8')])).not.toContain('SECRET')
    expect(shown.Ada!.others).toBe(0)
  })

  it('is a send the tool refused', async () => {
    writeFileSync(
      path('a'),
      sendsTo('t1', 'Grace', 1, 'Hello') +
        line({
          parentUuid: null,
          type: 'user',
          timestamp: at(1),
          message: {
            content: [{ type: 'tool_result', tool_use_id: 't1', content: 'SECRET', is_error: true }],
          },
        }),
    )
    const { talk } = await see([session('a', 'Ada')])
    expect((await talk('Ada', 'Grace'))[0]!.failed).toBe(true)
  })

  it('is an older line repeated: no message, call or count twice', async () => {
    const old =
      sendsTo('m1', 'Grace', 1, 'One') + sent('m1', 1, uuid(1), false) +
      got('Alan', 2, uuid(2), 'Two') + got('Alan', 2, uuid(2), 'Two')
    const calls = [3, 4, 5, 6, 7].map((m) => call(`t${m}`, `Tool${m}`, m) + result(`t${m}`, m)).join('')
    writeFileSync(path('a'), old + calls + old + call('t7', 'Tool7', 7))
    const { shown, talk } = await see([session('a', 'Ada')])
    expect((await talk('Ada', 'Grace')).map((m) => m.failed)).toEqual([true])
    expect(await talk('Ada', 'Alan')).toHaveLength(1)
    expect(shown.Ada!.calls.map((c) => c.name)).toEqual(['Tool7', 'Tool6', 'Tool5', 'Tool4', 'Tool3'])
    expect(shown.Ada!.calls.every((c) => c.end !== null)).toBe(true)
    expect(shown.Ada!.lastHour).toBe(6)
  })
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

  it('still count after its file is gone, while the others are read', async () => {
    writeFileSync(path('a'), answer('msg_1', 1, [100, 0, 0, 0, 10]))
    writeFileSync(path('g'), answer('msg_2', 1, [5, 0, 0, 0, 1]))
    await spend([session('a', 'Ada'), session('g', 'Grace')])
    rmSync(path('a'))
    appendFileSync(path('g'), answer('msg_3', 2, [7, 0, 0, 0, 2]))
    const { agents } = await spend([session('a', 'Ada'), session('g', 'Grace')])
    expect(agents.Ada!.week.at(-1)).toMatchObject({ input: 100, output: 10 })
    expect(agents.Grace!.week.at(-1)).toMatchObject({ input: 12, output: 3 })
  })

  it('stay when a shorter file takes the place of the one they were in', async () => {
    const two = answer('msg_1', 1, [100, 0, 0, 0, 10]) + answer('msg_2', 2, [100, 0, 0, 0, 10])
    writeFileSync(path('a'), two + answer('msg_3', 3, [100, 0, 0, 0, 10]))
    await spend([session('a', 'Ada')])
    writeFileSync(path('a'), two)
    expect((await spend([session('a', 'Ada')])).agents.Ada!.week.at(-1)).toMatchObject({ input: 300, output: 30 })
  })

  it('and the activity go on when a helper cannot be read', async () => {
    writeFileSync(path('a'), answer('msg_1', 1, [100, 0, 0, 0, 10]) + call('t1', 'Read', 1))
    const helpers = join(home, 'projects', 'example', 'a', 'subagents')
    mkdirSync(helpers, { recursive: true })
    symlinkSync(join(home, 'gone'), join(helpers, 'a.jsonl'))
    writeFileSync(join(helpers, 'b.jsonl'), answer('msg_2', 2, [7, 0, 0, 0, 2]))
    expect((await spend([session('a', 'Ada')])).agents.Ada!.week.at(-1)).toMatchObject({ input: 107, output: 12 })
    expect((await see([session('a', 'Ada')])).shown.Ada!.calls).toHaveLength(1)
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
  it('goes on with the others when one cannot be read, and looks for that one again', async () => {
    const follower = new Transcripts(home, record)
    writeFileSync(path('a'), call('t1', 'Read', 1))
    writeFileSync(path('g'), call('t1', 'Read', 1))
    const both = [{ id: 'a', owner: 'Ada' }, { id: 'g', owner: 'Grace' }]
    await follower.read(both)
    rmSync(path('a'))
    expect([...(await follower.read(both)).keys()]).toEqual(['g'])
    mkdirSync(join(home, 'projects', 'moved'))
    writeFileSync(join(home, 'projects', 'moved', 'a.jsonl'), call('t1', 'Read', 1) + call('t2', 'Edit', 2))
    expect((await follower.read(both)).get('a')!.calls.map((c) => c.name)).toEqual(['Read', 'Edit'])
  })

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

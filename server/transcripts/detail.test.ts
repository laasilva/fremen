import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { shownFolder, type OpenSession } from '../sessions/read.ts'
import { activities, conversation } from './activity.ts'
import { agentDetail, firstSentence, saysDecisionWaits, waitsForOwner } from './detail.ts'
import { Transcripts } from './follow.ts'

// Every line, path and name here is invented. No line of a real transcript belongs in this repository.
const WORK = '/invented/work'
let home: string
let record: string
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'fremen-'))
  record = join(home, 'local', 'transcripts.json')
  mkdirSync(join(home, 'projects', 'example'), { recursive: true })
})
afterEach(() => rmSync(home, { recursive: true }))

const at = (minute: number) => new Date(2030, 0, 2, 10, minute).toISOString()
const now = new Date(2030, 0, 2, 11, 0)
const write = (id: string, ...lines: object[]) =>
  writeFileSync(join(home, 'projects', 'example', `${id}.jsonl`), lines.map((l) => `${JSON.stringify(l)}\n`).join(''))
const place = { cwd: `${WORK}/orchard-app/server`, gitBranch: '61-share-links' }
const asked = (minute: number, change: object = {}) => ({
  parentUuid: null, type: 'user', timestamp: at(minute), ...place, origin: { kind: 'human' }, message: { content: 'SECRET prompt' }, ...change,
})
const answer = (minute: number, content: object[], change: object = {}) => ({
  parentUuid: null, type: 'assistant', timestamp: at(minute), ...place, requestedModel: 'model-a', effort: 'high', message: { stop_reason: 'tool_use', content }, ...change,
})
const call = (minute: number, id: string, name: string, input: object = {}) => answer(minute, [{ type: 'tool_use', id, name, input }])
const done = (minute: number, id: string) => ({
  parentUuid: null, type: 'user', timestamp: at(minute), message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'SECRET output' }] },
})
const reply = (minute: number, text: string) =>
  answer(minute, [{ type: 'text', text }], { message: { stop_reason: 'end_turn', content: [{ type: 'text', text }] } })
const message = (minute: number, from: string, body: string) => ({
  parentUuid: null, type: 'attachment', timestamp: at(minute), attachment: { type: 'queued_command', origin: { kind: 'peer', name: from, body } },
})
const sends = (minute: number, id: string, to: string, text: string) => call(minute, id, 'SendMessage', { to, message: text })
const sent = (minute: number, id: string, ok = true) => ({
  parentUuid: null, type: 'user', timestamp: at(minute), message: { content: [{ type: 'tool_result', tool_use_id: id, content: JSON.stringify({ success: ok }) }] },
})

const session = (id: string, change: Partial<OpenSession> = {}): OpenSession => ({
  id, pid: 1, name: 'Ada', folder: WORK, status: 'busy', waitingFor: null, statusSince: null, startedAt: Date.parse(at(0)), desktopId: null, ...change,
})
const names = new Set(['Ada', 'Grace', 'Alan'])
async function see(sessions = [session('a')], time = now) {
  const follower = new Transcripts(home, record)
  const digests = await follower.read(sessions.map((s) => ({ id: s.id, owner: s.name })), time)
  const [textOf, wordsOf] = [follower.text.bind(follower), follower.words.bind(follower)]
  const from = { names, sessions, digests, folders: [WORK], owner: ['the owner', 'Edsger'], textOf, wordsOf, now: time }
  return {
    detail: (await agentDetail('Ada', from))!,
    of: (name: string) => agentDetail(name, from),
    stream: await activities(names, sessions, digests, textOf, time),
    talk: await conversation(names, sessions, digests, textOf, 'Ada', 'Grace'),
  }
}

it('lets out only what the owner allowed: one line of a command\'s description, and of the last reply', async () => {
  write(
    'a',
    asked(1),
    answer(2, [{ type: 'text', text: 'SECRET between two calls' }]),
    call(3, 't1', 'Bash', { command: 'SECRET command', description: 'Run the tests\nSECRET second line' }),
    done(4, 't1'),
    call(5, 't2', 'Agent', { description: 'SECRET task of a helper', prompt: 'SECRET' }),
    call(6, 't3', 'Write', { description: 'SECRET', file_path: '/SECRET', content: 'SECRET' }),
    { ...reply(7, 'SECRET of a helper'), isSidechain: true },
    reply(8, '\n  Both are up.\nSECRET second line'),
    // Newer than the last reply, and none of these is one that ended a turn and that a model made.
    asked(9),
    answer(10, [{ type: 'text', text: 'SECRET before a call' }]),
    call(11, 't4', 'Read'),
    answer(12, [], { message: { model: '<synthetic>', stop_reason: 'stop_sequence', content: [{ type: 'text', text: 'SECRET error of the API' }] } }),
  )
  const { detail, stream, talk } = await see()
  const everything = JSON.stringify([detail, stream, talk, readFileSync(record, 'utf8')])
  expect(everything).not.toContain('SECRET')
  expect(detail.reply).toBe('Both are up.')
  expect(detail.turns[1]!.calls.map((c) => [c.name, c.words])).toEqual([['Write', null], ['Agent', null], ['Bash', 'Run the tests']])
  // The agent's own words are in the panel's answer, not in what every page is sent, and kept nowhere.
  expect(JSON.stringify([stream, readFileSync(record, 'utf8')])).not.toMatch(/Run the tests|Both are up/)
})

it('cuts the agent\'s own words at 140 characters', async () => {
  write('a', asked(1), call(2, 't1', 'Bash', { description: 'x'.repeat(200) }), reply(3, 'y'.repeat(140)))
  const { detail } = await see()
  expect(detail.turns[0]!.calls[0]!.words).toBe(`${'x'.repeat(139)}…`)
  expect(detail.reply).toBe('y'.repeat(140))
})

describe('where it works', () => {
  it('is from the workspace folder down, with the branch, the model and its effort, and never a full path', async () => {
    write('a', asked(1), call(2, 't1', 'Read'))
    const { detail } = await see([session('a', { status: 'idle' })])
    expect(detail.sessions).toEqual([
      { id: 'a', status: 'idle', since: null, startedAt: at(0), folder: 'orchard-app/server', branch: '61-share-links', model: 'model-a', effort: 'high' },
    ])
    expect(JSON.stringify(detail)).not.toContain('/invented')
  })

  it.each([
    [`${WORK}/a/b`, 'a/b'],
    [WORK, 'work'],
    ['/elsewhere/secret', null],
    ['/invented/workshop', null],
  ])('%s shows as %s', (path, shown) => expect(shownFolder(path, [WORK])).toBe(shown))

  it('comes from the list of sessions when no line has said it, and the busiest session is first', async () => {
    const { detail } = await see([session('x', { status: 'idle' }), session('y', { folder: `${WORK}/site` })])
    expect(detail.sessions.map((s) => [s.id, s.folder, s.branch])).toEqual([['y', 'site', null], ['x', 'work', null]])
  })
})

describe('the turns', () => {
  it('are this one and the one before, with their calls newest first', async () => {
    write(
      'a',
      asked(1), call(2, 'o1', 'Glob'), reply(3, 'Old.'),
      asked(10), call(11, 't1', 'Bash'), done(12, 't1'), call(13, 't2', 'Bash'), done(14, 't2'), call(15, 't3', 'Edit'), done(16, 't3'), reply(17, 'Done.'),
      asked(20), call(21, 'n1', 'Read'),
    )
    const { turns, reply: last } = (await see()).detail
    expect(turns.map((t) => [t.startedAt, t.endedAt, t.count, t.mostly])).toEqual([[at(20), null, 1, ['Read']], [at(10), at(17), 3, ['Bash', 'Edit']]])
    expect(turns[0]!.calls[0]).toMatchObject({ name: 'Read', end: null })
    expect(turns[1]!.calls.map((c) => c.name)).toEqual(['Edit', 'Bash', 'Bash'])
    expect(last).toBe('Done.')
  })

  it('begin with something to answer, and not with a tool\'s result, a notice of Claude Code or a summary', async () => {
    write('a', asked(1), done(2, 'x'), asked(3, { origin: undefined, isMeta: true }), asked(4, { origin: undefined, isCompactSummary: true }), call(5, 't', 'Read'))
    expect((await see()).detail.turns.map((t) => t.startedAt)).toEqual([at(1)])
    write('a', asked(1), call(2, 't', 'Read'), asked(6, { isMeta: true, origin: { kind: 'peer', name: 'Grace', body: 'Hello' } }))
    rmSync(record, { force: true })
    expect((await see()).detail.turns.map((t) => t.startedAt)).toEqual([at(6), at(1)])
  })

  it('end when they were cut off, and a repeated older line changes none', async () => {
    const old = [asked(1), call(2, 't1', 'Read'), done(3, 't1')]
    write('a', ...old, asked(10), call(11, 't2', 'Edit'), ...old)
    const { turns } = (await see([session('a', { status: 'idle' })])).detail
    expect(turns.map((t) => [t.startedAt, t.endedAt, t.count])).toEqual([[at(10), at(11), 1], [at(1), at(3), 1]])
    expect(turns.flatMap((t) => t.calls).every((c) => c.end !== null)).toBe(true)
  })

  it('end with an interruption, which begins none', async () => {
    for (const content of ['[Request interrupted by user]', [{ type: 'text', text: '[Request interrupted by user for tool use]' }]]) {
      write('a', asked(1), call(2, 't1', 'Read'), asked(4, { origin: undefined, message: { content } }))
      rmSync(record, { force: true })
      const { turns } = (await see([session('a', { status: 'idle' })])).detail
      expect(turns.map((t) => [t.startedAt, t.endedAt, t.count])).toEqual([[at(1), at(4), 1]])
    }
  })

  it('are none for a command of Claude Code\'s own and what it printed, or for one nothing came of', async () => {
    const own = (minute: number, content: string) => asked(minute, { origin: undefined, message: { content } })
    write(
      'a',
      asked(1), call(2, 't1', 'Read'), reply(3, 'One.'), asked(4), call(5, 't2', 'Edit'), reply(6, 'Two.'),
      own(7, '<command-name>/model</command-name>'), own(8, '<local-command-stdout>SECRET</local-command-stdout>'), own(9, '<command-name>/cost</command-name>'),
    )
    const idle = (await see([session('a', { status: 'idle' })])).detail.turns
    expect(idle.map((t) => [t.startedAt, t.endedAt, t.count])).toEqual([[at(4), at(6), 1], [at(1), at(3), 1]])
    // A person's own command, typed while the agent works, doesn't cut its turn in two.
    write('a', asked(1), call(2, 't1', 'Read'), own(3, '<bash-input>SECRET</bash-input>'), call(4, 't2', 'Edit'))
    rmSync(record, { force: true })
    expect((await see()).detail.turns.map((t) => [t.startedAt, t.count])).toEqual([[at(1), 2]])
    // In a turn the answer may still come, as with a command that gives the agent something to do.
    write('a', asked(1), call(2, 't1', 'Read'), reply(3, 'One.'), own(7, '<command-name>/review</command-name>'))
    rmSync(record, { force: true })
    expect((await see()).detail.turns.map((t) => [t.startedAt, t.endedAt])).toEqual([[at(7), null], [at(1), at(3)]])
  })

  it('count every call, and list the last hundred', async () => {
    write('a', asked(1), ...Array.from({ length: 120 }, (_, i) => call(2, `t${i}`, 'Read')))
    const [turn] = (await see()).detail.turns
    expect([turn!.count, turn!.calls.length, turn!.calls[0]!.id]).toEqual([120, 100, 't119'])
  })
})

describe('worth knowing', () => {
  const known = async (time = now) => (await see(undefined, time)).detail.known
  const hours = (n: number) => new Date(Date.parse(at(0)) + n * 3_600_000)

  it('is a row for each conversation, with the newest message a rule picked, why, and how many more', async () => {
    write(
      'a',
      message(1, 'Grace', 'This needs the owner.\nMore.'),
      message(2, 'Grace', 'Nothing in particular.'),
      sends(3, 'm1', 'Grace', 'The label colours wait on a decision. The rest is done.'), sent(3, 'm1'),
      message(4, 'Grace', 'Seen, and the owner liked it.'),
      sends(5, 'm2', 'Alan', 'It waits for the owner. Can you look?'), sent(5, 'm2', false),
      message(6, 'Stranger', 'This needs the owner.'),
    )
    expect(await known()).toEqual([
      { with: 'Alan', at: at(5), firstLine: 'It waits for the owner. Can you look?', reasons: ['not delivered', 'waits for the owner'], silentSince: null, more: 0 },
      { with: 'Grace', at: at(3), firstLine: 'The label colours wait on a decision. The rest is done.', reasons: ['a decision waits', 'waits for the owner'], silentSince: null, more: 1 },
    ])
  })

  it('has the last message with nothing back for four hours, until an answer comes', async () => {
    const two = [sends(1, 'm1', 'Grace', 'First.'), sent(1, 'm1'), sends(2, 'm2', 'Grace', 'Second.'), sent(2, 'm2')]
    write('a', ...two)
    expect(await known(hours(3))).toEqual([])
    expect((await known(hours(5))).map((k) => [k.firstLine, k.reasons, k.more])).toEqual([['Second.', ['nothing back'], 0]])
    write('a', ...two, message(30, 'Grace', 'Back.'))
    rmSync(record, { force: true })
    expect(await known(hours(5))).toEqual([])
  })

  it('has the reasons of the whole conversation, and the time of the silent message', async () => {
    write('a', sends(1, 'm1', 'Grace', 'First.'), sent(1, 'm1'), sends(2, 'm2', 'Grace', 'Second.'), sent(2, 'm2', false), sends(3, 'm3', 'Grace', 'It needs the owner.'), sent(3, 'm3', false))
    expect(await known(hours(5))).toMatchObject([
      { at: at(3), reasons: ['not delivered', 'waits for the owner', 'nothing back'], silentSince: at(1), more: 2 },
    ])
  })

  it('forgets after two days', async () => {
    write('a', message(1, 'Grace', 'This needs the owner.'))
    expect(await known(hours(47))).toHaveLength(1)
    expect(await known(hours(49))).toEqual([])
  })

  it('is of a closed agent too, from the other end\'s record', async () => {
    write('a', message(1, 'Grace', 'This needs the owner.'))
    expect((await (await see()).of('Grace'))!.known).toMatchObject([{ with: 'Ada', reasons: ['waits for the owner'] }])
  })

  it.each([
    ['One. Two.', 'One.'], ['\n  fremen#1 at 3f2a91c.5 is up! More', 'fremen#1 at 3f2a91c.5 is up!'], ['No end', 'No end'], ['One\nTwo.', 'One'], ['', ''],
  ])('reads the first sentence of %j: %j', (text, first) => expect(firstSentence(text)).toBe(first))

  it.each([
    ['It waits for the owner.', true], ['This needs Edsger to look', true], ['Please ask THE OWNER', true], ['Only the owner can do it', true],
    ['This is for the owner to decide', true], ["I have the owner's word", true], ['Edsger’s answer is in', true], ['I am waiting on the owner', true],
    ['The owner merged it.', false], ['The owner asked for a change', false], ["It is in the owner's clone", false], ['It needs the ownership', false],
    ['All is done. It waits for the owner.', false], ['Good for the owner', false], ['', false],
  ])('%j says it waits for the owner: %s', (text, waits) => expect(waitsForOwner(text, ['the owner', 'Edsger'])).toBe(waits))

  it('takes a name as it is written, whatever signs are in it, and none from an empty list', () => {
    expect(waitsForOwner('Ask E. (D.) now', ['E. (D.)'])).toBe(false)
    expect(waitsForOwner('It needs D+ now', ['D+'])).toBe(true)
    expect(waitsForOwner('It needs anything', ['.*'])).toBe(false)
    expect(waitsForOwner('It needs ', [])).toBe(false)
  })

  it.each([
    ['The colours wait on a decision.', true], ['It needs a decision', true], ['Decisions are pending', true],
    ['All done. It needs a decision.', false], ['I wait.', false], ['The decision is in the guide', false], ['Indecision needs time', false],
  ])('%j says a decision waits: %s', (text, waits) => expect(saysDecisionWaits(text)).toBe(waits))
})

it('is nothing for a name the roster does not have', async () => {
  write('a', asked(1))
  expect(await (await see()).of('Stranger')).toBeNull()
})

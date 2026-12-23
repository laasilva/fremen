import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { parseSessions } from './command.ts'
import { checkProcess, startTime } from './process.ts'
import { bothNames, isInside, readSessions, type Readers } from './read.ts'
import { readRecorded } from './registry.ts'

// Everything here is invented: no file from a real machine belongs in this repository.
let claude: string
beforeEach(() => {
  claude = mkdtempSync(join(tmpdir(), 'fremen-'))
  mkdirSync(join(claude, 'sessions'))
})
afterEach(() => rmSync(claude, { recursive: true }))

const listed = (pid: number, name: string, cwd: string, status = 'idle') => ({
  pid,
  name,
  cwd,
  status,
  sessionId: `id-${pid}`,
  kind: 'interactive',
  startedAt: 1_000,
})
const record = (pid: number, change: object = {}) =>
  writeFileSync(
    join(claude, 'sessions', `${pid}.json`),
    JSON.stringify({
      sessionId: `id-${pid}`,
      statusUpdatedAt: 2_000,
      hostSessionId: `desktop-${pid}`,
      procStart: '77',
      ...change,
    }),
  )
const all = (sessions: object[], change: Partial<Readers> = {}) =>
  readSessions(['/work/example'], new Set(['Ada', 'Grace']), {
    list: async () => JSON.stringify(sessions),
    recorded: (pid) => readRecorded(claude, pid),
    check: async () => 'same',
    ...change,
  })

const read = async (...given: Parameters<typeof all>) => (await all(...given)).sessions

describe('the open sessions', () => {
  it('leaves out every session outside the workspace folders, and never opens its file', async () => {
    const opened: number[] = []
    const found = await read(
      [
        listed(1, 'Ada', '/work/example/app'),
        listed(2, 'Outside', '/work/other'),
        listed(3, 'Lookalike', '/work/example-two'),
        listed(4, 'Climber', '/work/example/../other'),
      ],
      {
        recorded: async (pid) => {
          opened.push(pid)
          return null
        },
      },
    )
    expect(found.map((s) => s.name)).toEqual(['Ada'])
    expect(opened).toEqual([1])
  })

  it('keeps of a session outside only that an agent of the roster is open, and nothing of one the roster lacks', async () => {
    const opened: number[] = []
    const found = await all(
      [
        listed(1, 'Ada', '/work/secret-folder', 'busy'),
        listed(2, 'Ada', '/work/secret-folder'),
        listed(3, 'Typed by somebody', '/work/secret-folder'),
      ],
      { recorded: async (pid) => (opened.push(pid), null) },
    )
    expect(found).toEqual({ sessions: [], elsewhere: ['Ada'] })
    expect(opened).toEqual([])
  })

  it('shows the session inside of an agent that has one outside too', async () => {
    const found = await all([listed(1, 'Ada', '/work/other', 'busy'), listed(2, 'Ada', '/work/example')])
    expect(found.sessions.map((s) => s.id)).toEqual(['id-2'])
    expect(found.elsewhere).toEqual([])
  })

  it('adds when the status changed and the desktop id from the session file', async () => {
    record(1)
    expect(await read([listed(1, 'Ada', '/work/example', 'busy')])).toEqual([
      {
        id: 'id-1',
        pid: 1,
        name: 'Ada',
        folder: '/work/example',
        status: 'busy',
        statusSince: 2_000,
        startedAt: 1_000,
        desktopId: 'desktop-1',
      },
    ])
  })

  it('works without the undocumented file, or with one left by another session', async () => {
    record(2, { sessionId: 'an-earlier-one' })
    writeFileSync(join(claude, 'sessions', '3.json'), 'not json')
    const found = await read([1, 2, 3].map((pid) => listed(pid, 'Ada', '/work/example')))
    expect(found.map((s) => [s.id, s.statusSince])).toEqual([
      ['id-1', null],
      ['id-2', null],
      ['id-3', null],
    ])
  })

  it('keeps a live session when an earlier process left a file with its process id', async () => {
    record(1, { sessionId: 'an-earlier-one' })
    const found = await read([listed(1, 'Ada', '/work/example')], { check: async () => 'other' })
    expect(found.map((s) => [s.id, s.desktopId])).toEqual([['id-1', null]])
  })

  it('drops a session whose process id now belongs to another process', async () => {
    record(1)
    record(2)
    const found = await read([1, 2].map((pid) => listed(pid, 'Ada', '/work/example')), {
      check: async (pid) => (pid === 1 ? 'other' : 'same'),
    })
    expect(found.map((s) => s.id)).toEqual(['id-2'])
  })

  it('says so when the command prints something else, and skips an entry it cannot use', () => {
    expect(() => parseSessions('Usage: claude')).toThrow("didn't print a list")
    expect(() => parseSessions('{}')).toThrow("didn't print a list")
    expect(parseSessions('[null, {"pid": 1}]')).toEqual([])
  })
})

describe('a workspace folder', () => {
  it.each([
    ['/a/b', true],
    ['/a/b/c', true],
    ['/a/b/..c', true],
    ['/a', false],
    ['/a/bc', false],
  ])('/a/b holds %s: %s', (path, inside) => expect(isInside('/a/b', path)).toBe(inside))

  it('is matched by its own name and by the one behind a link', () => {
    const link = join(claude, 'link')
    symlinkSync(join(claude, 'sessions'), link)
    expect(bothNames(link)).toHaveLength(2)
    expect(bothNames('/nowhere/at/all')).toEqual(['/nowhere/at/all'])
  })
})

describe('a process', () => {
  const stat = `5 (a name) with) ${['S', ...Array.from({ length: 18 }, (_, i) => i), '77', '0'].join(' ')}`

  it('start time is found past a name that holds spaces and brackets', () =>
    expect(startTime(stat)).toBe('77'))

  it.runIf(process.platform === 'linux')('is compared with the recorded start time', async () => {
    const { readFileSync } = await import('node:fs')
    const own = startTime(readFileSync(`/proc/${process.pid}/stat`, 'utf8'))
    expect(await checkProcess(process.pid, own)).toBe('same')
    expect(await checkProcess(process.pid, '1')).toBe('other')
    expect(await checkProcess(2 ** 30, '1')).toBe('other')
  })

  it('is not judged where the start time cannot be read', async () => {
    expect(await checkProcess(process.pid, '1', 'darwin')).toBe('unknown')
    expect(await checkProcess(process.pid, null)).toBe('unknown')
  })
})

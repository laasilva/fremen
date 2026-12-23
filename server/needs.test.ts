import { describe, expect, it } from 'vitest'
import type { Agent } from './config.ts'
import type { Need, NeedsFirst, OwnerIssue } from './events.ts'
import type { ReadPull } from './github/pulls.ts'
import { canMerge, needsOf, withStanding } from './needs.ts'
import { closedReaders } from './readers.ts'

const APP = 'example-org/example-app'
const SITE = 'example-org/example-site'
const day = (n: number) => `2030-01-${String(n).padStart(2, '0')}T10:00:00Z`
const pull = (number: number, change: Partial<ReadPull> = {}): ReadPull => ({
  repository: APP,
  number,
  title: `Pull ${number}`,
  url: '',
  agent: 'Grace',
  draft: false,
  openedAt: day(number),
  read: { by: 'Ada', verdict: 'can leave draft', at: '2030-02-01T10:00:00Z', commit: null },
  changedSinceRead: false,
  checks: { state: 'passed', at: null, dated: 'check' }, tested: null,
  conflicts: false,
  size: { added: 96, removed: 12, files: 4 },
  outOfDraftAt: day(number),
  needsFirst: [], unreadable: null,
  unreadSince: null,
  ...change,
})
const issue = (number: number, change: Partial<OwnerIssue> = {}): OwnerIssue => ({
  repository: APP,
  number,
  agent: null,
  title: `Issue ${number}`,
  url: '',
  openedAt: day(number),
  decides: true,
  recommendations: [],
  holdsUp: [],
  ...change,
})
const after = (...numbers: number[]): Pick<ReadPull, 'needsFirst'> => ({
  needsFirst: numbers.map((n): NeedsFirst => ({ name: `${APP}#${n}`, from: 'line' })),
})

/** A row of the list in one line: its kind and number, how far it is set in, and where it stands. */
function line(n: Need): string {
  if (n.kind === 'open') return `open ${n.reader.name}`
  if (n.kind === 'stopped') return `stopped ${n.agent}`
  if (n.kind !== 'merge') return `${n.kind} ${n.issue.number}`
  const { stands, number } = n.pull
  const names = (all: NeedsFirst[]) => all.map((a) => a.name.split('#')[1]).join(',')
  const words =
    stands.can === 'after' ? `after ${names(stands.after)}`
    : stands.can === 'not yet' ? `waits ${stands.waits.map((w) => `${names([w])} ${w.why}`).join(', ')}`
    : stands.can
  return `${'.'.repeat(n.depth)}${number} ${words}`
}
const list = (pulls: ReadPull[], issues: OwnerIssue[] = []) => needsOf(withStanding(pulls), issues).map(line)

describe('a pull request waits for the owner', () => {
  it.each([
    ['out of draft, read, green, no conflict', {}, true],
    ['with no checks at all', { checks: { state: 'none', at: null, dated: 'check' } }, true],
    ['a draft', { draft: true }, false],
    ['with no reader', { read: null }, false],
    ['with changes asked', { read: { by: 'Ada', verdict: 'changes asked', at: '', commit: null } }, false],
    ['changed since it was read', { changedSinceRead: true }, false],
    ['with a failed check', { checks: { state: 'failed', at: null, dated: 'check' } }, false],
    ['with a pending check', { checks: { state: 'pending', at: null, dated: 'check' } }, false],
    ['with a conflict', { conflicts: true }, false],
    ['with its conflicts not worked out yet', { conflicts: null }, false],
  ] as [string, Partial<ReadPull>, boolean][])('%s: %s %s', (_, change, waits) =>
    expect(canMerge(pull(1, change))).toBe(waits),
  )
})

describe('the list', () => {
  it('is what to merge, what to decide, and what only the owner can do', () => {
    const issues = [issue(11), issue(12, { decides: false })]
    expect(list([pull(1)], issues)).toEqual(['1 now', 'decide 11', 'do 12'])
  })

  it('has the decisions by how many issues each holds up, and then the oldest', () => {
    const issues = [
      issue(15),
      issue(14),
      issue(13, { holdsUp: ['a/b#1'] }),
      issue(16, { holdsUp: ['a/b#1', 'a/b#2'] }),
      issue(12, { holdsUp: ['a/b#1'] }),
    ]
    expect(list([], issues)).toEqual(['decide 16', 'decide 12', 'decide 13', 'decide 14', 'decide 15'])
  })

  it('has what only the owner can do by age, whatever it holds up', () => {
    const only = { decides: false }
    expect(list([], [issue(14, { ...only, holdsUp: ['a/b#1'] }), issue(13, only)])).toEqual(['do 13', 'do 14'])
  })
})

describe('a closed reader', () => {
  const roster: Agent[] = [
    { name: 'Ada', role: 'Planner', project: null, plans: true },
    { name: 'Grace', role: 'Coder', project: null, plans: false, readers: ['Kei', 'Noor'] },
    { name: 'Bram', role: 'Coder', project: null, plans: false, readers: ['Kei'] },
    { name: 'Edsger', role: 'Coder', project: null, plans: false },
    { name: 'Kei', role: 'Coder', project: null, plans: false },
    { name: 'Noor', role: 'Designer', project: null, plans: false },
  ]
  const draft = (number: number, change: Partial<ReadPull> = {}) =>
    pull(number, { draft: true, agent: 'Bram', read: null, unreadSince: day(number), ...change })
  const raised = (pulls: ReadPull[], open: string[] | null = ['Ada']) =>
    closedReaders(roster, open && new Set(open), withStanding(pulls), new Map([['Kei', day(5)]]))
  const names = (...all: Parameters<typeof raised>) => raised(...all).map((r) => r.name)

  it('is one thing for the owner, however many drafts wait, the longest first', () => {
    expect(raised([draft(8), draft(7)])).toEqual([
      {
        name: 'Kei',
        since: day(5),
        of: ['Bram'],
        drafts: [7, 8].map((n) => ({ name: `${APP}#${n}`, title: `Pull ${n}`, url: '', since: day(n) })),
      },
    ])
  })

  it('is nothing while one of the two readers is open, and both when neither is', () => {
    const hers = draft(7, { agent: 'Grace' })
    expect(names([hers], ['Noor'])).toEqual([])
    expect(names([hers], ['Ada'])).toEqual(['Kei', 'Noor'])
    expect(raised([hers, draft(8)])[0]!.of).toEqual(['Grace', 'Bram'])
  })

  it('goes when the reader opens, or when a line about the last commit is there', () => {
    expect(names([draft(7)], ['Kei'])).toEqual([])
    expect(names([draft(7, { unreadSince: null })])).toEqual([])
  })

  it('is never raised for an agent with no readers, for no draft, or before the sessions are read', () => {
    expect(names([draft(7, { agent: 'Edsger' }), draft(8, { agent: null }), draft(9, { draft: false })])).toEqual([])
    expect(names([draft(7)], null)).toEqual([])
  })

  it('stands among what only the owner can do by how long its oldest draft has waited', () => {
    const issues = [issue(6, { decides: false }), issue(8, { decides: false }), issue(9)]
    expect(needsOf([], issues, raised([draft(9), draft(7)])).map(line)).toEqual(['decide 9', 'do 6', 'open Kei', 'do 8'])
  })
})

describe('the merge run', () => {
  it('has a stack of three from the bottom up, each set in and after the one below, then the oldest', () => {
    const stack = [pull(4, after(2)), pull(3, after(4)), pull(2)]
    expect(list([...stack, pull(5), pull(1)])).toEqual(['1 now', '2 now', '.4 after 2', '..3 after 4', '5 now'])
  })

  it('says the nearest one when a description names the whole stack under it', () => {
    const all = [pull(1), pull(2, after(1)), pull(3, after(1, 2)), pull(4, after(1, 2, 3))]
    expect(list(all.toReversed())).toEqual(['1 now', '.2 after 1', '..3 after 2', '..4 after 3'])
  })

  it('says both when it needs two that do not need each other, and puts it after the second', () => {
    expect(list([pull(1, after(2, 3)), pull(2), pull(3)])).toEqual(['2 now', '3 now', '.1 after 2,3'])
  })

  it('goes by when each left draft, not by when it was opened', () => {
    expect(list([pull(1, { outOfDraftAt: day(9) }), pull(2)])).toEqual(['2 now', '1 now'])
  })

  it.each([
    ['a draft', { draft: true }],
    ['in trouble', { conflicts: true }],
    ['in trouble', { checks: { state: 'failed', at: null, dated: 'check' } }],
    ['not read yet', { read: null }],
    ['changed since it was read', { changedSinceRead: true }],
  ] as [string, Partial<ReadPull>][])('keeps one that waits for another that is %s, and says so', (why, change) => {
    expect(list([pull(1, after(2)), pull(2, change)])).toEqual([`1 waits 2 ${why}`])
  })

  it('says that one waits for a draft, though it needs one that is the owner\'s too', () => {
    expect(list([pull(1, after(2, 3)), pull(2), pull(3, { draft: true })])).toEqual(['2 now', '.1 waits 3 a draft'])
  })

  it('says so too when the one that is the owner\'s needs that draft itself', () => {
    const all = [pull(1, { draft: true }), pull(2, after(1)), pull(3, after(1, 2))]
    expect(list(all)).toEqual(['2 waits 1 a draft', '.3 waits 1 a draft'])
    // Of several that aren't hers, the nearest.
    const drafts = [pull(1, { draft: true }), pull(2, { draft: true, ...after(1) }), pull(3, after(1, 2))]
    expect(list(drafts)).toEqual(['3 waits 2 a draft'])
  })

  it('has a stack from the bottom up when the one in the middle is a draft', () => {
    expect(list([pull(1, after(2)), pull(2, { draft: true, ...after(5) }), pull(5)])).toEqual(['5 now', '.1 waits 2 a draft'])
  })

  it('needs nothing of one that merged, in whatever letters it is written', () => {
    expect(list([pull(1, after(2))])).toEqual(['1 now'])
    const capitals: NeedsFirst[] = [{ name: `${APP.toUpperCase()}#2`, from: 'line' }]
    expect(list([pull(1, { needsFirst: capitals }), pull(2)])).toEqual(['2 now', '.1 after 2'])
  })

  it('leaves out neither of two that need each other, nor one that needs itself', () => {
    expect(list([pull(1, after(2)), pull(2, after(1))])).toEqual(['1 after 2', '.2 after 1'])
    expect(list([pull(1, after(1))])).toEqual(['1 now'])
    const circle = [pull(1, after(2, 3)), pull(2, after(1, 3)), pull(3, after(1, 2))]
    expect(list(circle)).toEqual(['1 after 2,3', '2 after 1,3', '.3 after 1,2'])
    // One that stands on the circle and is older than all of it comes after it.
    expect(list([pull(1, after(2)), pull(2, after(3)), pull(3, after(2))])).toEqual(['2 after 3', '.3 after 2', '..1 after 2'])
  })

  it('has only the repository\'s own when two of another need each other', () => {
    const site = { repository: SITE }
    const other = (n: number): Pick<ReadPull, 'needsFirst'> => ({ needsFirst: [{ name: `${SITE}#${n}`, from: 'line' }] })
    expect(list([pull(9, { ...site, ...other(8) }), pull(8, { ...site, ...other(9) }), pull(1)])).toEqual(['1 now', '8 after 9', '.9 after 8'])
  })

  it('goes by repository, the one with the oldest first', () => {
    const site = { repository: SITE }
    expect(list([pull(3), pull(2, site), pull(1), pull(9, site)])).toEqual(['1 now', '3 now', '2 now', '9 now'])
  })

  it('has a repository after another that it needs, though it has the oldest', () => {
    expect(list([pull(1, { repository: SITE, ...after(2) }), pull(2)])).toEqual(['2 now', '1 after 2'])
  })
})

describe('the release a title cuts', () => {
  const releases = { fix: 'patch', update: 'minor', feature: 'major' } as const
  const cut = (title: string, name = APP.toUpperCase()) =>
    withStanding([pull(1, { title })], [{ name, project: null, releases }])[0]!.release

  it.each([
    ['fix: a recipe keeps its photo', 'fix', 'patch'],
    ['update(list): sort by date', 'update', 'minor'],
    ['feature', 'feature', 'major'],
    ['docs: how to fix a recipe', 'docs', null],
    ['Fixes a recipe', 'Fixes', null],
    ['constructor: a word every object has', 'constructor', null],
    ['', '', null],
  ])('%o: %s %s', (title, word, cuts) => expect(cut(title)).toEqual({ word, cuts }))

  it('is nothing at all in a repository whose titles choose none', () => {
    expect(cut('fix: a recipe', SITE)).toBeNull()
    expect(withStanding([pull(1)], [{ name: APP, project: null, releases: null }])[0]!.release).toBeNull()
  })
})

it('puts the longest stop first, and one with no time last', () => {
  const stop = (agent: string, since: string | null) => ({ agent, project: null, stopped: { on: 'screen' as const, tool: null, since, call: null } })
  expect(needsOf([], [], [], [stop('Ada', null), stop('Alan', day(2)), stop('Grace', day(1))]).map(line)).toEqual(['stopped Grace', 'stopped Alan', 'stopped Ada'])
})

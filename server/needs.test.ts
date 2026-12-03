import { describe, expect, it } from 'vitest'
import type { OpenPull, OwnerIssue } from './events.ts'
import { canMerge, rankNeeds } from './needs.ts'

const APP = 'example-org/example-app'
const pull = (number: number, change: Partial<OpenPull> = {}): OpenPull => ({
  repository: APP,
  number,
  title: `Pull ${number}`,
  url: '',
  agent: 'Grace',
  draft: false,
  openedAt: `2030-01-${String(number).padStart(2, '0')}T10:00:00Z`,
  read: { by: 'Ada', verdict: 'can leave draft', at: '2030-02-01T10:00:00Z', commit: null },
  changedSinceRead: false,
  checks: { state: 'passed', at: null, dated: 'check' },
  conflicts: false,
  needsFirst: [],
  ...change,
})
const issue = (number: number, change: Partial<OwnerIssue> = {}): OwnerIssue => ({
  repository: APP,
  number,
  agent: null,
  title: `Issue ${number}`,
  url: '',
  openedAt: `2030-01-${number}T10:00:00Z`,
  decides: true,
  recommendations: [],
  holdsUp: [],
  ...change,
})
const order = (pulls: OpenPull[], issues: OwnerIssue[] = []) =>
  rankNeeds(pulls, issues).map((n) => `${n.rank} ${n.item.split('#')[1]}`)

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
  ] as [string, Partial<OpenPull>, boolean][])('%s: %s %s', (_, change, waits) =>
    expect(canMerge(pull(1, change))).toBe(waits),
  )
})

describe('the order', () => {
  it('is decisions holding up work, pull requests, what only she can do, then the rest', () => {
    const issues = [
      issue(11),
      issue(12, { decides: false }),
      issue(13, { holdsUp: ['a/b#1'] }),
      issue(14, { holdsUp: ['a/b#1', 'a/b#2'] }),
    ]
    expect(order([pull(2), pull(1)], issues)).toEqual(['1 14', '1 13', '2 1', '2 2', '3 12', '4 11'])
  })

  it('puts a pull request after the one its description needs first', () => {
    const second = pull(1, { needsFirst: [`${APP}#3`] })
    expect(order([second, pull(2), pull(3)])).toEqual(['2 2', '2 3', '2 1'])
  })

  it('puts a pull request after every one its description needs first', () => {
    const last = pull(1, { needsFirst: [`${APP}#2`, `${APP}#3`] })
    expect(order([last, pull(3), pull(2)])).toEqual(['2 2', '2 3', '2 1'])
    expect(order([last, pull(3), pull(2, { draft: true })])).toEqual(['2 3'])
  })

  it('leaves out one that waits for an open pull request that is not mergeable', () => {
    const waiting = pull(1, { needsFirst: [`${APP}#2`] })
    expect(order([waiting, pull(2, { draft: true })])).toEqual([])
    expect(order([waiting])).toEqual(['2 1'])
  })
})

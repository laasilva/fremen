import { describe, expect, it } from 'vitest'
import type { Need, OpenIssue, OpenPull, OwnerIssue, Pending, TreeNode } from '../../server/events.ts'
import { byMilestone, issueKind, issueParts, issueState, keyOf, openedOn, pendingOn, pullKind, toggled, type AnyIssue } from './kinds.ts'

// Every agent, repository and issue here is invented.
const APP = 'example-org/app'
const at = (day: number) => `2030-01-${String(day).padStart(2, '0')}T10:00:00Z`
const open = (number: number, change: Partial<OpenIssue> = {}): OpenIssue => ({
  repository: APP, number, title: `Issue ${number}`, url: '', openedAt: at(number), labels: [], milestone: null,
  assignees: [], forOwner: null, agent: null, blockedBy: [], holdsUp: [], ...change,
})
const owner = (number: number): OwnerIssue => ({
  repository: APP, number, title: `Issue ${number}`, url: '', openedAt: at(number), decides: true, agent: null, recommendations: [], holdsUp: [],
})
const any = (number: number, change: Partial<OpenIssue> = {}, its: OwnerIssue | null = null): AnyIssue => ({
  id: `issue:${APP}#${number}`, owner: its, issue: open(number, change),
})
const before = { name: `${APP}#1`, title: '', open: true, forOwner: false }
const pull = (number: number, change: Partial<OpenPull> = {}): OpenPull => ({
  repository: APP, number, title: `Pull ${number}`, url: '', agent: 'Grace', draft: true, openedAt: at(1), read: null,
  changedSinceRead: false, checks: { state: 'passed', at: null, dated: 'check' }, tested: null, conflicts: false, needsFirst: [], unreadable: null, unreadSince: null,
  size: { added: 1, removed: 0, files: 1 }, outOfDraftAt: null, stands: { can: 'now' }, release: null, ...change,
})
const need = (number: number) => ({ item: `pull:${APP}#${number}` }) as Need
const many = (n: number, from: number, change: Partial<OpenIssue> = {}) => Array.from({ length: n }, (_, i) => any(from + i, change))

it.each([
  [any(1, { blockedBy: [before], assignees: ['x'] }, owner(1)), 'For you'],
  [any(1, { blockedBy: [before], assignees: ['x'] }), 'Blocked'],
  [any(1, { blockedBy: [{ ...before, open: false }], assignees: ['x'] }), 'In progress'],
  // An agent writes its name there when it takes the issue.
  [any(1, { agent: 'Ada' }), 'In progress'],
  [any(1), 'Not started'],
  // Its other facts haven't been read yet.
  [{ ...any(1), owner: owner(1), issue: null }, 'For you'],
])('an issue is in one place, the first that fits: %#', (issue, state) => expect(issueState(issue)).toBe(state))

describe('a kind', () => {
  it('is one list up to five rows, in its order', () => {
    const rows = [any(1), any(2, { assignees: ['x'] }), any(3, { blockedBy: [before] }), any(4, {}, owner(4)), any(5)]
    const kind = issueKind(rows)
    expect('list' in kind && kind.list.map((i) => i.issue!.number)).toEqual([4, 3, 2, 1, 5])
    expect('parts' in issueKind([...rows, any(6)])).toBe(true)
  })

  it('closes a state of more than seven rows, never what she came to see, and always "Not started"', () => {
    const closed = (issues: AnyIssue[]) => {
      const kind = issueKind(issues)
      return 'parts' in kind ? kind.parts.map((p) => [p.state, p.rows.length, p.closed]) : kind
    }
    expect(closed([...many(8, 1, { blockedBy: [before] }), ...many(8, 10, { assignees: ['x'] }), any(30)])).toEqual([
      ['Blocked', 8, false], ['In progress', 8, true], ['Not started', 1, true],
    ])
    expect(closed(many(7, 1, { assignees: ['x'] }))).toEqual([['In progress', 7, false]])
    expect(closed(Array.from({ length: 9 }, (_, i) => any(i + 1, {}, owner(i + 1))))).toEqual([['For you', 9, false]])
    expect(closed(many(100, 1))).toEqual([['Not started', 100, true]])
  })

  it('puts the owner\'s pull requests first, in the order of "Needs you", and one in trouble is not hers', () => {
    const pulls = [pull(1), pull(2), pull(3, { conflicts: true }), pull(4), pull(5), pull(6)]
    const kind = pullKind(pulls, [need(4), need(2)])
    expect('parts' in kind && kind.parts.map((p) => [p.state, p.rows.map((r) => r.number)])).toEqual([
      ['For you', [4, 2]], ['In trouble', [3]], ['Other open', [1, 5, 6]],
    ])
  })
})

it('counts the issues in words, the most pressing first, without zeros', () => {
  const issues = [any(1, {}, owner(1)), any(2, { blockedBy: [before] }), ...many(3, 3)]
  expect(issueParts(issues)).toEqual([{ text: '1 for you', forYou: true }, { text: '1 blocked' }, { text: '3 not started' }])
})

it('opens "Not started" by milestone: due first, then by number, none last, and the oldest first inside', () => {
  const m = (title: string, number: number, dueOn: string | null = null) => ({ milestone: { title, number, dueOn } })
  const groups = byMilestone([any(9), any(8, m('Later', 1)), any(3, m('Second', 5, at(20))), any(2, m('First', 7, at(10))), any(1, m('Later', 1)), any(4, m('Last', 2))])
  expect(groups.map((g) => [g.title, g.rows.map((r) => r.issue!.number)])).toEqual([
    ['First', [2]], ['Second', [3]], ['Later', [1, 8]], ['Last', [4]], ['No milestone', [9]],
  ])
})

describe('what was opened in place', () => {
  it('is opened and closed by its own key, and each node keeps its own', () => {
    const key = keyOf('issues', 'Not started')
    const once = toggled(new Set(), 'project:Orchard', key)
    expect(openedOn('project:Orchard', once).has(key)).toBe(true)
    expect(openedOn('project:Lantern', once).size).toBe(0)
    // A node's name can be the start of another's.
    expect(openedOn('project:Orch', once).size).toBe(0)
    expect(openedOn('project:Orchard', once).has(keyOf('pulls', 'Not started'))).toBe(false)
    expect(openedOn('project:Orchard', toggled(once, 'project:Orchard', key)).size).toBe(0)
  })
})

describe('what is pending on a node', () => {
  const node = (id: string, change: Partial<TreeNode> = {}): TreeNode => ({
    id, type: 'agent', name: id, role: null, status: 'idle', since: null, summary: null,
    holds: { sessions: [], pulls: [], merged: [], issues: [] }, children: [], ...change,
  })
  const grace = node('agent:Grace', { holds: { ...node('x').holds, pulls: [pull(1)] } })
  const project = node('project:Orchard', { type: 'project', holds: { ...node('x').holds, pulls: [pull(2, { agent: null })], issues: [owner(3), owner(4)] }, children: [grace] })
  const tree = node('agent:Ada', { children: [project] })
  const id = (n: number) => `issue:${APP}#${n}`
  const pending: Pending = {
    // 4 is the owner's and not read in this list yet. 5 was, and isn't in the fresher one now.
    issues: [open(3, { forOwner: { decides: true, recommendations: [] } }), open(5, { forOwner: { decides: true, recommendations: [] } }), open(6)],
    nodes: {
      'project:Orchard': { pulls: [`pull:${APP}#1`, `pull:${APP}#2`], issues: [id(3), id(5), id(6)], merged: [`pull:${APP}#8`] },
      'agent:Grace': { pulls: [`pull:${APP}#1`], issues: [id(3)], merged: [] },
    },
  }
  const done = { repository: APP, number: 8, title: '', url: '', agent: 'Grace', mergedAt: at(1) }

  it('is a project\'s whole, its agents\' work included, with the owner\'s issues from the fresher list', () => {
    const { pulls, issues, merged } = pendingOn(project, tree, pending, [done])
    expect(pulls.map((p) => p.number)).toEqual([1, 2])
    expect(issues.map((i) => [i.id, i.owner !== null, i.issue !== null])).toEqual([[id(3), true, true], [id(4), true, false], [id(6), false, true]])
    expect(merged).toEqual([done])
  })

  it('is an agent\'s own, and nothing on a node with nothing', () => {
    expect(pendingOn(grace, tree, pending, []).issues.map((i) => i.id)).toEqual([id(3)])
    expect(pendingOn(tree, tree, pending, [])).toEqual({ pulls: [], issues: [], merged: [] })
  })
})

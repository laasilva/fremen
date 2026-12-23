import type { ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Activity, AgentDetail, HubState, Known, Need, OpenIssue, Spendings, OpenPull, OwnerIssue, Stopped, Summary, TreeNode, Turn } from '../../server/events.ts'
import { issueOfBranch, turnLine } from './AgentDetail.tsx'
import { DemoStrip, olderIssues, projectOf, TopBar } from './App.tsx'
import { NodeText } from './Canvas.tsx'
import { ActivitySection, dayWords, doing, quietSince, Messages, Strip, wrote } from './Activity.tsx'
import { ago, clock } from './ago.ts'
import { holderOf, needsIn, shortFolder, summaryParts } from './holding.ts'
import { IssueFacts } from './IssueFacts.tsx'
import { keyOf, type AnyIssue } from './kinds.ts'
import { layout } from './layout.ts'
import { Panel, PullText } from './Panel.tsx'
import { IssuesSection } from './PendingKinds.tsx'
import { PullFacts } from './PullFacts.tsx'
import { ReaderFacts } from './ReaderFacts.tsx'
import { UnreleasedSection } from './Unreleased.tsx'
import { everyone, figure, SpendingSection, spentOn, today, total } from './Spending.tsx'

const at = '2030-01-01T10:00:00.000Z'
const later = (s: number) => Date.parse(at) + s * 1000

it.each([
  [-2, '0 s ago'],
  [59, '59 s ago'],
  [60, '1 min ago'],
  [3 * 3600 + 120, '3 h 2 min ago'],
  [5 * 3600, '5 h ago'],
  [3 * 86400, '3 days ago'],
])('%i seconds later reads "%s"', (s, text) => expect(ago(at, later(s))).toBe(text))

it('shows each source, how fresh it is and what went wrong, and a lost stream', () => {
  const hub = {
    startedAt: at,
    sentAt: at,
    demo: false,
    sources: [
      {
        id: 'sessions' as const,
        name: 'Sessions',
        covers: '1 workspace folder',
        lastReadAt: at,
        problem: 'The claude command was not found.',
      },
    ],
  }
  const html = renderToStaticMarkup(<TopBar hub={hub} merged={[]} connected={false} now={later(90)} />)
  expect(html).toContain('Not connected')
  expect(html).toContain('read 1 min ago')
  expect(html).toContain('The claude command was not found.')
})

const node = (id: string, change: Partial<TreeNode> = {}): TreeNode => ({
  id,
  type: 'agent',
  name: id,
  role: null,
  status: 'idle',
  since: at,
  summary: null,
  holds: { sessions: [], pulls: [], merged: [], issues: [] },
  children: [],
  ...change,
})

describe('the tree on the canvas', () => {
  const text = (n: TreeNode, needs = 0) =>
    renderToStaticMarkup(<NodeText node={n} needs={needs} now={later(240)} />)

  it('says a status and for how long', () => {
    expect(text(node('Ada', { status: 'busy' }))).toContain('Working · 4 min')
    expect(text(node('Ada', { status: 'closed', since: null }))).toContain('Closed<')
  })

  it.each([
    [{ open: 6, trouble: 1, merged: 2 }, 2, '1 in trouble · 2 for you · 3 more open · 2 merged today'],
    [{ open: 1, trouble: 0, merged: 2 }, 0, '1 open · 2 merged today'],
    [{ open: 0, trouble: 0, merged: 3 }, 0, '3 merged today'],
    [{ open: 0, trouble: 0, merged: 0 }, 0, ''],
  ])('sums up %o with %i for the owner as "%s"', (counts, forYou, words) =>
    expect(
      summaryParts({ state: 'none', ...counts } as Summary, forYou)
        .map((p) => p.text)
        .join(' · '),
    ).toBe(words),
  )

  it('has a mark for each colour, and the clock only when nothing is for the owner', () => {
    const marked = (state: Summary['state'], open: number, trouble: number, merged: number, forYou: number) =>
      [...text(node('Ada', { summary: { state, open, trouble, merged } }), forYou).matchAll(/data-mark="(\w+)"/g)]
        .map((m) => m[1])
        .join()
    expect(marked('trouble', 2, 1, 0, 1)).toBe('trouble')
    expect(marked('pending', 2, 0, 0, 0)).toBe('pending')
    expect(marked('pending', 2, 0, 0, 1)).toBe('')
    expect(marked('merged', 0, 0, 2, 0)).toBe('merged')
    expect(marked('none', 0, 0, 0, 0)).toBe('')
  })

  it('has one count for the owner, of pull requests and issues, and counts an issue as no pull request', () => {
    const words = (open: number, forYou: number, issues: number) =>
      summaryParts({ state: 'pending', open, trouble: 0, merged: 0 }, forYou, issues).map((p) => `${p.mark ?? ''}${p.forYou ? '◆' : ''} ${p.text}`)
    expect(words(3, 2, 1)).toEqual(['◆ 2 for you', ' 2 more open'])
    expect(words(3, 1, 1)).toEqual(['◆ 1 for you', 'pending 3 open'])
    expect(words(0, 1, 1)).toEqual(['◆ 1 for you'])
    const holds = { sessions: [], pulls: [], merged: [], issues: [{ number: 7 } as OwnerIssue] }
    for (const status of ['idle', 'closed'] as const) {
      // Closed, it keeps its node: one line has no place for what waits.
      const asks = node('Ada', { status, summary: { state: 'none', open: 0, trouble: 0, merged: 0 }, holds })
      expect(text(asks, 1)).toContain('1 for you')
      expect(text(asks, 1)).not.toContain('No pull requests')
      expect(text(asks, 1)).toContain('fr-node-top')
    }
  })

  it('says an agent has no pull request, in words', () => {
    const summary: Summary = { state: 'none', open: 0, trouble: 0, merged: 0 }
    expect(text(node('Ada', { summary }))).toContain('No pull requests open or merged today')
  })

  it('marks a node that holds something for the owner, and counts several sessions', () => {
    const summary: Summary = { state: 'pending', open: 1, trouble: 0, merged: 0 }
    const plain = (n: TreeNode, needs: number) => text(n, needs).replace(/<[^>]+>/g, '')
    const troubled = { ...summary, open: 3, trouble: 1 }
    expect(plain(node('Ada', { summary: troubled }), 1)).toContain('1 in trouble · ◆ 1 for you · 1 more open')
    expect(text(node('Ada', { summary }))).not.toContain('◆')
    const session = { id: '1', status: 'idle' as const, since: at, startedAt: at, desktopId: null, folder: null }
    const two = node('Ada', { holds: { ...node('x').holds, sessions: [session, session] } })
    expect(text(two)).toContain('2 sessions')
  })

  it("says what a project's own panel lists", () => {
    const project = node('Example', { type: 'project', status: null, children: [node('Grace')] })
    const issue = { decides: true, repository: pull.repository, number: 1 } as OwnerIssue
    const holds = { ...project.holds, pulls: [{ ...pull, agent: null }], issues: [issue, { ...issue, decides: false }] }
    const plain = text({ ...project, holds }).replace(/<[^>]+>/g, '')
    expect(plain).toContain(
      '1 agent · ◆ 1 decision for you · ◆ 1 thing only you can do · 1 pull request with no author named',
    )
    const outside = { ...holds, issues: [], pulls: [pull] }
    expect(text({ ...project, holds: outside })).toContain('1 pull request with no author in the roster')
  })

  it('runs top to bottom: groups side by side, and each group\'s agents in one column', () => {
    const root = node('Ada', {
      children: [
        node('Example', { type: 'project', children: [node('Grace'), node('Alan')] }),
        node('Other', { type: 'project', children: [node('Edsger')] }),
      ],
    })
    const { nodes, edges } = layout(root, [])
    const places = new Set(nodes.map((n) => `${n.position.x},${n.position.y}`))
    expect([nodes.length, places.size, edges.length]).toEqual([6, 6, 5])
    const place = new Map(nodes.map((n) => [n.id, n.position]))
    for (const e of edges) expect(place.get(e.source)!.y).toBeLessThan(place.get(e.target)!.y)
    expect(place.get('Grace')!.x).toBe(place.get('Alan')!.x)
    expect(place.get('Example')!.y).toBe(place.get('Other')!.y)
    expect(place.get('Example')!.x).toBeLessThan(place.get('Other')!.x)
  })

  it('runs to the right: groups in one column, each group\'s agents in a row, and no two over each other', () => {
    const root = node('Ada', {
      children: [
        node('Example', { type: 'project', children: [node('Grace'), node('Alan')] }),
        node('Other', { type: 'project', children: [node('Edsger')] }),
      ],
    })
    const heights = new Map([['Ada', 300], ['Grace', 120], ['Alan', 260], ['Example', 90], ['Other', 200], ['Edsger', 60]])
    const { nodes, edges } = layout(root, [], heights, 'right')
    const place = new Map(nodes.map((n) => [n.id, n.position]))
    for (const e of edges) expect(place.get(e.source)!.x).toBeLessThan(place.get(e.target)!.x)
    expect(place.get('Grace')!.y).toBe(place.get('Alan')!.y)
    expect(place.get('Example')!.x).toBe(place.get('Other')!.x)
    const boxes = nodes.map((n) => ({ id: n.id, x: n.position.x, y: n.position.y, r: n.position.x + 244, b: n.position.y + heights.get(n.id)! }))
    for (const a of boxes)
      for (const b of boxes)
        if (a.id < b.id) expect(a.r <= b.x || b.r <= a.x || a.b <= b.y || b.b <= a.y, `${a.id} and ${b.id}`).toBe(true)
    // The same nodes and the same traces, whichever way it reads.
    const down = layout(root, [], heights)
    expect(new Set(nodes.map((n) => n.id))).toEqual(new Set(down.nodes.map((n) => n.id)))
    expect(edges).toEqual(down.edges)
    // With nothing but the planner there is still a tree.
    expect(layout(node('Ada'), [], new Map(), 'right').nodes).toHaveLength(1)
  })
})

const pull: OpenPull = {
  repository: 'example-org/example-app',
  number: 7,
  title: 'Scale a recipe',
  url: 'https://github.com/example-org/example-app/pull/7',
  agent: 'Grace',
  draft: false,
  openedAt: at,
  read: null,
  checks: { state: 'passed', at, dated: 'check' }, tested: null,
  conflicts: false,
  changedSinceRead: false,
  needsFirst: [], unreadable: null,
  unreadSince: null,
  size: { added: 96, removed: 12, files: 4 },
  outOfDraftAt: at,
  stands: { can: 'not hers', why: 'not read yet' },
  release: null,
}

type Held = ComponentProps<typeof Panel>['held']
const holding = (change: Partial<Held>) => ({
  held: { pulls: [], issues: [], merged: [], ...change },
  roster: new Set(['Ada', 'Grace', 'Alan']),
  issuesReadAt: null,
  detail: null,
  issues: [],
  project: null,
})

describe('the side panel', () => {
  const need = (number: number): Need => ({
    kind: 'merge',
    item: `pull:example-org/example-app#${number}`,
    pull: { ...pull, number },
    depth: 0,
  })
  const pulls = [7, 8, 9].map((number) => ({ ...pull, number, title: `Pull ${number}`, url: `u${number}` }))
  const grace = node('Grace', { holds: { sessions: [], pulls, merged: [], issues: [] } })
  const tree = node('Ada', { children: [node('Example', { type: 'project', children: [grace] })] })

  it('opens for the node that holds an item, and counts what waits there', () => {
    expect(holderOf(tree, need(8).item)?.id).toBe('Grace')
    expect(holderOf(tree, need(99).item)).toBeNull()
    expect(needsIn(grace, [need(8), need(9), need(99)])).toBe(2)
  })

  it('lists an agent\'s pull requests with their links: for the owner, in trouble, then the rest', () => {
    const mixed = [pulls[0]!, { ...pulls[1]!, conflicts: true }, pulls[2]!]
    const needs = [need(9)]
    const agent = { ...grace, holds: { ...grace.holds, pulls: mixed } }
    const html = renderToStaticMarkup(
      <Panel {...holding({ pulls: mixed })} activity={undefined} spending={null} node={agent} needs={needs} now={later(0)} inside={null} open={() => {}} back={() => {}} />,
    )
    expect([...html.matchAll(/href="(u\d)"/g)].map((m) => m[1])).toEqual(['u9', 'u8', 'u7'])
  })

  it.each([
    ['/work/example/tools', '…/example/tools'],
    ['/work/a/b/c/example/tools', '…/example/tools'],
    ['/work/tools', '/work/tools'],
    ['/', '/'],
  ])('shows an unknown session in %s as %s, with the whole path on hover', (path, shown) => {
    expect(shortFolder(path)).toBe(shown)
    const session = { id: '1', status: 'busy' as const, since: at, startedAt: at, desktopId: null, folder: path }
    const strangers = node('Unnamed session', { type: 'session', holds: { ...grace.holds, pulls: [], sessions: [session] } })
    const html = renderToStaticMarkup(
      <Panel {...holding({})} activity={undefined} spending={null} node={strangers} needs={[]} now={later(60)} inside={null} open={() => {}} back={() => {}} />,
    )
    expect(html).toContain(`title="${path}"`)
    expect(html).toContain(`Unnamed session · ${shown}<`)
  })
})

describe('everything pending, by kind', () => {
  const open = (number: number, change: Partial<OpenIssue> = {}): AnyIssue => ({
    id: `issue:example-org/example-app#${number}`,
    owner: null,
    issue: {
      repository: 'example-org/example-app', number, title: `Issue ${number}`, url: `i${number}`, openedAt: at, labels: [], milestone: null,
      assignees: [], forOwner: null, agent: null, blockedBy: [], holdsUp: [], ...change,
    },
  })
  const owner = (number: number, change: Partial<OwnerIssue> = {}): AnyIssue => ({
    ...open(number),
    owner: { repository: 'example-org/example-app', number, title: `Issue ${number}`, url: `i${number}`, openedAt: at, decides: true, agent: null, recommendations: [], holdsUp: [], ...change },
  })
  const blockedBy = [{ name: 'example-org/example-app#60', title: 'How long?', open: true, forOwner: true }]
  const draw = (type: 'agent' | 'project', held: Partial<Held>, change: Partial<ComponentProps<typeof Panel>> = {}) =>
    renderToStaticMarkup(
      <Panel {...holding(held)} node={node('Grace', { type })} activity={undefined} spending={null} needs={[]} now={later(86_400)} inside={null} open={() => {}} back={() => {}} {...change} />,
    ).replaceAll('&quot;', '"')
  const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

  it('has each kind with its count and its line of words, and leaves out an empty one', () => {
    const html = draw('project', { pulls: [pull], issues: [owner(1), open(2, { blockedBy }), open(3)] })
    expect(html).toContain('<h3>Pull requests</h3><b>1 open</b>')
    expect(html).toContain('<h3>Issues</h3><b>3 open</b>')
    expect(plain(html)).toContain('◆ 1 for you · 1 blocked · 1 not started')
    expect(draw('project', { pulls: [pull] })).not.toContain('Issues')
    expect(draw('agent', { issues: [open(1)] })).not.toContain('<h3>Pull requests')
  })

  it('says whose each row is in a project, and not in an agent\'s own panel', () => {
    const issues = [
      open(1, { agent: 'Ada', assignees: ['x'] }), open(2, { assignees: ['x'] }), open(3),
    ]
    const pulls = [pull, { ...pull, number: 8, url: 'u8', agent: null }, { ...pull, number: 9, url: 'u9', agent: 'Edsger' }]
    const project = plain(draw('project', { issues, pulls }))
    for (const words of [
      'example-app#1 · Ada · 24 h ago', 'example-app#2 · No agent named · ', 'example-app#3 · Not started · ',
      'Grace · example-app#7 · ', 'No author named · example-app#8', 'Edsger, not in the roster · example-app#9',
    ]) expect(project).toContain(words)
    const agent = plain(draw('agent', { issues: issues.slice(0, 1), pulls: [pull] }))
    expect(agent).toContain('example-app#1 · In progress · ')
    expect(agent).not.toContain('Ada')
    expect(agent).not.toContain('Grace · example-app')
  })

  it('has the owner\'s issues first, each with its kind, its recommendation and what it holds up', () => {
    const html = draw('project', { issues: [open(1), owner(5, { recommendations: ['Recommendation: 30 days.'], holdsUp: ['example-org/example-app#61'] }), owner(6, { decides: false })] })
    expect(html).not.toContain('Decisions and things only you can do')
    expect([...html.matchAll(/data-opens="issue:[^"]+#(\d+)"/g)].map((m) => m[1])).toEqual(['5', '6', '1'])
    expect(plain(html)).toContain('example-app#5 · A decision · 24 h ago Holds up example-app#61 · Recommendation: 30 days.')
    // It names its agent in a project's panel, and not in the agent's own.
    const asks = { issues: [owner(5, { agent: 'Grace' })] }
    expect(plain(draw('project', asks))).toContain('A decision · Grace · 24 h ago')
    expect(plain(draw('agent', asks))).toContain('A decision · 24 h ago')
    expect(plain(html)).toContain('example-app#6 · Only you can do')
  })

  it('says what blocks an issue in plain ink, never as trouble', () => {
    const html = draw('project', { issues: [open(2, { blockedBy, assignees: ['x'] })] })
    expect(html).toContain('<span class="fr-row-note">Blocked by example-app#60</span>')
    expect(html).not.toMatch(/fr-row bad|fr-row-trouble/)
  })

  it('has every row of a state that stands open, in both kinds, when a kind is split', () => {
    const issues = [owner(1), open(2, { blockedBy }), open(3, { assignees: ['x'] }), open(4), open(5), open(6)]
    const pulls = Array.from({ length: 6 }, (_, i) => ({ ...pull, number: 20 + i, url: `p${i}`, conflicts: i === 0 }))
    const html = draw('project', { issues, pulls })
    expect([...html.matchAll(/data-opens="issue:[^"]+#(\d+)"/g)].map((m) => m[1])).toEqual(['1', '2', '3'])
    expect([...html.matchAll(/data-opens="pull:[^"]+#(\d+)"/g)]).toHaveLength(6)
    expect([...html.matchAll(/<h4 class="fr-sub"><span>([^<]+)<\/span> <b>(\d+)/g)].map((m) => `${m[1]} ${m[2]}`)).toEqual(['In trouble 1', 'Other open 5', 'For you 1', 'Blocked 1', 'In progress 1'])
  })

  it('reads at a glance with a hundred issues nobody started: one key that opens', () => {
    const html = draw('project', { issues: Array.from({ length: 100 }, (_, i) => open(i + 1)) })
    expect(html).toMatch(/<button type="button" class="fr-sub" aria-expanded="false">.*<span>Not started<\/span> <b>100<\/b><\/button>/)
    expect(html).not.toContain('data-opens')
  })

  it('opens "Not started" to its milestones, and a milestone to its rows', () => {
    const m = { title: 'First release', number: 1, dueOn: null }
    const issues = [...Array.from({ length: 6 }, (_, i) => open(i + 1, { milestone: m })), open(9)]
    const shown = (...opened: string[]) => {
      const rows = { now: later(60), whose: true, item: null, shown: null, open: () => {}, opened: new Set(opened), toggle: () => {} }
      const html = renderToStaticMarkup(<IssuesSection issues={issues} roster={new Set()} rows={rows} readAt={null} />)
      return [...html.matchAll(/aria-expanded="(\w+)".*?<span>([^<]+)<\/span> <b>(\d+)|data-opens="issue:[^"]+#(\d+)"/g)].map((f) => f[4] ?? `${f[2]} ${f[3]} ${f[1]}`)
    }
    const all = keyOf('issues', 'Not started')
    expect(shown()).toEqual(['Not started 7 false'])
    expect(shown(all)).toEqual(['Not started 7 true', 'First release 6 false', 'No milestone 1 false'])
    expect(shown(all, keyOf('milestone', 'First release'))).toEqual(['Not started 7 true', 'First release 6 true', '1', '2', '3', '4', '5', '6', 'No milestone 1 false'])
  })

  it('says when the roster does not know who has an issue', () => {
    const issues = [open(1, { agent: 'Edsger' })]
    expect(plain(draw('project', { issues }))).toContain('example-app#1 · Edsger, not in the roster · ')
  })

  it('says how old the issues are only when they are older than the pull requests', () => {
    const hub = (issues: string | null, github: string | null) =>
      ({ sources: [{ id: 'github', lastReadAt: github }, { id: 'issues', lastReadAt: issues }] }) as HubState
    const minutes = (n: number) => new Date(later(n * 60)).toISOString()
    expect(olderIssues(hub(minutes(0), minutes(7)))).toBe(minutes(0))
    expect(olderIssues(hub(minutes(7), minutes(7)))).toBeNull()
    expect(olderIssues(hub(null, minutes(7)))).toBeNull()
    expect(draw('project', { issues: [open(1)] }, { issuesReadAt: at })).toContain('Issues read 24 h ago')
    expect(draw('project', { issues: [open(1)] })).not.toContain('Issues read')
  })

  describe('an issue\'s facts', () => {
    const facts = (issue: AnyIssue) => plain(renderToStaticMarkup(<IssueFacts issue={issue} now={later(86_400)} />).replaceAll('&quot;', '"').replaceAll('&#x27;', "'"))

    it.each([
      [{ agent: 'Ada' }, 'Held by Ada Its description starts with "Agent: Ada". Assigned No On GitHub.'],
      [{ assignees: ['x'] }, 'Held by No agent named Its description doesn\'t start with an "Agent:" line. Assigned Yes On GitHub.'],
      [{}, 'State Not started Not assigned on GitHub. Held by No agent named'],
      [{ agent: 'Ada' }, 'State In progress Its description names an agent. Held by Ada'],
    ])('say who has it and how the hub knows: %#', (change, words) => expect(facts(open(1, change as Partial<OpenIssue>))).toContain(words))

    it('say its state, what blocks it, and why it is or is not the owner\'s turn', () => {
      const text = facts(open(61, { assignees: ['x'], blockedBy, labels: ['links'], milestone: { title: 'First release', number: 1, dueOn: null } }))
      expect(text).toContain('State In progress, and blocked Assigned on GitHub. One open issue blocks it.')
      expect(text).toContain('Blocked by example-app#60, open How long? · Waits for you')
      expect(text).toContain('Holds up Nothing Milestone First release Labels links Opened 24 h ago')
      expect(text).toContain('It is not for you. What blocks it is: example-app#60 waits for you.')
      expect(facts(owner(1))).toContain('It is for you: it has your label and a "Decide first" section.')
      expect(facts(open(1))).toContain("It is not for you: it doesn't have your label.")
    })

    it('say first that it waits for the owner, and then whether it is assigned', () => {
      expect(facts(owner(1))).toContain('State Waits for you: a decision It has your label. Held by No agent named Its description doesn\'t start with an "Agent:" line. Assigned No On GitHub.')
      expect(facts(owner(1, { decides: false }))).toContain('State Waits for you: only you can do It has your label.')
      const blocked = { ...owner(1), issue: open(1, { assignees: ['x'], blockedBy }).issue }
      expect(facts(blocked)).toContain('State Waits for you: a decision It has your label. One open issue blocks it. Held by No agent named')
    })

    it('leave nothing out of one that only the fresher list has', () => {
      const text = facts({ ...owner(1, { recommendations: ['Recommendation: 30 days.'] }), issue: null })
      expect(text).toContain('State Waits for you: a decision It has your label.')
      expect(text).toContain('Held by Not read yet')
      expect(text).toContain('It says Recommendation: 30 days.')
    })
  })
})

describe('more about an agent', () => {
  const clockAt = (hour: number, minute: number) => new Date(2030, 0, 2, hour, minute).toISOString()
  const noon = new Date(2030, 0, 2, 19, 24).getTime()
  const call = (id: string, name: string, minute: number, change: object = {}) => ({ id, name, at: clockAt(19, minute), end: clockAt(19, minute), words: null, ...change })
  const turn = (change: Partial<Turn> = {}): Turn => ({
    startedAt: clockAt(19, 2), endedAt: null, count: 31, mostly: ['Bash', 'Edit'],
    calls: [call('1', 'Bash', 22, { end: null, words: 'Run the tests' }), ...[20, 18, 17, 16, 15].map((m) => call(`c${m}`, 'Edit', m))], ...change,
  })
  const before = turn({ startedAt: clockAt(17, 21), endedAt: clockAt(18, 2), count: 58 })
  const session = (change: object = {}) => ({
    id: 's', status: 'busy' as const, since: clockAt(19, 2), startedAt: clockAt(9, 10), folder: 'orchard-app/server', branch: '61-share-links', model: 'model-a', effort: 'high', ...change,
  })
  const detail = (change: Partial<AgentDetail> = {}): AgentDetail => ({ sessions: [session()], reply: 'The expiry is stored.', turns: [turn(), before], known: [], ...change })
  const shareLinks = { repository: 'example-org/orchard-app', number: 61, title: 'Share links expire' } as OpenIssue
  const activity = { calls: [{ name: 'Bash', at: clockAt(19, 22), end: null }], lastHour: 42, strip: [], exchanges: [], others: 0, lastWrote: null } as Activity
  const html = (d: AgentDetail | null, change: Partial<ComponentProps<typeof Panel>> = {}) =>
    renderToStaticMarkup(
      <Panel {...holding({})} detail={d} issues={[shareLinks]} node={node('Tomas', { status: 'busy' })} activity={activity} spending={null} needs={[]} now={noon} inside={null} open={() => {}} back={() => {}} {...change} />,
    ).replaceAll('&quot;', '"')
  const plain = (text: string) => text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

  it('says where it works, with the issue its branch names, on what model, and since when', () => {
    const text = plain(html(detail({ sessions: [session(), session({ id: 't', startedAt: clockAt(11, 40), status: 'idle' })] })))
    expect(text).toContain('Working in orchard-app/server, on branch 61-share-links Share links expire · orchard-app#61')
    expect(text).toContain('Model model-a, effort high Sessions 2 open, the first since 09:10')
    expect(plain(html(detail({ sessions: [session({ folder: null, branch: null, model: null })] })))).toContain('Working in Outside the workspace folders Model Model not recorded yet Sessions 1 open, since 09:10')
  })

  it.each([
    ['61-share-links', 'orchard-app', 61], ['ixw-0061_share_links', 'orchard-app/.worktrees/ada/x', 61], ['ixw-0061_x', '.worktrees/ada/orchard-app-ixw-0061', 61],
    ['feature/61', 'orchard-app', 61], ['main', 'orchard-app', null], ['v61', 'orchard-app', null], ['61-share-links', 'lantern-site', null], ['62-x', 'orchard-app', null], [null, 'orchard-app', null], ['61-x', null, null],
  ])('finds the issue of the branch %j in %j: %s', (branch, folder, number) => expect(issueOfBranch(branch, folder, [shareLinks])?.number ?? null).toBe(number))
  it('finds none when two fit', () => {
    const other = { ...shareLinks, repository: 'other-org/orchard' } as OpenIssue
    expect(issueOfBranch('61-x', 'orchard-app', [shareLinks, other])).toBeNull()
  })

  it('has the agent\'s own words in quotation marks, under a label that says whose they are', () => {
    const text = html(detail())
    expect(text).toContain('<div class="fr-own"><span class="fr-label">Its last reply, first line</span><q>The expiry is stored.</q></div>')
    expect(text).toContain('Running <span class="fr-mono">Bash</span> for 2 min.<q class="own-words">Run the tests</q>')
    expect(text).toMatch(/<li class="fr-call">.*?<q>Run the tests<\/q><\/li>/)
    // Never on the canvas, which is not given them.
    expect(renderToStaticMarkup(<NodeText node={node('Tomas', { status: 'busy' })} needs={0} activity={activity} now={noon} />)).not.toMatch(/Run the tests|expiry/)
  })

  it('has the role and the project under its name', () => {
    const tomas = node('Tomas', { status: 'busy', role: 'Coder' })
    const text = plain(html(detail(), { node: tomas, project: 'Orchard' }))
    expect(text).toContain('Coder · Orchard')
    const orchard = node('Orchard', { type: 'project', children: [tomas] })
    expect(projectOf(node('Mara', { children: [orchard] }), tomas)).toBe('Orchard')
    expect(projectOf(node('Mara', { children: [node('Across', { type: 'group', children: [tomas] })] }), tomas)).toBeNull()
  })

  it('puts the description only beside the call it is of, and not another session\'s', () => {
    const other = { ...activity, calls: [{ name: 'Bash', at: clockAt(19, 23), end: null }] } as Activity
    expect(html(detail(), { activity: other })).not.toContain('own-words')
    expect(html(detail())).toContain('own-words')
  })

  it('says this turn in one line, or the last one, and a closed agent has no "Now"', () => {
    expect(turnLine(turn(), noon)).toBe('This turn · since 19:02 · 31 tool calls · mostly Bash and Edit')
    expect(turnLine(before, noon)).toBe('The last turn · ended 18:02 · ran 41 min · 58 tool calls')
    expect(turnLine(turn({ count: 1, mostly: ['Read'] }), noon)).toBe('This turn · since 19:02 · 1 tool call · mostly Read')
    expect(html(detail({ sessions: [] }), { node: node('Tomas', { status: 'closed' }) })).not.toContain('<h3>Now</h3>')
  })

  it('has the calls by turn: the last four of this one, and the rest closed', () => {
    const text = html(detail())
    expect(text).toMatch(/<h4 class="fr-sub"><span>This turn<\/span> <b>31<\/b>/)
    expect([...text.matchAll(/<li class="fr-call">/g)]).toHaveLength(4)
    expect([...text.matchAll(/aria-expanded="false">.*?<span>([^<]+)<\/span> <b>(\d+)/g)].map((m) => `${m[1]} ${m[2]}`)).toEqual(['Earlier in this turn 27', 'The turn before 58'])
    expect(plain(text)).toContain('Ended 18:02 · ran 41 min')
    expect(html(detail({ turns: [before] }))).toMatch(/<span>The last turn<\/span> <b>58/)
  })

  describe('worth knowing', () => {
    const known = (n: number, change: Partial<Known> = {}): Known => ({ with: `A${n}`, at: clockAt(14, 10), firstLine: `Line ${n}.`, reasons: ['nothing back'], silentSince: clockAt(14, 10), more: 0, ...change })

    it('has a plain tag for each reason, never the owner\'s amber, and the rule under its heading', () => {
      const text = html(detail({ known: [known(1), known(2, { reasons: ['not delivered', 'waits for the owner'], more: 12 }), known(3, { at: clockAt(19, 4), reasons: ['a decision waits'] })] }))
      const section = text.slice(text.indexOf('<h3>Worth knowing'), text.indexOf('<h3>Activity'))
      expect(section).not.toMatch(/fr-you|◆|fr-row you/)
      expect([...section.matchAll(/class="(fr-tag[^"]*)">([^<]+)/g)].map((m) => `${m[1]}: ${m[2]}`)).toEqual([
        'fr-tag: Nothing back for 5 h', 'fr-tag bad: Could not be delivered', 'fr-tag: Says it waits for you', 'fr-tag: Says a decision waits',
      ])
      expect(plain(section)).toContain('With A1 · 14:10 Line 1.')
      expect(plain(section)).toContain('With A3 · 20 min ago Line 3.')
      expect(plain(section)).toContain('and 12 more in this conversation')
      expect(plain(section)).toContain('Picked by these rules, not by reading them.')
      expect(section).not.toContain('href=')
    })

    it('counts the silence from the message nothing came back on', () => {
      const text = plain(html(detail({ known: [known(1, { at: clockAt(19, 4), reasons: ['not delivered', 'nothing back'] })] })))
      expect(text).toContain('Could not be delivered Nothing back for 5 h With A1 · 20 min ago')
    })

    it('is left out with nothing picked, and has the newest seven open', () => {
      expect(html(detail())).not.toContain('Worth knowing')
      const text = html(detail({ known: Array.from({ length: 9 }, (_, i) => known(i)) }))
      expect([...text.matchAll(/data-opens="known:/g)]).toHaveLength(7)
      expect(text).toMatch(/<span>Earlier<\/span> <b>2</)
    })
  })

  it('has a row for each session', () => {
    expect(plain(html(detail()))).toContain('Sessions 1 Working · 22 min Started 09:10 · model-a · effort high orchard-app/server · 61-share-links')
  })

  it('says the call a stop is on has no answer, and any other open call runs', () => {
    const asks = turn({ calls: [call('q', 'AskUserQuestion', 22, { end: null }), call('b', 'Bash', 21, { end: null })] })
    const stopped = { on: 'question' as const, tool: 'AskUserQuestion', since: clockAt(19, 22), call: clockAt(19, 22) }
    const text = plain(html(detail({ turns: [asks] }), { activity: { ...activity, stopped } }))
    expect(text).toMatch(/AskUserQuestion\s*no answer for \d+ min/)
    expect(text).toMatch(/Bash\s*running \d+ min/)
    expect(plain(html(detail({ turns: [asks] })))).toMatch(/AskUserQuestion\s*running \d+ min/)
  })

  it('says what a permission is for, with the agent\'s own line about the one call that waits', () => {
    const runs = turn({ calls: [call('b', 'Bash', 21, { end: null, words: 'Run the tests' }), call('r', 'Read', 20, { words: 'Another line' })] })
    const on = (change: Partial<Stopped>) => {
      const stopped: Stopped = { on: 'permission', tool: 'Bash', since: clockAt(19, 23), call: clockAt(19, 21), ...change }
      return plain(html(detail({ turns: [runs] }), { activity: { ...activity, stopped } })).split('This turn')[0]!
    }
    expect(on({})).toMatch(/Stopped on you · \d+ min Wants to run Bash , asked at 19:23\. Fremen shows the tool.*s name and the agent.*s own line about it, never the command itself\. Tomas says of the command Run the tests Answer in its session\./)
    expect(on({ call: null })).not.toContain('says of the command')
    expect(on({ call: null })).toMatch(/Fremen shows a tool.*s name and never what it was given\./)
    expect(on({ on: 'unknown', tool: null, since: null, call: null })).toMatch(/Stopped on you Answer in its session/)
  })

  it('shows what it knows before the hub has answered', () => {
    const text = plain(html(null))
    expect(text).toContain('Running Bash for 2 min.')
    expect(text).not.toMatch(/Working in|Worth knowing|This turn/)
  })
})

describe('a pull request', () => {
  const text = (change: Partial<OpenPull>, s = 60) =>
    renderToStaticMarkup(<PullText pull={{ ...pull, ...change }} now={later(s)} />)
      .replace(/<[^>]+>/g, '')
  const read = (verdict: 'can leave draft' | 'changes asked') => ({ by: 'Ada', verdict, at, commit: null })

  it.each([
    [{ draft: true }, 'Draft · no read yet'],
    [{ draft: true, read: read('changes asked') }, 'Draft · changes asked by Ada'],
    [{ draft: true, read: read('can leave draft') }, 'Draft · read by Ada'],
    [{}, 'Out of draft · no Read line'],
    [{ read: read('can leave draft') }, 'Out of draft · read by Ada'],
    [{ read: read('changes asked') }, 'Out of draft · changes asked by Ada'],
    [
      { read: read('can leave draft'), changedSinceRead: true },
      'Out of draft · read by Ada · changed since',
    ],
    [
      { read: { ...read('can leave draft'), commit: '398e8e4' } },
      'Out of draft · read by Ada at 398e8e4',
    ],
  ])('%o stands at "%s", and is never called ready', (change, words) => {
    expect(text(change)).toContain(`example-app#7 · ${words}`)
    expect(text(change)).not.toMatch(/ready/i)
  })

  it('shows when its checks ran, however long ago, and its trouble', () => {
    expect(text({}, 14 * 86400)).toContain('Checks passed 14 days ago')
    expect(text({ checks: { state: 'failed', at, dated: 'check' }, conflicts: true })).toContain(
      'Checks failed 1 min agoConflicts',
    )
    expect(text({ conflicts: null })).toContain('Conflicts not known yet')
    expect(text({})).not.toContain('onflicts')
    expect(text({ checks: { state: 'none', at: null, dated: 'check' } })).toContain('No checks')
    expect(text({ checks: { state: 'pending', at, dated: 'check' } }, 31 * 86400)).toContain(
      'Checks pending for 31 days',
    )
    expect(text({ checks: { state: 'pending', at, dated: 'commit' } }, 13 * 86400)).toContain(
      'Checks pending, last commit 13 days ago',
    )
  })

  it('says that its checks ran before main moved, once it is out of draft', () => {
    const tested = { base: 'main', startedAt: at, movedAt: at, old: true, by: 'times' as const }
    expect(text({ tested })).toContain('Checks passed 1 min ago, before main moved · opened')
    expect(text({ tested: { ...tested, old: false } })).not.toContain('before main')
    expect(text({ tested, draft: true })).not.toContain('before main')
  })

  it('has a title of its own size, as a sentence', () => {
    const html = renderToStaticMarkup(<PullFacts pull={pull} now={later(0)} />)
    expect(html).toContain('<h3 class="fr-item-title">Scale a recipe</h3>')
  })

  it('links to GitHub', () => {
    const html = renderToStaticMarkup(<PullFacts pull={pull} now={later(0)} />)
    expect(html).toContain('href="https://github.com/example-org/example-app/pull/7"')
  })
})

describe('activity', () => {
  const activity = (calls: Activity['calls']): Activity => ({
    calls,
    lastHour: 3,
    strip: [120, 121],
    exchanges: [
      { with: 'Grace', out: true, at, firstLine: 'Hello Grace', failed: true, count: 2 },
    ],
    others: 1,
    lastWrote: null,
  })
  const ended = activity([{ name: 'Read', at, end: at }])
  const running = activity([{ name: 'Bash', at, end: null }])

  it('names the tool running, or the last one, and when', () => {
    expect(doing(running, later(120))?.join('')).toBe('Running Bash for 2 min')
    expect(doing(ended, later(120))?.join('')).toBe('Last tool: Read, 2 min ago')
    expect(doing(undefined, later(0))).toBeNull()
  })

  it('names a tool of an MCP server by its own name on a node, and in full in the panel', () => {
    const name = 'mcp__example-browser__read_console_messages'
    const far = activity([{ name, at, end: null }])
    expect(doing(far, later(120))).toEqual(['Running ', 'read_console_messages', ' for 2 min'])
    expect(doing(activity([{ name: 'my__tool', at, end: null }]), later(120))?.[1]).toBe('my__tool')
    const two = node('Ada', { status: 'busy' })
    two.holds.sessions = [1, 2].map((n) => ({ id: `${n}`, folder: null, status: 'busy', since: null })) as never
    const html = renderToStaticMarkup(<NodeText node={two} needs={0} activity={far} now={later(120)} />)
    // Only the name may be cut, so it is the one part on its own.
    expect(html).toContain('<span>2 sessions · Running </span><span class="tool">read_console_messages</span><span> for 2 min</span>')
    const panel = renderToStaticMarkup(<ActivitySection activity={far} now={later(60)} talk={() => {}} />)
    expect(panel).toContain(name)
  })

  it('counts one thing as one', () => {
    const html = (change: object) =>
      renderToStaticMarkup(<ActivitySection activity={{ ...ended, ...change }} now={later(60)} talk={() => {}} />)
        .replaceAll('&#x27;', "'")
    expect(html({ lastHour: 1 })).toContain('<b>1 tool call in the last hour</b>')
    expect(html({ lastHour: 3 })).toContain('<b>3 tool calls in the last hour</b>')
    expect(html({ others: 1 })).toContain("<p>1 message with a session the roster doesn't name isn't shown.</p>")
    expect(html({ others: 3 })).toContain("<p>3 messages with sessions the roster doesn't name aren't shown.</p>")
  })

  it('is quiet only in a turn, after 10 minutes with no call and none running', () => {
    expect(quietSince('busy', ended, later(601))).toBe(at)
    expect(quietSince('busy', ended, later(599))).toBeNull()
    expect(quietSince('busy', running, later(3600))).toBeNull()
    expect(quietSince('idle', ended, later(3600))).toBeNull()
    const begun = node('Ada', { status: 'busy', since: new Date(later(300)).toISOString() })
    expect(renderToStaticMarkup(<NodeText node={begun} needs={0} activity={ended} now={later(720)} />)).toContain('Quiet · 12 min')
  })

  it('shows the first line of a message, and what failed, and never says unread or answered', () => {
    const html = renderToStaticMarkup(
      <ActivitySection activity={ended} now={later(60)} talk={() => {}} />,
    )
    expect(html).toContain('To Grace')
    expect(html).toContain('Hello Grace')
    expect(html).toContain('Could not be delivered')
    expect(html).not.toMatch(/unread|answered/i)
  })

  it('never says "From" of a message that could not be delivered', () => {
    const row = (out: boolean, failed: boolean) =>
      renderToStaticMarkup(
        <ActivitySection
          activity={{ ...ended, exchanges: [{ ...ended.exchanges[0]!, out, failed }] }}
          now={later(1800)}
          talk={() => {}}
        />,
      ).replace(/<[^>]+>/g, '')
    expect(row(false, true)).toContain('Grace wrote 30 min ago · Could not be delivered')
    expect(row(false, false)).toContain('From Grace 30 min ago')
    expect(row(true, true)).toContain('To Grace 30 min ago · Could not be delivered')
  })

  it('shows a conversation as text, whatever is in it', () => {
    const said = [{ from: 'Ada', at, text: '<b>One</b>\nTwo', failed: false }]
    const html = renderToStaticMarkup(<Messages own="Ada" said={said} now={later(60)} />)
    expect(html).toContain('&lt;b&gt;One&lt;/b&gt;\nTwo')
  })

  // Local times, so they hold in every time zone.
  const on = (day: number, hour: number, minute: number, year = 2030) => new Date(year, 0, day, hour, minute)
  const noon = on(2, 12, 0).getTime()

  it('tells a time by the clock, with the date when it is not today', () => {
    expect(clock(on(2, 9, 5).toISOString(), noon)).toBe('09:05')
    expect(clock(on(1, 23, 59).toISOString(), noon)).toBe('1 Jan, 23:59')
    expect(clock(on(1, 8, 0, 2029).toISOString(), noon)).toBe('1 Jan 2029, 08:00')
  })

  it('gives each message its time, and puts the other agent\'s apart from its own', () => {
    const said = [
      { from: 'Grace', at: on(1, 14, 58).toISOString(), text: 'One', failed: false },
      { from: 'Ada', at: on(2, 9, 5).toISOString(), text: 'Two', failed: false },
    ]
    const html = renderToStaticMarkup(<Messages own="Ada" said={said} now={noon} />)
    expect(html).toMatch(/<li class="other"><strong>Grace<\/strong> <time[^>]*>1 Jan, 14:58<\/time>/)
    expect(html).toMatch(/<li class="own"><strong>Ada<\/strong> <time[^>]*>09:05<\/time>/)
  })

  it('says who an idle agent last wrote to, and that nothing came back, only when nothing did', () => {
    const write = (back: boolean, time = on(2, 11, 10)) => ({ ...ended, lastWrote: { to: 'Grace', at: time.toISOString(), back } })
    expect(wrote('idle', write(false), noon)).toBe('Last wrote to Grace at 11:10. Nothing back since.')
    expect(wrote('idle', write(true), noon)).toBe('Last wrote to Grace at 11:10.')
    expect(wrote('idle', write(false, on(1, 16, 10)), noon)).toBe('Last wrote to Grace on 1 Jan at 16:10. Nothing back since.')
    expect(wrote('busy', write(false), noon)).toBeNull()
    expect(wrote('idle', ended, noon)).toBeNull()
    const line = (status: 'idle' | 'busy') =>
      renderToStaticMarkup(<NodeText node={node('Ada', { status })} needs={0} activity={write(false)} now={noon} />)
    expect(line('idle')).toContain('Last wrote to Grace at 11:10. Nothing back since.')
    expect(line('idle')).not.toContain('Last tool')
    expect(line('busy')).toContain('Last tool')
    expect(line('idle')).not.toMatch(/unread|answered/i)
  })

  it('says the day in words, with its breaks', () => {
    const part = (hour: number, minute: number) => hour * 12 + minute / 5
    expect(dayWords([], noon)).toBe('Nothing recorded today')
    expect(dayWords([part(9, 10)], noon)).toBe('Active today from 09:10 to 09:15')
    // Ten minutes with nothing is no break. Fifteen are.
    expect(dayWords([part(9, 0), part(9, 15)], noon)).toBe('Active today from 09:00 to 09:20')
    expect(dayWords([part(9, 0), part(9, 20)], noon)).toBe('Active today from 09:00 to 09:25, with 1 break of 15 minutes or more')
    expect(dayWords([part(9, 0), part(10, 0), part(11, 55)], noon)).toBe('Active today from 09:00 until now, with 2 breaks of 15 minutes or more')
  })

  it('marks now on the strip, and draws the hours to come apart from the idle ones', () => {
    const html = renderToStaticMarkup(<Strip parts={[108, 109, 120]} now={noon} />)
    expect(html).toContain('aria-label="Active today from 09:00 to 10:05, with 1 break of 15 minutes or more"')
    const lamps = [...html.matchAll(/<i(?: class="(\w+)")?>/g)].map((m) => m[1])
    expect(lamps).toHaveLength(48)
    expect(lamps.indexOf('now')).toBe(24)
    expect(lamps.slice(25).every((lamp) => lamp === 'later')).toBe(true)
    expect(lamps.flatMap((lamp, i) => (lamp === 'on' ? [i] : []))).toEqual([18, 20])
  })

  it('stands in the panel after the pull requests, and before spending and sessions', () => {
    const agent = node('Ada', { summary: { state: 'pending' } as Summary })
    agent.holds.pulls = [{ ...pull }]
    agent.holds.merged = [{ repository: 'example-org/api', number: 9, title: 'M', url: 'u', agent: 'Ada', mergedAt: at }] as never
    agent.holds.sessions = [1, 2].map((n) => ({ id: `${n}`, folder: null, status: 'idle', since: null })) as never
    const spending: Spendings = { agents: { Ada: { week: Array.from({ length: 7 }, () => ({ input: 1, output: 1, cost: 1 })), context: 5 } }, pricesFrom: '2030-01-01', unpriced: [] }
    const html = renderToStaticMarkup(
      <Panel {...holding({ pulls: agent.holds.pulls, merged: agent.holds.merged })} node={agent} activity={ended} spending={spending} needs={[]} now={later(60)} inside={null} open={() => {}} back={() => {}} />,
    )
    expect([...html.matchAll(/<h3>([^<]+)/g)].map((m) => m[1])).toEqual([
      'Now', 'Pull requests', 'Merged today', 'Activity', 'Messages', 'Spending', 'Sessions',
    ])
    expect(html).toContain('Idle · 1 min')
  })
})

describe('spending', () => {
  const day = (input: number, output: number, cost: number | null) => ({ input, output, cost })
  const quiet = Array.from({ length: 5 }, () => day(0, 0, 0))
  const spending: Spendings = {
    agents: {
      Grace: { week: [...quiet, day(1e6, 0, 1), day(3e6, 1e5, 9.8)], context: 250_000 },
      Alan: { week: [...quiet, day(0, 0, 0), day(1e6, 0, 2.2)], context: null },
    },
    pricesFrom: '2030-01-01',
    unpriced: [],
  }
  const project = node('Example', { type: 'project', children: [node('Grace'), node('Alan')] })
  const html = (n: TreeNode, change: Partial<Spendings> = {}) =>
    renderToStaticMarkup(
      <SpendingSection node={n} spending={{ ...spending, ...change }} now={later(0)} />,
    )

  it('adds up a project from its agents, for the day and the week', () => {
    expect(today(project, spending)).toEqual(day(4e6, 1e5, 12))
    expect(html(project)).toContain('est. $12.00 · 4.1M tokens')
    expect(html(project)).toContain('The last seven days: est. $13.00 · 5.1M tokens')
    expect(html(node('Grace'))).toContain('Context now: 250k tokens')
  })

  it('has no section when nothing was used in the week', () => {
    const nothing = { ...spending, agents: { Alan: { week: Array.from({ length: 7 }, () => day(0, 0, 0)), context: null } } }
    expect(html(node('Alan'), nothing)).toBe('')
    expect(html(project, nothing)).toBe('')
    // Nothing today, and something earlier in the week, is a section.
    const earlier = { agents: { Alan: { week: [...quiet, day(1, 1, 1), day(0, 0, 0)], context: null } } }
    expect(html(node('Alan'), earlier)).toContain('Spending')
  })

  it('has no line on a closed agent that used nothing today, or on a session the roster does not know', () => {
    const none = { ...spending, agents: { Alan: { week: [...quiet, day(1, 1, 1), day(0, 0, 0)], context: null } } }
    const alan = (status: 'closed' | 'idle') => node('Alan', { status })
    expect(spentOn(alan('closed'), none)).toBeNull()
    expect(spentOn(alan('idle'), none)).toEqual(day(0, 0, 0))
    expect(spentOn(alan('closed'), spending)).toEqual(day(1e6, 0, 2.2))
    expect(spentOn(node('Alan', { type: 'session' }), spending)).toBeNull()
  })

  it('says every figure in money is an estimate, and from when its prices are', () => {
    for (const text of [html(project), html(node('Grace'))]) {
      expect(text.match(/\$/g)!.length).toBe(text.match(/est\. \$/g)!.length)
      expect(text).toContain('An estimate: tokens counted')
      expect(text).toContain('list prices of 2030-01-01')
    }
  })

  it('shows tokens and no money without prices, or with one missing', () => {
    expect(figure(day(5, 1, null))).toBe('6 tokens')
    expect(total([day(1, 1, 2), day(1, 1, null)]).cost).toBeNull()
    expect(html(project, { unpriced: ['model-b'] })).toContain('No price for model-b')
    expect(html(project, { pricesFrom: null })).toContain('has no prices')
  })

  it('gives a day with a model that has no price no sum in money, for everyone too, and names the model', () => {
    const agents = { ...spending.agents, Alan: { week: [...quiet, day(0, 0, 0), day(1e6, 0, null)], context: null } }
    const change = { agents, unpriced: ['model-b'] }
    expect(figure(everyone({ ...spending, ...change }))).toBe('4.1M tokens')
    const text = html(project, change)
    expect(text).toContain('<p class="fr-mono">4.1M tokens</p>')
    expect(text).toContain('The last seven days: 5.1M tokens.')
    expect(text).toContain('No price for model-b, so no sum in money includes it.')
    // Grace's own day has all its prices.
    expect(text.match(/est\. \$[\d.]+/g)).toEqual(['est. $9.80'])
    // His quiet days did cost nothing. Today has no money anywhere.
    expect(html(node('Alan'), change).match(/\$[\d.]+/g)!.every((m) => m === '$0.00')).toBe(true)
    expect(html(node('Alan'), change)).toContain('<div class="fr-big">1.0M</div>')
  })
})

it('says a demo is invented data', () => {
  expect(renderToStaticMarkup(<DemoStrip />)).toContain('Invented data')
})

describe('time on a row', () => {
  // Everything happened an hour and twelve minutes before now.
  const now = later(72 * 60)
  const rows = (html: string) =>
    [...html.matchAll(/<(ol|ul) class="[^"]*\bfr-rows\b[^"]*"[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => m[2]!.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '))
  const merged = { repository: 'example-org/example-app', number: 5, title: 'Merged one', url: 'm5', agent: 'Grace', mergedAt: at }
  const issue = {
    repository: 'example-org/example-app', number: 3, title: 'Issue 3', url: 'i3', openedAt: at, labels: [], milestone: null,
    assignees: [], forOwner: null, agent: 'Grace', blockedBy: [], holdsUp: [],
  } as OpenIssue
  const pending = { ...pull, number: 8, url: 'u8', checks: { state: 'pending' as const, at, dated: 'check' as const } }
  const failed = { ...pull, number: 9, url: 'u9', checks: { state: 'failed' as const, at, dated: 'check' as const } }
  const call = (id: string, end: string | null) => ({ id, name: 'Bash', at, end, words: null })
  const detail: AgentDetail = {
    sessions: [{ id: 's', status: 'busy', since: at, startedAt: at, folder: '/work/example', branch: null, model: null, effort: null }],
    reply: null,
    turns: [{ startedAt: at, endedAt: null, count: 2, mostly: ['Bash'], calls: [call('a', null), call('b', at)] }],
    known: [{ with: 'Ada', at, firstLine: 'A line.', reasons: ['nothing back'], silentSince: at, more: 0 }],
  }
  const activity = {
    calls: [{ name: 'Bash', at, end: null }, { name: 'Read', at, end: at }],
    lastHour: 2, strip: [], exchanges: [{ with: 'Ada', out: true, at, firstLine: 'A line.', failed: false, count: 1 }], others: 0, lastWrote: null,
  } as Activity
  const grace = node('Grace', {
    holds: {
      sessions: [], pulls: [pull, pending, failed], merged: [merged], issues: [],
      unreleased: [{ repository: 'example-org/example-app', release: { name: 'v1.0.0', at }, merged: [merged], cut: false }],
    },
  })
  const panel = renderToStaticMarkup(
    <Panel {...holding({ pulls: [pull, pending, failed], issues: [{ id: 'issue:example-org/example-app#3', owner: null, issue }], merged: [merged] })}
      detail={detail} activity={activity} spending={null} node={grace} needs={[]} now={now} inside={null} open={() => {}} back={() => {}} />,
  )
  const bar = renderToStaticMarkup(<TopBar hub={null} merged={[merged]} connected={false} now={now} />)
  // The call a stop is on says "no answer for" in place of "running".
  const asked = renderToStaticMarkup(
    <Panel {...holding({})} detail={detail} activity={{ ...activity, stopped: { on: 'question', tool: 'Bash', since: at, call: at } }} spending={null} node={grace} needs={[]} now={now} inside={null} open={() => {}} back={() => {}} />,
  )
  const reader = renderToStaticMarkup(
    <ReaderFacts reader={{ name: 'Alan', since: at, of: ['Grace'], drafts: [{ name: 'example-org/example-app#7', title: 'Scale a recipe', url: 'u7', since: at }] }} now={now} />,
  )
  // Before the hub has sent the agent's turns, the panel lists the calls it has.
  const early = renderToStaticMarkup(
    <Panel {...holding({})} activity={activity} spending={null} node={grace} needs={[]} now={now} inside={null} open={() => {}} back={() => {}} />,
  )
  const unreleased = renderToStaticMarkup(
    <UnreleasedSection unreleased={grace.holds.unreleased!} rows={{ now, whose: true, open: () => {}, opened: new Set(['unreleased example-org/example-app']), toggle: () => {} }} />,
  )

  it('has no hours and minutes together on any row, in every kind of row', () => {
    const all = [panel, bar, early, unreleased, reader, asked].flatMap(rows)
    expect(all.length).toBe(12 + rows(asked).length)
    expect(all.filter((r) => /\d+ h \d+ min/.test(r))).toEqual([])
    for (const words of [
      'opened 1 h ago', 'Checks passed 1 h ago', 'Checks pending for 1 h', 'merged 1 h ago', 'Nothing back for 1 h', 'running 1 h', 'running for 1 h', 'Grace · #5 · merged 1 h ago', 'example-app#5 · Grace · 1 h ago', 'To Ada 1 h ago', 'Working · 1 h', 'no Read line at its last commit for 1 h', 'Bash no answer for 1 h',
    ]) expect(all.join(' | ')).toContain(words)
  })

  it('has no hours and minutes together on a node, the panel\'s head or "Now"', () => {
    const busy = node('Grace', { status: 'busy', since: at, holds: { sessions: [], pulls: [], merged: [], issues: [] } })
    const ran = { ...activity, calls: [{ name: 'Edit', at, end: at }] } as Activity
    const shown = [
      renderToStaticMarkup(<NodeText node={busy} needs={0} activity={activity} now={now} />),
      renderToStaticMarkup(<NodeText node={busy} needs={0} activity={ran} now={now} />),
      renderToStaticMarkup(<NodeText node={node('Grace', { status: 'closed', since: at })} needs={0} now={now} />),
      renderToStaticMarkup(
        <Panel {...holding({})} detail={null} activity={activity} spending={null} node={busy} needs={[]} now={now} inside={null} open={() => {}} back={() => {}} />,
      ),
    ].map((html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '))
    expect(shown.filter((text) => /\d+ h \d+ min/.test(text))).toEqual([])
    for (const words of ['Working · 1 h', 'Running Bash for 1 h', 'Last tool: Edit , 1 h ago', 'Closed · 1 h'])
      expect(shown.join(' | ')).toContain(words)
  })

  it('keeps the full time in a pull request\'s and an issue\'s facts', () => {
    const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
    expect(plain(renderToStaticMarkup(<PullFacts pull={pending} now={now} />))).toContain('1 h 12 min')
    expect(plain(renderToStaticMarkup(<IssueFacts issue={{ id: 'issue:example-org/example-app#3', owner: null, issue }} now={now} />))).toContain('1 h 12 min')
  })
})

import { describe, expect, it } from 'vitest'
import { parseConfig } from '../config.ts'
import type { TreeNode } from '../events.ts'
import { Hub } from '../hub.ts'
import { canMerge, withStanding } from '../needs.ts'
import { agentOf, LOOKED, needsFirst, needsLine, parsePulls, readLineOf } from './pulls.ts'
import { buildQuery, startOfDay } from './query.ts'

// Every description, comment and repository here is invented.
const day = (n: number) => `2030-01-0${n}T10:00:00Z`
const comment = (body: string, n = 1, authorAssociation = 'OWNER') => ({
  body,
  createdAt: day(n),
  authorAssociation,
})
const raw = (change: object = {}) => ({
  number: 7,
  title: 'Scale a recipe',
  url: 'https://github.com/example-org/example-app/pull/7',
  isDraft: true,
  createdAt: day(1),
  body: 'Agent: Grace\n\nCloses #3',
  authorAssociation: 'OWNER',
  mergeable: 'MERGEABLE',
  baseRefName: 'main',
  headRefName: 'scale-a-recipe',
  isCrossRepository: false,
  additions: 96,
  deletions: 12,
  changedFiles: 4,
  timelineItems: { nodes: [] },
  comments: { nodes: [] },
  commits: { nodes: [{ commit: { statusCheckRollup: null } }] },
  ...change,
})
const APP = 'example-org/example-app'
const answer = (
  open: object[],
  merged: object[] = [],
  totalCount = open.length,
  issues: object[] = [],
) =>
  JSON.stringify({
    data: {
      r0: {
        nameWithOwner: APP,
        defaultBranchRef: { name: 'main' },
        open: { totalCount, nodes: open },
        merged: { nodes: merged },
        issues: { totalCount: issues.length, nodes: issues },
      },
    },
  })
const parse = (json: string, now?: Date) => parsePulls(json, [APP], now)
const one = (change: object) => parse(answer([raw(change)])).open[0]!

describe('whose a text is', () => {
  it.each([
    ['Agent: Grace', 'Grace'],
    ['\r\nAgent: Grace Hopper  \r\nCloses #3', 'Grace Hopper'],
    ['Written by **Grace**.', null],
    ['Closes #3\nAgent: Grace', null],
    ['**Agent: Grace**', null],
    ['Agent:', null],
    ['', null],
  ])('%o: %s', (text, agent) => expect(agentOf(comment(text))).toBe(agent))
})

describe("a reader's word", () => {
  it.each([
    ['Agent: Ada\nRead: can leave draft.', 'can leave draft'],
    ['Agent: Ada\r\n\r\nRead: changes asked.\r\n\r\nTwo points.', 'changes asked'],
    ['Read: can leave draft.', undefined],
    ['Agent: Ada\nI think it can leave draft.', undefined],
    ['Agent: Ada\nRead: can leave draft', 'can leave draft'],
    ['Agent: Ada\nRead: can leave draft, I think.', undefined],
    ['Agent: Ada\nOne thing first.\nRead: can leave draft.', undefined],
    ["*Ada's read.* It can leave draft.", undefined],
    ['Agent: Ada\nRead: can leave draft at 398e8e4.', 'can leave draft'],
    ['Agent: Ada\nRead: changes asked at 398e8e4a1b2.', 'changes asked'],
    ['Agent: Ada\nRead: can leave draft at 398e8e4', 'can leave draft'],
    ['Agent: Ada\nRead: can leave draft at 398e8.', undefined],
    ['Agent: Ada\nRead: can leave draft at the last commit.', undefined],
  ])('%o: %s', (body, verdict) => expect(readLineOf(comment(body))?.verdict).toBe(verdict))

  it('is the latest one, and never the author reading their own work', () => {
    const read = (...nodes: object[]) => one({ comments: { nodes } }).read
    expect(
      read(comment('Agent: Ada\nRead: can leave draft.', 3), comment('Agent: Ada\nRead: changes asked.', 2)),
    ).toEqual({ by: 'Ada', verdict: 'can leave draft', at: day(3), commit: null })
    expect(read(comment('Agent: Ada\nRead: can leave draft at 398e8e4.'))?.commit).toBe('398e8e4')
    expect(read(comment('Agent: Grace\nRead: can leave draft.'))).toBeNull()
  })
})

describe('a text by an account the repository has not let in', () => {
  const outsiders = ['CONTRIBUTOR', 'FIRST_TIMER', 'FIRST_TIME_CONTRIBUTOR', 'MANNEQUIN', 'NONE', undefined]
  const insiders = ['OWNER', 'MEMBER', 'COLLABORATOR']
  const read = (authorAssociation?: string) => ({
    ...comment('Agent: Ada\nRead: can leave draft.'),
    authorAssociation,
  })
  const asks = (authorAssociation?: string) => {
    const body = 'Agent: Ada\n\n## Decide first\n\nRecommendation: yes.'
    const issue = { ...raw({ body, authorAssociation }), blocking: { nodes: [] } }
    return parse(answer([], [], 0, [issue])).issues
  }

  it.each(outsiders)("%s: a pull request's description names no agent, and it stays listed", (by) => {
    expect(one({ authorAssociation: by })).toMatchObject({ number: 7, agent: null })
    const merged = { ...raw({ authorAssociation: by }), mergedAt: day(2) }
    expect(parse(answer([], [merged]), new Date(day(2))).merged).toMatchObject([{ number: 7, agent: null }])
  })

  it.each(outsiders)('%s: a comment is no read, and takes none back', (by) => {
    const shown = one({ isDraft: false, comments: { nodes: [read(by)] } })
    expect(shown.read).toBeNull()
    expect(canMerge(shown)).toBe(false)
    const against = { ...comment('Agent: Ada\nRead: changes asked.', 5), authorAssociation: by }
    expect(canMerge(one({ isDraft: false, comments: { nodes: [read('OWNER'), against] } }))).toBe(true)
  })

  it.each(outsiders)("%s: an issue's description asks nothing of the owner, and it stays listed", (by) => {
    expect(asks(by)).toMatchObject([{ number: 7, agent: null, decides: false, recommendations: [] }])
  })

  it.each(insiders)('%s: all three count', (by) => {
    expect(one({ authorAssociation: by }).agent).toBe('Grace')
    expect(one({ comments: { nodes: [read(by)] } }).read?.by).toBe('Ada')
    expect(asks(by)).toMatchObject([{ agent: 'Ada', decides: true, recommendations: ['Recommendation: yes.'] }])
  })

  it('is told apart by what is asked of GitHub, for each of the four lists', () => {
    expect(buildQuery([{ name: APP, project: null }]).match(/\bbody authorAssociation\b/g)).toHaveLength(4)
  })
})

describe('a read older than the last commit', () => {
  const pushed = (committed: number, read: number) =>
    one({
      isDraft: false,
      comments: { nodes: [comment('Agent: Ada\nRead: can leave draft.', read)] },
      commits: { nodes: [{ commit: { committedDate: day(committed), statusCheckRollup: null } }] },
    })

  it('does not mark a pull request pushed to after its read, until it is read again', () => {
    expect(pushed(2, 3)).toMatchObject({ changedSinceRead: false })
    expect(canMerge(pushed(2, 3))).toBe(true)
    expect(pushed(4, 3)).toMatchObject({ changedSinceRead: true })
    expect(canMerge(pushed(4, 3))).toBe(false)
  })
})

describe('whether it changed since it was read', () => {
  const changed = (line: string, commit: { oid?: string; committedDate: string }) =>
    one({
      comments: { nodes: [comment(`Agent: Ada\n${line}`, 3)] },
      commits: { nodes: [{ commit: { ...commit, statusCheckRollup: null } }] },
    }).changedSinceRead
  const head = (start: string) => start.padEnd(40, '0')

  it('compares the named commit with the head, whatever the dates say', () => {
    const line = 'Read: can leave draft at 398e8e4.'
    expect(changed(line, { oid: head('398e8e4'), committedDate: day(9) })).toBe(false)
    expect(changed(line, { oid: head('c1d22f0'), committedDate: day(1) })).toBe(true)
  })

  it('compares the dates when the line names no commit', () => {
    const line = 'Read: can leave draft.'
    expect(changed(line, { oid: head('c1d22f0'), committedDate: day(2) })).toBe(false)
    expect(changed(line, { oid: head('c1d22f0'), committedDate: day(4) })).toBe(true)
  })

  it('is false without a read', () => expect(one({}).changedSinceRead).toBe(false))
})

describe('with several readers', () => {
  const read = (...nodes: object[]) => one({ isDraft: false, comments: { nodes } })
  const says = (by: string, word: string, n: number) => comment(`Agent: ${by}\nRead: ${word}.`, n)

  it('is held back while the latest line of any of them asks for changes, and says who', () => {
    const held = read(says('Ada', 'changes asked', 2), says('Alan', 'can leave draft', 3))
    expect(held.read).toMatchObject({ by: 'Ada', verdict: 'changes asked' })
    expect(canMerge(held)).toBe(false)
  })

  it('is let go when that reader has said otherwise since', () => {
    const free = read(
      says('Ada', 'changes asked', 2),
      says('Alan', 'can leave draft', 3),
      says('Ada', 'can leave draft', 4),
    )
    expect(free.read).toMatchObject({ by: 'Ada', verdict: 'can leave draft', at: day(4) })
    expect(canMerge(free)).toBe(true)
  })
})

describe('an open pull request', () => {
  it('has the date of its last check, whatever kind of check it is', () => {
    const checks = (state: string) =>
      one({
        commits: {
          nodes: [
            {
              commit: {
                statusCheckRollup: {
                  state,
                  contexts: { nodes: [{ completedAt: day(2) }, { createdAt: day(3) }, {}] },
                },
              },
            },
          ],
        },
      }).checks
    expect(checks('SUCCESS')).toEqual({ state: 'passed', at: day(3), dated: 'check' })
    expect(checks('FAILURE').state).toBe('failed')
    expect(checks('ERROR').state).toBe('failed')
    expect(one({}).checks).toEqual({ state: 'none', at: null, dated: 'check' })
  })

  it('says a check is pending and since when, however old it is', () => {
    const checks = (state: string, contexts: object[]) =>
      one({
        commits: {
          nodes: [
            {
              commit: {
                committedDate: day(1),
                statusCheckRollup: { state, contexts: { nodes: contexts } },
              },
            },
          ],
        },
      }).checks
    expect(checks('PENDING', [{ startedAt: day(4) }, { createdAt: day(3) }])).toEqual({
      state: 'pending',
      at: day(3),
      dated: 'check',
    })
    const finished = [
      { startedAt: day(1), completedAt: day(2) },
      { createdAt: day(1), state: 'SUCCESS' },
    ]
    const waiting = [{ startedAt: day(5), completedAt: null }, { createdAt: day(6), state: 'PENDING' }]
    expect(checks('PENDING', [...finished, ...waiting]).at).toBe(day(5))
    expect(checks('PENDING', [...finished, { createdAt: day(6), state: 'EXPECTED' }]).at).toBe(day(6))
    expect(checks('EXPECTED', [{ startedAt: null }])).toEqual({
      state: 'pending',
      at: day(1),
      dated: 'commit',
    })
  })

  it('says it conflicts only when GitHub says so', () => {
    expect(one({ mergeable: 'CONFLICTING' }).conflicts).toBe(true)
    expect(one({ mergeable: 'MERGEABLE' }).conflicts).toBe(false)
    expect(one({ mergeable: 'UNKNOWN' }).conflicts).toBeNull()
  })
})

describe('an issue for the owner', () => {
  const ref = (number: number, state = 'OPEN') => ({ number, state, repository: { nameWithOwner: APP } })
  const issue = (body: string, blocking: object[] = []) =>
    parse(answer([], [], 0, [{ ...raw({ number: 20 }), body, blocking: { nodes: blocking } }])).issues[0]!

  it('is a decision when it has a "Decide first" section, with its own recommendation lines', () => {
    const body = '## Decide first\n\n- How long?\n\nRecommendation: 30 days.\r\n\nA Recommendation: not one'
    expect(issue(body)).toMatchObject({ decides: true, recommendations: ['Recommendation: 30 days.'] })
    const indented = '## Decide first\n\n- **How long?**\n  Recommendation: 30 days.\n'
    expect(issue(indented).recommendations).toEqual(['Recommendation: 30 days.'])
    expect(issue('Type the key.')).toMatchObject({ decides: false, recommendations: [] })
  })

  it('is of the agent its first line names, and of nobody without one', () => {
    expect(issue('Agent: Grace\n\n## Decide first').agent).toBe('Grace')
    expect(issue('## Decide first\n\nAgent: Grace').agent).toBeNull()
  })

  it('holds up the open issues GitHub records as blocked by it, and no closed one', () => {
    expect(issue('', [ref(1), ref(2), ref(4, 'CLOSED')]).holdsUp).toEqual([`${APP}#1`, `${APP}#2`])
  })
})

describe('what a description says must merge first', () => {
  it.each([
    ['Needs #10 first.', [`${APP}#10`]],
    ['needs other-org/api#3 first, and needs #4 first', ['other-org/api#3', `${APP}#4`]],
    ['Needs #38 and #40 first.', [`${APP}#38`, `${APP}#40`]],
    ['Needs #62, other-org/api#63 and #64 first', [`${APP}#62`, 'other-org/api#63', `${APP}#64`]],
    ['needs #1, #2, and\n#3 first', [`${APP}#1`, `${APP}#2`, `${APP}#3`]],
    ['needs PR#41 first', [`${APP}#41`]],
    ['Needs PR #41 and pull request #42 first.', [`${APP}#41`, `${APP}#42`]],
    ['needs pr#41 first', [`${APP}#41`]],
    ['Needs #10.', []],
    ['Part of #10', []],
    ['It needs a review first.', []],
    // A "#" in another sentence is no part of it.
    ['It needs care. See #4 for what goes first.', []],
  ])('%o: %j', (text, names) => expect(needsFirst(text, APP)).toEqual({ names, unreadable: false }))

  it.each([
    'Needs #10 and a review first',
    // Only `owner/name#N` names a repository in a sentence.
    'Needs example-api#3 first',
    'needs the API change in #12 first',
  ])('%o: says something that can\'t be read, and reads none of it', (text) =>
    expect(needsFirst(text, APP)).toEqual({ names: [], unreadable: true }),
  )
  it('takes a short time on the longest description, whatever it holds', () => {
    // GitHub keeps up to 65,536 characters of a description.
    for (const body of ['needs # '.repeat(8192), `needs ${'#'.repeat(65_530)}`, `needs #1${' '.repeat(65_520)}x first`, 'a'.repeat(65_536)]) {
      const started = performance.now()
      needsFirst(body, APP)
      needsLine(comment(`Agent: Grace\nNeeds first: ${body}`), APP)
      expect(performance.now() - started, body.slice(0, 12)).toBeLessThan(100)
    }
  })
  it('reads only the first part of a description', () => {
    expect(needsFirst(`${'a'.repeat(LOOKED)} needs #4 first.`, APP)).toEqual({ names: [], unreadable: false })
    expect(needsFirst(`${'a'.repeat(LOOKED - 30)} needs #4 first.`, APP)).toEqual({ names: [`${APP}#4`], unreadable: false })
  })
  it('keeps what can be read beside what can\'t', () => {
    expect(needsFirst('Needs #4 first. It also needs the docs in #9 first.', APP)).toEqual({ names: [`${APP}#4`], unreadable: true })
  })
})

describe('a row whose description says what it needs in words', () => {
  /** Out of draft, read, with no check and no conflict: the owner's to merge, but for what it needs. */
  const ready = (number: number, body: string) =>
    raw({
      number,
      isDraft: false,
      body: `Agent: Grace\n\n${body}`,
      comments: { nodes: [comment('Agent: Ada\nRead: can leave draft.', 2)] },
      commits: { nodes: [{ commit: { oid: 'a'.repeat(40), committedDate: day(1), statusCheckRollup: null } }] },
    })
  const stands = (body: string) =>
    withStanding(parse(answer([ready(41, 'Invented.'), ready(42, body)])).open).find((p) => p.number === 42)!.stands

  it('waits behind #41 when it says "needs PR#41 first"', () => {
    expect(stands('This needs PR#41 first.')).toEqual({ can: 'after', after: [{ name: `${APP}#41`, from: 'words' }] })
  })
  it.each([['words', 'This needs the change in #12 first.'], ['line', 'Needs first: the API.']] as const)(
    'is never "Can be merged" when what it needs can\'t be read: %s',
    (from, body) => expect(stands(body)).toEqual({ can: 'not known', from }),
  )
})

describe('the fixed line `Needs first:`', () => {
  it.each([
    ['Agent: Grace\nNeeds first: #44, #46.', [`${APP}#44`, `${APP}#46`]],
    ['Agent: Grace\r\n\r\nNeeds first: other-org/api#70.', ['other-org/api#70']],
    ['Agent: Grace\n\nCloses #3\n\nNeeds first: #44 and #46', [`${APP}#44`, `${APP}#46`]],
    ['Agent: Grace\nNeeds first: example-api#70, #71.', ['example-org/example-api#70', `${APP}#71`]],
    ['Agent: Grace\nNeeds first: PR #44.', [`${APP}#44`]],
    ['Agent: Grace\nIt says "Needs first: #44."', []],
  ])('%o: %j', (body, names) => expect(needsLine(comment(body), APP)).toEqual({ names, unreadable: false }))

  it.each(['Agent: Grace\nNeeds first: nothing.', 'Agent: Grace\nNeeds first: #44 and the docs.'])('%o can\'t be read', (body) =>
    expect(needsLine(comment(body), APP)).toEqual({ names: [], unreadable: true }),
  )

  it('counts only from an account the repository let in', () => {
    expect(needsLine(comment('Agent: Grace\nNeeds first: #44.', 1, 'CONTRIBUTOR'), APP)).toEqual({ names: [], unreadable: false })
  })
})

describe('what a pull request needs first', () => {
  const stacked = (change: object, under: object = {}) =>
    parse(answer([raw({ number: 8, headRefName: 'below', ...under }), raw({ createdAt: day(2), ...change })])).open[1]!.needsFirst

  it('is the one whose branch is its base, and what its description names, each once', () => {
    const body = 'Agent: Grace\nNeeds first: #8, #9.\n\nNeeds #9 and #10 first.'
    expect(stacked({ baseRefName: 'below', body })).toEqual([
      { name: `${APP}#8`, from: 'base' },
      { name: `${APP}#9`, from: 'line' },
      { name: `${APP}#10`, from: 'words' },
    ])
  })

  it('is not the one a fork proposes from a branch of the same name', () => {
    expect(stacked({ baseRefName: 'below' }, { isCrossRepository: true })).toEqual([])
  })

  it('is not the one that proposes the main branch to another', () => {
    expect(stacked({}, { headRefName: 'main', baseRefName: 'release' })).toEqual([])
  })
})

describe('the size of a pull request, and since when it is out of draft', () => {
  it('are as GitHub has them', () => {
    const left = { timelineItems: { nodes: [{ createdAt: day(3) }] } }
    expect(one({ isDraft: false, ...left })).toMatchObject({ size: { added: 96, removed: 12, files: 4 }, outOfDraftAt: day(3) })
  })

  it('is since it was opened when it never was a draft, and not at all while it is one', () => {
    expect(one({ isDraft: false }).outOfDraftAt).toBe(day(1))
    // It went back to draft after it had left it.
    expect(one({ isDraft: true, timelineItems: { nodes: [{ createdAt: day(3) }] } }).outOfDraftAt).toBeNull()
  })
})

describe('since when no reader\'s line is about the last commit', () => {
  const since = (nodes: object[], commit: object = { oid: 'abc1234'.padEnd(40, '0'), committedDate: day(4) }) =>
    one({ comments: { nodes }, commits: { nodes: [{ commit: { statusCheckRollup: null, ...commit } }] } }).unreadSince
  const line = (by: string, rest: string, n: number) => comment(`Agent: ${by}\nRead: ${rest}.`, n)

  it('is since it was opened with no line, and none by its own author counts', () => {
    expect(since([])).toBe(day(1))
    expect(since([line('Grace', 'can leave draft at abc1234', 5)])).toBe(day(1))
  })

  it('is not at all when one is, whatever it says and whoever else has an older one', () => {
    expect(since([line('Ada', 'changes asked at abc1234', 5)])).toBeNull()
    expect(since([line('Ada', 'changes asked at ffff999', 2), line('Alan', 'can leave draft at abc1234', 5)])).toBeNull()
    expect(since([line('Ada', 'can leave draft', 5)])).toBeNull()
  })

  it('is since the commit that came after, or since the line when the commit has an older date', () => {
    expect(since([line('Ada', 'changes asked at ffff999', 2)])).toBe(day(4))
    expect(since([line('Ada', 'can leave draft', 3)])).toBe(day(4))
    expect(since([line('Ada', 'changes asked at ffff999', 6)])).toBe(day(6))
  })
})

describe('what is asked', () => {
  it('is one request that names every repository itself', () => {
    const query = buildQuery([{ name: 'a/b', project: null }, { name: 'c/d', project: null }])
    expect(query).toContain('r0: repository(owner: "a", name: "b")')
    expect(query).toContain('r1: repository(owner: "c", name: "d")')
    expect(query).not.toContain('search(')
  })

  it('keeps the merged ones of today, newest first, by the clock where the hub runs', () => {
    const now = new Date(2030, 0, 2, 15, 30)
    const at = (h: number) => new Date(2030, 0, 2, h).toISOString()
    const merged = [-1, 9, 12].map((h, i) => ({ ...raw({ number: i }), mergedAt: at(h) }))
    expect(startOfDay(now)).toEqual(new Date(2030, 0, 2))
    expect(parse(answer([], merged), now).merged.map((p) => p.number)).toEqual([2, 1])
  })

  it('shows the others and names the repository when GitHub does not show one', () => {
    const both = ['example-org/hidden', APP]
    const partial = JSON.parse(answer([raw()]))
    const read = parsePulls(JSON.stringify({ data: { r0: null, r1: partial.data.r0 } }), both)
    expect(read.open).toHaveLength(1)
    expect(read.problem).toBe("GitHub didn't show example-org/hidden.")
    expect(parse(answer([raw()], [], 70)).problem).toBe(
      `Only the oldest 1 open pull requests show for ${APP}.`,
    )
  })
})

describe('the hub', () => {
  const config = parseConfig(
    JSON.stringify({
      port: 4747,
      workspaceFolders: ['/work/example'],
      repositories: ['example-org/example-app'],
      roster: [
        { name: 'Ada', role: 'Planner', project: 'All', plans: true },
        { name: 'Grace', role: 'Coder', project: 'Example' },
      ],
    }),
  )

  const heldBy = (hub: Hub) => {
    const every = (n: TreeNode): TreeNode[] => [n, ...n.children.flatMap(every)]
    return Object.fromEntries(every(hub.tree()).map((n) => [n.id, n.holds.pulls.map((p) => p.number)]))
  }

  it('gives each pull request to the agent it names, and the rest to a group beside the projects', async () => {
    const hub = new Hub(config)
    const open = [
      raw(),
      raw({ number: 8, body: 'Agent: Someone else' }),
      raw({ number: 9, body: 'No line' }),
      raw({ number: 10, body: 'Agent: Ada' }),
    ]
    await hub.refreshPulls(async () => parse(answer(open)))
    expect(heldBy(hub)).toEqual({
      'agent:Ada': [10],
      'project:Example': [],
      'agent:Grace': [7],
      noproject: [8, 9],
    })
  })

  it("gives one without an agent of the roster to its repository's project", async () => {
    const repositories = [{ name: 'Example-Org/Example-App', project: 'Example' }]
    const open = [raw(), raw({ number: 8, body: 'Agent: Someone else' }), raw({ number: 9, body: '' })]
    const hub = new Hub({ ...config, repositories })
    await hub.refreshPulls(async () => parse(answer(open)))
    expect(heldBy(hub)).toEqual({ 'agent:Ada': [], 'project:Example': [8, 9], 'agent:Grace': [7] })

    const elsewhere = new Hub({ ...config, repositories: [{ name: APP, project: 'New' }] })
    await elsewhere.refreshPulls(async () => parse(answer([raw({ body: '' })])))
    expect(elsewhere.tree().children.map((c) => c.id)).toEqual(['project:Example', 'project:New'])
  })

  it('asks for a closed reader until a session of theirs opens, without another look at GitHub', async () => {
    const roster = [...config.roster, { name: 'Kei', role: 'Coder', project: null, plans: false }]
    const hub = new Hub({ ...config, roster: roster.map((a) => (a.name === 'Grace' ? { ...a, readers: ['Kei'] } : a)) })
    const session = { id: '1', pid: 1, name: 'Kei', folder: '/work/example', status: 'idle', statusSince: null, startedAt: null, desktopId: null }
    const sent: string[] = []
    hub.subscribe((event, data) => void (event === 'needs' && sent.push(JSON.stringify(data))))
    const toRead = () => JSON.stringify(hub.tree()).includes('toRead')

    await hub.refreshPulls(async () => parse(answer([raw()])))
    expect(hub.needs()).toEqual([])
    await hub.refreshSessions(async () => ({ sessions: [], elsewhere: [] }))
    expect(hub.needs()).toMatchObject([{ kind: 'open', item: 'reader:Kei', reader: { of: ['Grace'], drafts: [{ name: `${APP}#7` }] } }])
    expect(toRead()).toBe(true)
    // Open in a folder the hub doesn't watch is not closed: there is nothing for the owner to open.
    await hub.refreshSessions(async () => ({ sessions: [], elsewhere: ['Kei'] }))
    expect(hub.needs()).toEqual([])
    await hub.refreshSessions(async () => ({ sessions: [session], elsewhere: [] }))
    expect(hub.needs()).toEqual([])
    expect(toRead()).toBe(false)
    expect(sent).toHaveLength(2)
  })

  it('keeps the last reading when GitHub is unreachable, and says so', async () => {
    const hub = new Hub(config)
    const merged = { ...raw(), mergedAt: day(2) }
    await hub.refreshPulls(async () => parse(answer([raw()], [merged]), new Date(day(2))))
    const source = () => hub.state().sources.find((s) => s.id === 'github')!
    const lastReadAt = source().lastReadAt

    await hub.refreshPulls(async () => Promise.reject(new Error("GitHub didn't answer in 30 seconds.")))
    expect(source()).toMatchObject({ problem: "GitHub didn't answer in 30 seconds.", lastReadAt })
    expect(JSON.stringify(hub.tree())).toContain('Scale a recipe')
    expect(hub.merged()).toHaveLength(1)

    await hub.refreshPulls(async () => parse('<html>'))
    expect(source().problem).toContain("wasn't the expected list")
    await hub.refreshPulls(async () => parse(answer([raw()], [], 70)))
    expect(source().problem).toContain('Only the oldest 1')
  })
})

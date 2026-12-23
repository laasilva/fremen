import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Need, NeedsFirst, OpenPull, OwnerIssue, Stands, Stopped, TreeNode } from '../../server/events.ts'
import { ForYou, NeedsKey } from './ForYou.tsx'
import { PullFacts } from './PullFacts.tsx'
import { waits } from './ReaderFacts.tsx'
import { canBeMerged, whyMerged } from './standing.ts'

// Every agent, repository and pull request here is invented.
const APP = 'example-org/orchard-app'
const SITE = 'example-org/lantern-site'
const at = (day: number) => `2030-01-${String(day).padStart(2, '0')}T10:00:00.000Z`
const now = Date.parse(at(10))
const pull = (number: number, change: Partial<OpenPull> = {}): OpenPull => ({
  repository: APP,
  number,
  title: `Pull ${number}`,
  url: `u${number}`,
  agent: 'Tomas',
  draft: false,
  openedAt: at(1),
  read: { by: 'Ines', verdict: 'can leave draft', at: at(8), commit: '3f2a91c' },
  changedSinceRead: false,
  checks: { state: 'passed', at: at(8), dated: 'check' }, tested: null,
  conflicts: false,
  size: { added: 96, removed: 12, files: 4 },
  outOfDraftAt: at(7),
  needsFirst: [], unreadable: null,
  unreadSince: null,
  stands: { can: 'now' },
  release: null,
  ...change,
})
const first = (number: number, from: NeedsFirst['from'] = 'base', repository = APP): NeedsFirst => ({ name: `${repository}#${number}`, from })
const merge = (p: OpenPull, depth: 0 | 1 | 2 = 0): Need => ({ kind: 'merge', item: `pull:${p.repository}#${p.number}`, pull: p, depth })
const ask = (kind: 'decide' | 'do', number: number, change: Partial<OwnerIssue> = {}): Need => ({
  kind,
  item: `issue:${APP}#${number}`,
  issue: { repository: APP, number, title: `Issue ${number}`, url: `i${number}`, openedAt: at(4), agent: null, decides: kind === 'decide', recommendations: [], holdsUp: [], ...change },
})
const needs: Need[] = [
  merge(pull(41, { release: { word: 'update', cuts: 'minor' } })),
  merge(pull(42, { stands: { can: 'after', after: [first(41)] }, release: { word: 'docs', cuts: null } }), 1),
  merge(pull(46, { stands: { can: 'after', after: [first(42, 'line')] }, agent: null, size: { added: 1, removed: 0, files: 1 } }), 2),
  merge(pull(21, { repository: SITE, stands: { can: 'not yet', waits: [{ ...first(20, 'base', SITE), why: 'a draft' }] } })),
  ask('decide', 60, { holdsUp: ['a/b#1', 'a/b#2', 'a/b#3'], recommendations: ['Recommendation: 30 days.'] }),
  ask('decide', 63),
  ask('do', 62, { holdsUp: ['a/b#1'] }),
]
const draft = (number: number) => ({ name: `${SITE}#${number}`, title: `Draft ${number}`, url: `d${number}`, since: at(7) })
const reader: Need = { kind: 'open', item: 'reader:Kei', reader: { name: 'Kei', since: at(8), of: ['Bram'], drafts: [draft(20), draft(22)] } }
const tree: TreeNode = {
  id: 'agent:Mara', type: 'agent', name: 'Mara', role: 'Planner', status: 'idle', since: null, summary: null, children: [],
  holds: { sessions: [], pulls: [pull(50, { stands: { can: 'not hers', why: 'a draft' } })], merged: [], issues: [] },
}
const show = (item: string | null = null, all = needs, readAt: string | null = at(10)) =>
  renderToStaticMarkup(
    <ForYou needs={all} tree={tree} issues={[]} readAt={readAt} now={now + 40_000} item={item} open={() => {}} back={() => {}} />,
  )
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replaceAll('&quot;', '"').replaceAll('&#x27;', "'").replace(/\s+/g, ' ').trim()

describe('an agent stopped on the owner', () => {
  const stopped: Need = {
    kind: 'stopped',
    item: `stopped:Odile@${at(10)}`,
    agent: 'Odile',
    project: 'Orchard',
    stopped: { on: 'question', tool: 'AskUserQuestion', since: new Date(now - 12 * 60_000).toISOString(), call: null },
  }
  it('is first, in a kind of its own, with where, what and how long, and nothing to open on GitHub', () => {
    const html = show(null, [stopped, ...needs])
    const text = plain(html)
    expect(text).toMatch(/For you Close 8 things .* Stopped on you 1 Odile asked a question Orchard · a question · 12 min Answer in Odile's session To merge/)
    expect(html.split('aria-label="Stopped on you"')[1]!.split('</ol>')[0]).not.toContain('<a ')
  })
  it('opens to what the record says, and never what was asked', () => {
    const text = plain(show(stopped.item, [stopped, ...needs]))
    expect(text).toContain('Odile asked a question')
    expect(text).toContain('Stopped on you for 12 min')
    expect(text).toContain('With AskUserQuestion at')
    expect(text).toContain("What it asked stays in its session. Fremen doesn't show it.")
    expect(text).toContain('1 of 8')
  })
  it('says an agent of no project works across every project, as the canvas does', () => {
    const across = { ...stopped, project: null }
    expect(plain(show(null, [across]))).toContain('Odile asked a question Across every project · a question · 12 min')
    expect(plain(show(across.item, [across]))).toContain('Odile · Across every project')
  })
  it('has a plan to approve', () => {
    const plan = { ...stopped, stopped: { ...(stopped as Extract<Need, { kind: 'stopped' }>).stopped, on: 'plan' as const, tool: 'ExitPlanMode' } }
    expect(plain(show(null, [plan]))).toContain('Odile has a plan to approve Orchard · a plan to approve · 12 min')
  })
  const on = (change: Partial<Stopped>): Need => ({ ...stopped, stopped: { ...(stopped as Extract<Need, { kind: 'stopped' }>).stopped, ...change } }) as Need
  it('wants to run a tool, and says so in the row and in its facts', () => {
    const wants = on({ on: 'permission', tool: 'Bash' })
    expect(plain(show(null, [wants]))).toContain("Odile wants to run Bash Orchard · a permission · 12 min Answer in Odile's session")
    const facts = plain(show(wants.item, [wants]))
    expect(facts).toContain('Stopped on you for 12 min Claude Code says that its session waits for a permission.')
    expect(facts).toContain("To run Bash Fremen shows a tool's name and never what it was given.")
    expect(facts).not.toContain('With Bash')
  })
  it.each([
    [{ on: 'permission', tool: null }, 'Odile needs a permission Orchard · a permission · 12 min'],
    [{ on: 'question', tool: null }, 'Odile asked a question Orchard · a question · 12 min'],
    [{ on: 'screen', tool: null }, 'Odile has something open on its screen Orchard · something open on its screen · 12 min'],
    [{ on: 'unknown', tool: null }, 'Odile is stopped on you Orchard · 12 min'],
    [{ on: 'unknown', tool: null, since: null }, "Odile is stopped on you Orchard Answer in Odile's session"],
  ] as [Partial<Stopped>, string][])('says no more than it knows: %o', (change, words) => {
    const need = on(change)
    expect(plain(show(null, [need]))).toContain(words)
    expect(plain(show(need.item, [need]))).not.toMatch(/null|undefined|Invalid|With /)
  })
})

describe('a row whose needs can\'t be read', () => {
  it('says so, waits, and says where that comes from', () => {
    for (const from of ['line', 'words'] as const) {
      const p = pull(43, { stands: { can: 'not known', from }, unreadable: from })
      expect(canBeMerged(p)).toBe("Can't tell what it needs first")
      expect(whyMerged(p)).toMatch(from === 'line' ? /has a line "Needs first:" that the hub can't read/ : /says it needs something first that the hub can't read/)
      const html = show(null, [merge(p)])
      expect(plain(html)).toContain("Can't tell what it needs first")
      expect(plain(html)).toContain('0 can go now')
      expect(html).toContain('fr-row-state wait')
    }
  })
})

describe('"For you"', () => {
  it('has three kinds with their counts, and how many can be merged now', () => {
    const text = plain(show())
    expect(text).toContain('For you Close 7 things · GitHub read 40 s ago')
    expect(text).toContain('To merge 4 · 1 can go now')
    expect(text).toContain('To decide 2')
    expect(text).toContain('Only you can do 1')
    expect(plain(show(null, needs.slice(4, 6)))).not.toMatch(/To merge|Only you/)
  })

  it('numbers the whole run, by repository, with a stack set in from the bottom up', () => {
    const html = show()
    expect([...html.matchAll(/<li class="fr-row you( after-\d)?"><span class="fr-ord">(\d)</g)].map((m) => [m[2], m[1]])).toEqual([
      ['1', undefined],
      ['2', ' after-1'],
      ['3', ' after-2'],
      ['4', undefined],
    ])
    expect(plain(html)).toMatch(/orchard-app 3 1 Pull 41 .* lantern-site 1 4 Pull 21 /)
  })

  it('says of each its size, its wait, where it stands, and the release where a title chooses one', () => {
    const text = plain(show())
    expect(text).toContain('Tomas · #41 · +96 −12 in 4 files · out of draft 3 days Can be merged · cuts a minor release')
    expect(text).toContain('After #41 · cuts no release')
    expect(text).toContain('No author named · #46 · +1 −0 in 1 file · out of draft 3 days After #42 ')
    expect(text).toContain('Not yet: waits for #20, a draft ')
  })

  it('has only what can be done now in full ink, and no amber block on a row', () => {
    const html = show()
    expect([...html.matchAll(/fr-row-state( wait)?">([^<]+)/g)].map((m) => `${m[2]}${m[1] ?? ''}`)).toEqual([
      'Can be merged · cuts a minor release',
      'After #41 · cuts no release wait',
      'After #42 wait',
      'Not yet: waits for #20, a draft wait',
      'Holds up 3 issues',
      'Holds up nothing wait',
      'Holds up 1 issue',
    ])
    expect(html).not.toContain('fr-you')
  })

  it('says how long a decision has waited, and keeps its recommendation', () => {
    expect(plain(show())).toContain('Issue 60 orchard-app#60 · waiting 6 days Holds up 3 issues Recommendation: 30 days.')
  })

  it('has one row for a closed reader, among what only she can do, with no arrow to GitHub', () => {
    const html = show(null, [...needs, reader])
    expect(plain(html)).toContain(
      "Only you can do 2 Issue 62 orchard-app#62 · waiting 6 days Holds up 1 issue Open Kei's session Reads Bram's work · closed 2 days 2 drafts wait for a read: lantern-site#20, #22",
    )
    expect(html.slice(html.indexOf('Open Kei'))).not.toContain('href')
  })

  it('drops the minutes of a wait past an hour, and the facts keep them', () => {
    const left = new Date(now + 40_000 - (24 * 60 + 6) * 60_000).toISOString()
    const all = [merge(pull(41, { outOfDraftAt: left }))]
    expect(plain(show(null, all))).toContain('out of draft 24 h Can be merged')
    expect(plain(show(all[0]!.item, all))).toContain('Out of draft 24 h 6 min ago')
  })

  it('says so when nothing waits, and never before GitHub was read', () => {
    expect(plain(show(null, []))).toBe('For you Close Nothing needs you now. GitHub read 40 s ago')
    expect(plain(show(null, [], null))).toBe('For you Close GitHub is not read yet')
  })
})

describe('the facts of one of them', () => {
  it('have the way back, the place in the list, and a key each way', () => {
    const html = show(needs[1]!.item)
    expect(plain(html)).toMatch(/^‹ For you 2 of 7 ‹ › Pull 42 orchard-app#42 · a pull request · Tomas Can merge After #41/)
    expect(html).toMatch(/aria-label="Previous".*aria-label="Next"/)
    expect(plain(show(needs[4]!.item))).toMatch(/^‹ For you 5 of 7 ‹ › Issue 60 .*Waits for you: a decision/)
  })

  it('say of a closed reader what is recorded, and link to each draft', () => {
    const html = show('reader:Kei', [...needs, reader])
    expect(plain(html)).toMatch(/^‹ For you 8 of 8 ‹ › Open Kei's session Kei · a reader State Closed for 2 days /)
    expect(plain(html)).toContain("Reads Bram's work")
    expect(plain(html)).toContain('Wait for a read 2 Draft 20 lantern-site#20 · a draft · no Read line at its last commit for 3 days')
    expect([...html.matchAll(/href="(d\d+)"/g)].map((m) => m[1])).toEqual(['d20', 'd22'])
  })

  it('names each repository once, and one draft in the singular', () => {
    const other = { ...draft(9), name: `${APP}#9` }
    const of = (drafts: ReturnType<typeof draft>[]) => waits({ name: 'Kei', since: null, of: ['Bram'], drafts })
    expect(of([draft(20), other, draft(22)])).toBe('3 drafts wait for a read: lantern-site#20, #22, orchard-app#9')
    expect(of([other])).toBe('1 draft waits for a read: orchard-app#9')
  })

  it('stay when it is no longer the owner\'s, and say so', () => {
    expect(plain(show(`pull:${APP}#50`))).toMatch(/^‹ For you No longer for you Pull 50/)
  })

  it.each([
    [{ can: 'now' }, 'Can be merged Out of draft, read, checks passed, no conflict, and nothing it needs is open.'],
    [{ can: 'after', after: [first(41)] }, "After #41 Its base is #41's branch, and #41 is open."],
    [
      { can: 'after', after: [first(41, 'line'), first(7, 'words', 'example-org/orchard-api')] },
      'After #41 and orchard-api#7 Its description has the line "Needs first:" with #41, and #41 is open. Its description says it needs orchard-api#7 first, and orchard-api#7 is open.',
    ],
    [{ can: 'not yet', waits: [{ ...first(40), why: 'in trouble' }] }, "Not yet: waits for #40, in trouble Its base is #40's branch, and #40 is open."],
    [{ can: 'not hers', why: 'a draft' }, 'Not yet: a draft It is yours when it is out of draft and read'],
  ] as [Stands, string][])('say whether it can be merged, and from what: %#', (stands, words) => {
    expect(plain(renderToStaticMarkup(<PullFacts pull={pull(1, { stands })} now={now} />))).toContain(`Can merge ${words}`)
  })

  it('say what its checks ran on, and how that is known', () => {
    const tested = { base: 'main', startedAt: at(2), movedAt: at(1), old: true, by: 'times' as const }
    const facts = (change: object) =>
      plain(renderToStaticMarkup(<PullFacts pull={pull(1, { tested: { ...tested, ...change } })} now={now} />))
    expect(facts({})).toMatch(/At its last commit\. They started .+ ago, and main last moved .+ ago\. Read/)
    expect(facts({ old: false })).toMatch(/main last moved .+ ago\. Fremen knows these two times only, not what the checks tested\./)
    expect(facts({ by: 'nothing', old: false })).toContain('At its last commit. No check here tests it together with main.')
    expect(facts({ by: 'log' })).toContain("The run's log says they tested an older main.")
    expect(facts({ by: 'log', old: false })).toContain("The run's log says they tested main as it is now.")
  })

  it('name what it needs where the hub cannot see whether that is open', () => {
    const html = renderToStaticMarkup(<PullFacts pull={pull(1, { needsFirst: [first(3, 'line', 'example-org/api')] })} now={now} />)
    expect(plain(html)).toContain('nothing it needs is open where the hub looks: api#3.')
  })

  it('say the size, when it left draft, its checks, who read it and the release', () => {
    const facts = (change: Partial<OpenPull>) => plain(renderToStaticMarkup(<PullFacts pull={pull(1, change)} now={now} />))
    const text = facts({ release: { word: 'fix', cuts: 'patch' } })
    expect(text).toContain('Size +96 −12 in 4 files Out of draft 3 days ago Checks Passed 2 days ago At its last commit.')
    expect(text).toContain('Read By Ines at 3f2a91c Its last commit. Written 2 days ago.')
    expect(text).toContain('Release A patch release Its title starts with "fix". Opened 9 days ago')
    expect(text).not.toContain('Conflicts')
    expect(facts({ release: { word: 'docs', cuts: null } })).toContain('Release None Its title starts with "docs", which cuts none.')
    expect(facts({})).not.toContain('Release')
    expect(facts({ changedSinceRead: true })).toContain('Changed since.')
    expect(facts({ draft: true, outOfDraftAt: null, read: null })).toMatch(/Out of draft No, it is a draft .*Read No Read line/)
    expect(facts({ conflicts: true })).toContain('Conflicts Yes')
    expect(facts({ conflicts: null })).toContain('Conflicts Not known yet')
  })
})

it('"Needs you" is the owner\'s amber only when something waits, and says whether its list is open', () => {
  const key = (count: number, open = false) => renderToStaticMarkup(<NeedsKey count={count} open={open} press={() => {}} />)
  expect(key(1)).toMatch(/class="fr-needs" aria-expanded="false".*◆.*Needs you 1/)
  expect(key(0, true)).toMatch(/class="fr-key" aria-expanded="true"> Needs you 0</)
})

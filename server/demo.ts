import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseConfig } from './config.ts'
import type { Sources } from './sources.ts'
import { emptyDigest } from './transcripts/digest.ts'

/**
 * A hub on invented data. Nothing is read from this machine and GitHub isn't asked: every agent,
 * repository, pull request, message and token count below is made up. They go through the hub's own
 * readers, in the shapes `claude`, `gh` and a transcript have, so the page shows what it would.
 */

export const DEMO_PORT = 4748
const GITHUB_EVERY_MS = 15_000
const APP = 'example-org/orchard-app'
const SITE = 'example-org/lantern-site'
const FOLDER = '/demo/work'
const HEAD = '3f2a91c'.padEnd(40, '0')
const MAIN = 'd4c3b2a1'.repeat(5)
const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

const config = (port: number) =>
  parseConfig(
    JSON.stringify({
      port,
      workspaceFolders: [FOLDER],
      repositories: [
        { name: APP, project: 'Orchard', releases: { fix: 'patch', update: 'minor', feature: 'major' } },
        { name: SITE, project: 'Lantern', byHand: 'releases' },
      ],
      prices: {
        date: '2026-12-02',
        models: { 'claude-opus-5-5': { input: 4, write5m: 5, write1h: 8, read: 0.2, output: 20 } },
      },
      roster: [
        { name: 'Mara', role: 'Planner', plans: true },
        { name: 'Odile', role: 'Designer' },
        { name: 'Noor', role: 'Designer' },
        { name: 'Tomas', role: 'Coder', project: 'Orchard', readers: ['Ines', 'Kei'] },
        { name: 'Ines', role: 'Coder', project: 'Orchard' },
        { name: 'Bram', role: 'Coder', project: 'Lantern', readers: ['Kei'] },
        { name: 'Kei', role: 'Coder', project: 'Lantern' },
      ],
    }),
  )

type Read = 'can leave draft' | 'changes asked'
type Pull = {
  agent?: string
  title: string
  draft?: boolean
  reads?: [by: string, verdict: Read, commit: string][]
  checks?: 'SUCCESS' | 'FAILURE' | 'PENDING'
  mergeable?: 'MERGEABLE' | 'CONFLICTING' | 'UNKNOWN'
  days?: number
  /** Added, removed, and in how many files. */
  size?: [number, number, number]
  /** Days since it left draft. */
  left?: number
  /** Its base is this one's branch. */
  on?: number
  /** Its own line says it. */
  needs?: number
  /** Its checks ran before main moved. */
  old?: boolean
}

/** What GitHub would answer, in the shape `gh` prints it. */
function github(start: number): string {
  const ago = (ms: number) => new Date(start - ms).toISOString()
  const read = (by: string): Pull['reads'] => [[by, 'can leave draft', '3f2a91c']]
  // Before the checks of all but one began, though some merged later: the owner's list needs some to merge.
  const MOVED = { oid: MAIN, committedDate: ago(6 * 60 * MINUTE) }
  const open = (repository: string, first: number, pulls: Pull[]) =>
    pulls.map((p, i) => ({
      number: first + i,
      title: p.title,
      url: `https://github.com/${repository}/pull/${first + i}`,
      isDraft: p.draft ?? false,
      createdAt: ago((p.days ?? 2) * DAY),
      body: `${p.agent ? `Agent: ${p.agent}` : 'No line that names an agent'}\n${p.needs ? `Needs first: #${p.needs}.\n` : ''}\nInvented.`,
      authorAssociation: 'OWNER',
      mergeable: p.mergeable ?? 'MERGEABLE',
      baseRefName: p.on ? `branch-${p.on}` : 'main',
      baseRef: { target: p.on ? { oid: HEAD, committedDate: ago(DAY) } : MOVED },
      headRefName: `branch-${first + i}`,
      isCrossRepository: false,
      additions: p.size?.[0] ?? 24,
      deletions: p.size?.[1] ?? 3,
      changedFiles: p.size?.[2] ?? 2,
      timelineItems: { nodes: p.left ? [{ createdAt: ago(p.left * DAY) }] : [] },
      comments: {
        nodes: (p.reads ?? []).map(([by, verdict, commit], n) => ({
          body: `Agent: ${by}\nRead: ${verdict} at ${commit}.`,
          authorAssociation: 'OWNER',
          createdAt: ago((90 - n * 10) * MINUTE),
        })),
      },
      commits: {
        nodes: [
          {
            commit: {
              oid: HEAD,
              committedDate: ago(DAY),
              statusCheckRollup: {
                state: p.checks ?? 'SUCCESS',
                contexts: {
                  nodes: [
                    p.checks === 'PENDING'
                      ? { ...run(p, first + i), startedAt: ago(20 * MINUTE), completedAt: null }
                      : { ...run(p, first + i), startedAt: ago(5 * 60 * MINUTE), completedAt: ago(4 * 60 * MINUTE) },
                  ],
                },
              },
            },
          },
        ],
      },
    }))
  const run = (p: Pull, number: number) => ({
    databaseId: number,
    conclusion: 'SUCCESS',
    checkSuite: { workflowRun: { event: 'pull_request', createdAt: ago((p.old ? 7 : 5) * 60 * MINUTE) } },
  })
  /** The main branch, with its own checks. */
  const main = (state: 'SUCCESS' | 'FAILURE', minutes: number) => ({
    name: 'main',
    target: { ...MOVED, statusCheckRollup: { state, contexts: { nodes: [{ startedAt: ago((minutes + 6) * MINUTE), completedAt: ago(minutes * MINUTE) }] } } },
  })
  /** `days` ago, or else a minute ago but never yesterday. */
  const merged = (repository: string, pulls: [number, string, string, days?: number][]) =>
    pulls.map(([number, agent, title, days]) => {
      const at = days ? ago(days * DAY) : new Date(Math.max(start - MINUTE, new Date(start).setHours(0, 0, 0, 0))).toISOString()
      return {
        number,
        title,
        url: `https://github.com/${repository}/pull/${number}`,
        mergedAt: at,
        updatedAt: at,
        baseRefName: 'main',
        mergeCommit: { oid: `${number}`.padEnd(40, '0') },
        body: `Agent: ${agent}`,
        authorAssociation: 'OWNER',
      }
    })
  const issue = (repository: string, number: number, title: string, body: string, blocks: number[]) => ({
    number,
    title,
    url: `https://github.com/${repository}/issues/${number}`,
    createdAt: ago(6 * DAY),
    body,
    authorAssociation: 'OWNER',
    blocking: {
      nodes: blocks.map((n) => ({ number: n, state: 'OPEN', repository: { nameWithOwner: repository } })),
    },
  })
  const whole = (
    nameWithOwner: string,
    nodes: ReturnType<typeof open>,
    done: ReturnType<typeof merged>,
    issues: ReturnType<typeof issue>[],
    more: object = {},
  ) => ({
    ...more,
    nameWithOwner,
    defaultBranchRef: nameWithOwner === APP ? main('FAILURE', 40) : main('SUCCESS', 350),
    open: { totalCount: nodes.length, nodes },
    merged: { totalCount: done.length, nodes: done },
    issues: { totalCount: issues.length, nodes: issues },
  })

  const drafts = Array.from({ length: 9 }, (_, i): Pull => ({
    agent: 'Tomas',
    draft: true,
    title: `Recipe editor, part ${i + 1} of 9`,
  }))
  return JSON.stringify({
    data: {
      r0: whole(
        APP,
        open(APP, 41, [
          {
            agent: 'Tomas',
            title: 'update: recipes scale to a number of servings',
            reads: read('Ines'),
            days: 7,
            left: 3,
            size: [212, 38, 9],
          },
          { agent: 'Tomas', title: 'update: print a recipe', reads: read('Ines'), days: 4, left: 2, on: 41, size: [96, 12, 4] },
          { agent: 'Tomas', title: 'Convert units on a recipe', checks: 'FAILURE' },
          { agent: 'Tomas', title: 'Share a recipe by link', mergeable: 'CONFLICTING' },
          ...drafts,
          {
            title: 'A list that sorts by date',
            reads: [['Ines', 'can leave draft', 'c1d22f0']],
          },
          {
            agent: 'Tomas',
            title: 'fix: a print view keeps its photo',
            reads: read('Ines'),
            days: 1,
            left: 0.2,
            needs: 42,
            size: [31, 4, 2],
          },
          { agent: 'Tomas', title: 'docs: how a recipe is scaled', reads: read('Ines'), days: 1, size: [18, 0, 1] },
        ]),
        merged(APP, [
          [38, 'Ines', 'Units convert between metric and cups'],
          [39, 'Ines', 'A search box on the list'],
          [40, 'Tomas', 'Pictures load as you scroll'],
        ]),
        [
          issue(
            APP,
            60,
            'How long is a shared recipe link valid?',
            '## Decide first\n\n- For how long?\n  Recommendation: 30 days.',
            [61, 67],
          ),
          issue(APP, 62, 'Type the key for the mail provider', 'One step, on the provider’s page.', [67]),
          issue(APP, 63, 'Which colours for the labels?', 'Agent: Odile\n\n## Decide first\n\nAny order.', []),
        ],
      ),
      r1: whole(
        SITE,
        open(SITE, 12, [
          {
            agent: 'Bram',
            title: 'A reading list that works offline',
            reads: [
              ['Kei', 'changes asked', '3f2a91c'],
              ['Odile', 'can leave draft', '3f2a91c'],
            ],
          },
          { agent: 'Bram', title: 'Sort the reading list', checks: 'PENDING', reads: read('Kei') },
          { agent: 'Bram', title: 'Highlights stay after an update', mergeable: 'UNKNOWN', reads: read('Kei') },
          { agent: 'Kei', title: 'Save an article from the share menu', reads: read('Bram'), days: 6, size: [40, 6, 2] },
          { agent: 'Bram', title: 'An archive page', reads: read('Kei'), left: 1, on: 17, size: [388, 120, 14] },
          { agent: 'Bram', title: 'Old articles are kept apart', draft: true, days: 3 },
          { agent: 'Bram', title: 'Articles can be shared with a note', draft: true, days: 1 },
          { agent: 'Bram', title: 'The archive has a search box', reads: read('Kei'), old: true },
        ]),
        // Released by hand: four merged since v2.3.0, and the one it was made from.
        merged(SITE, [
          [11, 'Kei', 'Fonts load before the text shows', 0.05],
          [10, 'Bram', 'A reading list keeps its order', 1],
          [9, 'Kei', 'Links open in the same tab', 2.5],
          [8, 'Bram', 'Articles show their reading time', 3.5],
          [7, 'Bram', 'Release v2.3.0', 4.1],
        ]),
        [],
        { latestRelease: { tagName: 'v2.3.0', publishedAt: ago(4 * DAY), tagCommit: { oid: '7'.padEnd(40, '0'), committedDate: ago(4.1 * DAY) } } },
      ),
    },
  })
}

type Issue = {
  number: number
  title: string
  for?: string
  by?: string
  assigned?: boolean
  after?: [number: number, title: string][]
  milestone?: 1 | 2
}

/** What GitHub would answer of every open issue. The ones for the owner are in the other answer too. */
function openIssues(start: number): string {
  const ago = (ms: number) => new Date(start - ms).toISOString()
  const milestones = {
    1: { title: 'First release', number: 1, dueOn: null },
    2: { title: 'After the release', number: 2, dueOn: null },
  }
  const whole = (repository: string, issues: Issue[]) => ({
    nameWithOwner: repository,
    issues: {
      totalCount: issues.length,
      nodes: issues.map((i) => ({
        number: i.number,
        title: i.title,
        url: `https://github.com/${repository}/issues/${i.number}`,
        createdAt: ago(6 * DAY),
        body: `${i.by ? `Agent: ${i.by}\n\n` : ''}${i.for ?? 'Invented.'}`,
        authorAssociation: 'OWNER',
        milestone: i.milestone ? milestones[i.milestone] : null,
        labels: { nodes: i.for ? [{ name: 'needs: owner' }] : [] },
        assignees: { nodes: i.assigned || i.by ? [{ login: 'example-account' }] : [] },
        blockedBy: {
          nodes: (i.after ?? []).map(([number, title]) => ({
            number,
            title,
            state: 'OPEN',
            repository: { nameWithOwner: repository },
          })),
        },
      })),
    },
  })
  const later = [
    'Scale by weight', 'A shopping list', 'Recipes by season', 'Import from a photo', 'A cook mode',
    'Timers in a step', 'Notes on a recipe', 'Two units side by side', 'A weekly plan', 'Leftovers',
  ]
  const link = 'How long is a shared recipe link valid?'
  const key = 'Type the key for the mail provider'
  return JSON.stringify({
    data: {
      r0: whole(APP, [
        { number: 60, title: link, for: '## Decide first\n\n- For how long?\n  Recommendation: 30 days.' },
        { number: 61, title: 'Recipes can be shared', by: 'Tomas', after: [[60, link]], milestone: 1 },
        { number: 62, title: key, for: 'One step, on the provider’s page.' },
        { number: 63, title: 'Which colours for the labels?', by: 'Odile', for: '## Decide first\n\nAny order.' },
        { number: 64, title: 'Recipes print on one page', by: 'Tomas', milestone: 1 },
        { number: 65, title: 'Search finds an ingredient', by: 'Ines', milestone: 1 },
        { number: 66, title: 'Photos keep their shape', assigned: true, milestone: 1 },
        { number: 67, title: 'A link can be taken back', after: [[60, link], [61, 'Recipes can be shared'], [62, key]], milestone: 1 },
        ...later.map((title, n): Issue => ({ number: 70 + n, title, milestone: n < 4 ? 1 : 2 })),
      ]),
      r1: whole(SITE, [
        { number: 20, title: 'Reading works without a network', by: 'Bram', milestone: 1 },
        { number: 21, title: 'Highlights can be exported' },
      ]),
    },
  })
}

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

/** A transcript for each agent that is open, with its tools, messages and tokens. */
function transcripts(start: number): Record<string, string> {
  const at = (minutes: number) => new Date(start - minutes * MINUTE).toISOString()
  const line = (value: object) => `${JSON.stringify({ parentUuid: null, ...value })}\n`
  const call = (id: string, name: string, minutes: number, input: object = {}) =>
    line({
      type: 'assistant',
      timestamp: at(minutes),
      message: { content: [{ type: 'tool_use', id, name, input }] },
    })
  /** Something to answer, in a folder and on a branch. The page never shows what it was. */
  const asked = (minutes: number, folder: string, gitBranch: string) =>
    line({
      type: 'user',
      timestamp: at(minutes),
      cwd: `${FOLDER}/${folder}`,
      gitBranch,
      message: { content: 'Invented.' },
    })
  const answered = (minutes: number, text: string, effort = 'high') =>
    line({
      type: 'assistant',
      timestamp: at(minutes),
      requestedModel: 'claude-opus-5-5',
      effort,
      message: { stop_reason: 'end_turn', content: [{ type: 'text', text }] },
    })
  /** Calls one after another between two times, each over before the next. */
  const works = (id: string, count: number, from: number, to: number) =>
    Array.from({ length: count }, (_, i) => {
      const when = from - ((from - to) * i) / (count - 1)
      const name = ['Bash', 'Edit', 'Bash', 'Read', 'Bash', 'Edit'][i % 6]!
      const description = i % 12 === 0 ? 'Run the tests for share links' : 'Format the changed files'
      return (
        call(`${id}${i}`, name, when, name === 'Bash' ? { command: 'invented', description } : {}) +
        end(`${id}${i}`, when - 0.2)
      )
    }).join('')
  const end = (id: string, minutes: number, content: unknown = 'Invented.') =>
    line({
      type: 'user',
      timestamp: at(minutes),
      message: { content: [{ type: 'tool_result', tool_use_id: id, content }] },
    })
  const says = (id: number, to: string, minutes: number, message: string, success = true) =>
    call(`m${id}`, 'SendMessage', minutes, { to, message }) +
    end(`m${id}`, minutes, [{ type: 'text', text: JSON.stringify({ success, msg_id: uuid(id) }) }])
  // A week of thirty answers a day, each small enough to fit a model's context.
  /** Today's are `lag` before now: a record that moved after a question would have answered it. */
  const used = (who: string, scale: number, lag = 0) =>
    Array.from({ length: 7 * 30 }, (_, i) => ({ d: 6 - Math.floor(i / 30), i }))
      .map(({ d, i }) =>
        line({
          type: 'assistant',
          timestamp: new Date(start - d * DAY - (d === 0 ? lag : 0)).toISOString(),
          message: {
            id: `msg_${who}_${i}`,
            model: 'claude-opus-5-5',
            content: [],
            usage: {
              input_tokens: 30,
              cache_creation_input_tokens: 2_000 * scale,
              cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 2_000 * scale },
              cache_read_input_tokens: 33_000 * scale + 13_000 * ((d * 3) % 5),
              output_tokens: 300 * scale,
            },
          },
        }),
      )
      .join('')
  const work: Record<string, string> = {
    'demo-mara':
      asked(51, 'orchard-app', 'main') +
      says(1, 'Tomas', 50, 'Next for you: scaling a recipe.\nIt comes before the printing.') +
      answered(4, 'The order of work is up to date.'),
    'demo-tomas':
      says(11, 'Bram', 5 * 60 + 20, 'Ask the owner which address a link has.') +
      says(9, 'Bram', 5 * 60 + 10, 'Can the reading list use the same link?') +
      asked(121, 'orchard-app', '61-share-links') +
      works('t', 52, 120, 70) +
      says(7, 'Odile', 60, 'The label colours wait on a decision, orchard-app#63. The rest is drawn.') +
      says(2, 'Mara', 45, 'Scaling is up for a read.') +
      says(3, 'Ines', 30, 'Two are ready for you.\nThe first is the one that matters.') +
      answered(29, 'The expiry is stored with the link. Next: the page that says a link has run out.\n\nInvented.') +
      asked(22, 'orchard-app', '61-share-links') +
      works('u', 30, 21, 4) +
      call('t2', 'Bash', 2, { command: 'invented', description: 'Run the tests for share links' }),
    'demo-tomas-2': asked(95, 'orchard-app', 'main') + answered(90, 'Nothing is left open here.', 'medium'),
    'demo-ines':
      asked(25, 'orchard-app/server', '65-search') +
      says(4, 'Tomas', 20, "The print view waits for the owner's yes. Both can leave draft.") +
      says(5, 'Kei', 18, 'Is the share menu yours?', false) +
      call('i1', 'Edit', 15) +
      end('i1', 14) +
      // A question for the owner with no answer yet. Its words and choices never leave the server.
      call('i2', 'AskUserQuestion', 12, {
        questions: [{ question: 'Invented question: which search box?', options: [{ label: 'Invented choice: the top one' }] }],
      }),
    // One message from another day, which Tomas answers today, and one with nothing back.
    'demo-odile':
      says(6, 'Tomas', 26 * 60, 'The recipe page is drawn.\nThe print view is the last picture.') +
      asked(20, 'orchard-design', 'main') +
      says(10, 'Kei', 14, 'Can you look at the colours on a phone?', false) +
      says(8, 'Mara', 12, 'Ask the owner which print view comes first. Both drawings are up.') +
      call('o1', 'Read', 8) +
      end('o1', 8) +
      answered(8, "Both drawings are up. I wait for Mara's word on the print view."),
    'demo-bram':
      asked(6, 'lantern-site', '20-offline') +
      call('b1', 'mcp__example-browser__read_console_messages', 4) +
      end('b1', 4) +
      // It waits for a yes to this. Only the tool's name and the agent's own line about it leave the server.
      call('b2', 'Bash', 3, { command: 'invented-command --never-shown', description: 'Build the site to try it without a network' }),
  }
  // Their time is now, and a transcript is in order, so they come last.
  const scales = { mara: 1, tomas: 4, ines: 2, odile: 1, bram: 2 }
  for (const [who, scale] of Object.entries(scales)) work[`demo-${who}`] += used(who, scale, who === 'ines' ? 13 * MINUTE : who === 'bram' ? 5 * MINUTE : 0)
  return work
}

type Open = [pid: number, id: string, name: string, status: string, minutes: number, folder?: string, waitingFor?: string]
const OPEN: Open[] = [
  [1, 'demo-mara', 'Mara', 'idle', 4],
  [2, 'demo-odile', 'Odile', 'idle', 8],
  [3, 'demo-tomas', 'Tomas', 'busy', 22],
  [4, 'demo-tomas-2', 'Tomas', 'idle', 90],
  [5, 'demo-ines', 'Ines', 'waiting', 12, undefined, 'input needed'],
  [6, 'demo-bram', 'Bram', 'waiting', 3, FOLDER, 'permission prompt'],
  [7, 'demo-other', 'Words somebody typed first', 'idle', 30, `${FOLDER}/apps/tools`],
]

export async function demo(port: number, now = Date.now()): Promise<Sources> {
  const home = await mkdtemp(join(tmpdir(), 'fremen-demo-'))
  const project = join(home, 'projects', 'demo')
  await mkdir(project, { recursive: true })
  for (const [id, text] of Object.entries(transcripts(now)))
    await writeFile(join(project, `${id}.jsonl`), text)

  // What a hub that ran before would have kept of the two that are closed.
  const closed = (owner: string, days: number) => ({
    path: null,
    owner,
    digest: { ...emptyDigest(), last: new Date(now - days * DAY).toISOString() },
    helpers: {},
  })
  const record = join(home, 'transcripts.json')
  const sessions = { 'demo-kei': closed('Kei', 2), 'demo-noor': closed('Noor', 3) }
  await writeFile(record, JSON.stringify({ version: 3, sessions, counted: {} }))

  const answer = github(now)
  let asked = 0
  return {
    config: config(port),
    demo: true,
    sessions: {
      list: async () =>
        JSON.stringify(
          OPEN.map(([pid, sessionId, name, status, , folder, waitingFor]) => ({
            pid,
            sessionId,
            name,
            status,
            waitingFor,
            cwd: folder ?? FOLDER,
            startedAt: now - DAY / 4,
          })),
        ),
      recorded: async (pid) => {
        const found = OPEN.find((o) => o[0] === pid)
        return found
          ? { sessionId: found[1], statusSince: now - found[4] * MINUTE, desktopId: null, processStart: null }
          : null
      },
      check: async () => 'unknown',
    },
    // Every third time GitHub doesn't answer, so that state can be seen too.
    github: async () => {
      if (++asked % 3 === 0) throw new Error("GitHub didn't answer in 30 seconds.")
      return answer
    },
    // One run's log says what it tested. The others' can't be read, so only their times are compared.
    log: async (_, job) => (job === 41 ? `HEAD is now at 3f2a91c Merge ${HEAD} into ${MAIN}` : ''),
    issues: async () => openIssues(now),
    githubEveryMs: GITHUB_EVERY_MS,
    transcripts: home,
    record,
    end: () => rm(home, { recursive: true, force: true }),
  }
}

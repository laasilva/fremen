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
const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

const config = (port: number) =>
  parseConfig(
    JSON.stringify({
      port,
      workspaceFolders: [FOLDER],
      repositories: [{ name: APP, project: 'Orchard' }, { name: SITE, project: 'Lantern' }],
      prices: {
        date: '2026-12-02',
        models: { 'claude-opus-5-5': { input: 4, write5m: 5, write1h: 8, read: 0.2, output: 20 } },
      },
      roster: [
        { name: 'Mara', role: 'Planner', plans: true },
        { name: 'Odile', role: 'Designer' },
        { name: 'Noor', role: 'Designer' },
        { name: 'Tomas', role: 'Coder', project: 'Orchard' },
        { name: 'Ines', role: 'Coder', project: 'Orchard' },
        { name: 'Bram', role: 'Coder', project: 'Lantern' },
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
  closes?: number
}

/** What GitHub would answer, in the shape `gh` prints it. */
function github(start: number): string {
  const ago = (ms: number) => new Date(start - ms).toISOString()
  const read = (by: string): Pull['reads'] => [[by, 'can leave draft', '3f2a91c']]
  const open = (repository: string, first: number, pulls: Pull[]) =>
    pulls.map((p, i) => ({
      number: first + i,
      title: p.title,
      url: `https://github.com/${repository}/pull/${first + i}`,
      isDraft: p.draft ?? false,
      createdAt: ago((p.days ?? 2) * DAY),
      body: `${p.agent ? `Agent: ${p.agent}` : 'No line that names an agent'}\n\nInvented.`,
      authorAssociation: 'OWNER',
      mergeable: p.mergeable ?? 'MERGEABLE',
      closingIssuesReferences: {
        nodes: p.closes ? [{ number: p.closes, repository: { nameWithOwner: repository } }] : [],
      },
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
                      ? { startedAt: ago(20 * MINUTE), completedAt: null }
                      : { startedAt: ago(5 * 60 * MINUTE), completedAt: ago(4 * 60 * MINUTE) },
                  ],
                },
              },
            },
          },
        ],
      },
    }))
  const merged = (repository: string, pulls: [number, string, string][]) =>
    pulls.map(([number, agent, title]) => ({
      number,
      title,
      url: `https://github.com/${repository}/pull/${number}`,
      // A minute ago, but never yesterday.
      mergedAt: new Date(Math.max(start - MINUTE, new Date(start).setHours(0, 0, 0, 0))).toISOString(),
      body: `Agent: ${agent}`,
      authorAssociation: 'OWNER',
    }))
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
    assigned: number[],
  ) => ({
    nameWithOwner,
    open: { totalCount: nodes.length, nodes },
    merged: { nodes: done },
    issues: { totalCount: issues.length, nodes: issues },
    assigned: { nodes: assigned.map((number) => ({ number })) },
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
          { agent: 'Tomas', title: 'Recipes scale to a number of servings', reads: read('Ines'), days: 4 },
          { agent: 'Tomas', title: 'Print a recipe', reads: read('Ines') },
          { agent: 'Tomas', title: 'Convert units on a recipe', checks: 'FAILURE' },
          { agent: 'Tomas', title: 'Share a recipe by link', mergeable: 'CONFLICTING', closes: 61 },
          ...drafts,
          {
            title: 'A list that sorts by date',
            reads: [['Ines', 'can leave draft', 'c1d22f0']],
          },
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
            [61],
          ),
          issue(APP, 62, 'Type the key for the mail provider', 'One step, on the provider’s page.', []),
          issue(APP, 63, 'Which colours for the labels?', '## Decide first\n\nAny order.', []),
        ],
        [61],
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
          { agent: 'Kei', title: 'Save an article from the share menu', reads: read('Bram'), days: 6 },
        ]),
        [],
        [],
        [],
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
  return JSON.stringify({
    data: {
      r0: whole(APP, [
        { number: 60, title: link, for: '## Decide first\n\n- For how long?\n  Recommendation: 30 days.' },
        { number: 61, title: 'Recipes can be shared', by: 'Tomas', after: [[60, link]], milestone: 1 },
        { number: 62, title: 'Type the key for the mail provider', for: 'One step, on the provider’s page.' },
        { number: 63, title: 'Which colours for the labels?', for: '## Decide first\n\nAny order.' },
        { number: 64, title: 'Recipes print on one page', by: 'Tomas', milestone: 1 },
        { number: 65, title: 'Search finds an ingredient', by: 'Ines', milestone: 1 },
        { number: 66, title: 'Photos keep their shape', assigned: true, milestone: 1 },
        { number: 67, title: 'A link can be taken back', after: [[61, 'Recipes can be shared']], milestone: 1 },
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
  const used = (who: string, scale: number) =>
    Array.from({ length: 7 * 30 }, (_, i) => ({ d: 6 - Math.floor(i / 30), i }))
      .map(({ d, i }) =>
        line({
          type: 'assistant',
          timestamp: new Date(start - d * DAY).toISOString(),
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
  return {
    'demo-mara': used('mara', 1) + says(1, 'Tomas', 50, 'Next for you: scaling a recipe.\nIt comes before the printing.'),
    'demo-tomas':
      used('tomas', 4) +
      call('t1', 'Read', 70) +
      end('t1', 69) +
      says(2, 'Mara', 45, 'Scaling is up for a read.') +
      says(7, 'Odile', 60, 'Thank you. I start with the print view.') +
      says(3, 'Ines', 30, 'Two are ready for you.\nThe first is the one that matters.') +
      call('t2', 'Bash', 2),
    'demo-ines':
      used('ines', 2) +
      says(4, 'Tomas', 20, 'Both can leave draft.') +
      says(5, 'Kei', 18, 'Is the share menu yours?', false) +
      call('i1', 'Edit', 15) +
      end('i1', 14),
    // One message from another day, which Tomas answers today, and one with nothing back.
    'demo-odile':
      used('odile', 1) +
      says(6, 'Tomas', 26 * 60, 'The recipe page is drawn.\nThe print view is the last picture.') +
      says(8, 'Mara', 12, 'Both drawings are up.') +
      call('o1', 'Read', 8) +
      end('o1', 8),
    'demo-bram': used('bram', 2) + call('b1', 'mcp__example-browser__read_console_messages', 4) + end('b1', 4),
  }
}

type Open = [pid: number, id: string, name: string, status: string, minutes: number, folder?: string]
const OPEN: Open[] = [
  [1, 'demo-mara', 'Mara', 'idle', 4],
  [2, 'demo-odile', 'Odile', 'idle', 8],
  [3, 'demo-tomas', 'Tomas', 'busy', 22],
  [4, 'demo-tomas-2', 'Tomas', 'idle', 90],
  [5, 'demo-ines', 'Ines', 'busy', 25],
  [6, 'demo-bram', 'Bram', 'idle', 4],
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
          OPEN.map(([pid, sessionId, name, status, , folder]) => ({
            pid,
            sessionId,
            name,
            status,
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
    issues: async () => openIssues(now),
    githubEveryMs: GITHUB_EVERY_MS,
    transcripts: home,
    record,
    end: () => rm(home, { recursive: true, force: true }),
  }
}

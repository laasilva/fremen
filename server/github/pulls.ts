import type { MergedPull, OpenPull, OwnerIssue, ReadLine } from '../events.ts'
import { startOfDay } from './query.ts'

export type Pulls = {
  open: OpenPull[]
  merged: MergedPull[]
  issues: OwnerIssue[]
  /** What the reading leaves out, in one sentence, or null when it is whole. */
  problem: string | null
}

export const lines = (text: string) =>
  text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== '')

/** A description or a comment, and what its account is to the repository. */
export type Written = { body: string; authorAssociation?: string }

const LET_IN = ['OWNER', 'MEMBER', 'COLLABORATOR']

/**
 * The lines of a text that can hold a fixed line, such as `Agent:`, `Read:` or `Recommendation:`.
 * Anyone can write on a public repository, so a text counts only from an account that the repository
 * let in. Any other has none, and so has one whose account GitHub didn't name.
 */
export const fixedLines = (text: Written): string[] =>
  LET_IN.includes(text.authorAssociation ?? '') ? lines(text.body) : []

/** The name on the first line, `Agent: <name>`, or null. Nothing else says which agent wrote a text. */
export function agentOf(text: Written): string | null {
  return /^Agent: (\S.*)$/.exec(fixedLines(text)[0] ?? '')?.[1] ?? null
}

const READ = /^Read: (can leave draft|changes asked)(?: at ([0-9a-f]{7,40}))?\.?$/

/**
 * The reader's word: `Agent: <name>`, then the `Read:` line, which can name the commit that was read
 * (`Read: can leave draft at 398e8e4.`). Any other comment isn't one.
 */
export function readLineOf(comment: Written & { createdAt: string }): ReadLine | null {
  const by = agentOf(comment)
  const [, verdict, commit = null] = READ.exec(fixedLines(comment)[1] ?? '') ?? []
  return by && verdict
    ? { by, verdict: verdict as ReadLine['verdict'], at: comment.createdAt, commit }
    : null
}

/** Exactly, when the reader named the commit. Otherwise by the last commit's date. */
function changedSince(read: ReadLine | null, last: Commit | undefined): boolean {
  if (!read || !last) return false
  if (read.commit && last.oid) return !last.oid.startsWith(read.commit)
  return Date.parse(last.committedDate ?? '') > Date.parse(read.at)
}

/**
 * The word that counts: the latest line of each reader is kept, and while any of those asks for
 * changes the latest such one decides. Otherwise the latest line does. The author's own comment is
 * never a read of their own work.
 */
function decidingRead(
  author: string | null,
  comments: (Written & { createdAt: string })[],
): ReadLine | null {
  const inOrder = comments
    .flatMap((c) => readLineOf(c) ?? [])
    .filter((r) => r.by !== author)
    .toSorted((a, b) => a.at.localeCompare(b.at))
  const latest = [...new Map(inOrder.map((r) => [r.by, r])).values()].toSorted((a, b) =>
    a.at.localeCompare(b.at),
  )
  return latest.findLast((r) => r.verdict === 'changes asked') ?? latest.at(-1) ?? null
}

type Commit = {
  oid?: string
  committedDate?: string
  statusCheckRollup: {
    state: string
    contexts: {
      nodes: {
        startedAt?: string | null
        completedAt?: string | null
        createdAt?: string | null
        /** Only a status has one. A check run is unfinished while it has no `completedAt`. */
        state?: string
      }[]
    }
  } | null
}

function checksOf(commit: Commit | undefined): OpenPull['checks'] {
  const rollup = commit?.statusCheckRollup
  if (!rollup) return { state: 'none', at: null, dated: 'check' }
  const checks = rollup.contexts.nodes
  if (rollup.state === 'SUCCESS' || rollup.state === 'FAILURE' || rollup.state === 'ERROR') {
    const ended = checks.flatMap((c) => c.completedAt ?? c.createdAt ?? [])
    const state = rollup.state === 'SUCCESS' ? 'passed' : 'failed'
    return { state, at: ended.toSorted().at(-1) ?? null, dated: 'check' }
  }
  const unfinished = checks.filter((c) =>
    c.state ? c.state === 'PENDING' || c.state === 'EXPECTED' : !c.completedAt,
  )
  const first = unfinished.flatMap((c) => c.startedAt ?? c.createdAt ?? []).toSorted()[0]
  return {
    state: 'pending',
    at: first ?? commit.committedDate ?? null,
    dated: first ? 'check' : 'commit',
  }
}

const REF = /([\w.-]+\/[\w.-]+)?#(\d+)/
const LIST = new RegExp(
  `\\bneeds\\s+(${REF.source}(?:(?:\\s*,\\s*(?:and\\s+)?|\\s+and\\s+)${REF.source})*)\\s+first\\b`,
  'gi',
)

/**
 * The pull requests a description names in `needs #N first`, as `owner/name#N`. Several can be named
 * at once, joined by commas and "and".
 */
export function needsFirst(text: string, repository: string): string[] {
  const refs = [...text.matchAll(LIST)].flatMap((m) => [...m[1]!.matchAll(new RegExp(REF, 'g'))])
  return [...new Set(refs.map((m) => `${m[1] ?? repository}#${m[2]}`))]
}

type RawPull = Written & { number: number; title: string; url: string }
export type IssueRef = { number: number; repository: { nameWithOwner: string } }
export const refOf = (i: IssueRef) => `${i.repository.nameWithOwner}#${i.number}`

type RawRepository = {
  nameWithOwner: string
  open: {
    totalCount: number
    nodes: (RawPull & {
      isDraft: boolean
      createdAt: string
      mergeable: string
      closingIssuesReferences: { nodes: IssueRef[] }
      comments: { nodes: (Written & { createdAt: string })[] }
      commits: { nodes: { commit: Commit }[] }
    })[]
  }
  merged: { nodes: (RawPull & { mergedAt: string })[] }
  issues: {
    totalCount: number
    nodes: (RawPull & {
      createdAt: string
      blocking: { nodes: (IssueRef & { state: string })[] }
    })[]
  }
  assigned: { nodes: { number: number }[] }
}

/** What an issue for the owner asks: a decision, with its own `Recommendation:` lines. */
export const asked = (issue: Written) => ({
  decides: fixedLines(issue).some((l) => /^#+\s*decide first\b/i.test(l)),
  recommendations: fixedLines(issue).filter((l) => l.startsWith('Recommendation:')),
})

/** `inProgress` holds the issues that are assigned, or that an open pull request closes. */
const ownerIssue = (
  repository: string,
  i: RawRepository['issues']['nodes'][number],
  inProgress: Set<string>,
): OwnerIssue => ({
  repository,
  number: i.number,
  title: i.title,
  url: i.url,
  openedAt: i.createdAt,
  ...asked(i),
  agent: agentOf(i),
  holdsUp: i.blocking.nodes
    .filter((b) => b.state === 'OPEN')
    .map(refOf)
    .filter((b) => inProgress.has(b)),
})

const shared = (repository: string, p: RawPull) => ({
  repository,
  number: p.number,
  title: p.title,
  url: p.url,
  agent: agentOf(p),
})

/** `repositories` is the list the question was built from: GitHub answers in that order. */
export function parsePulls(json: string, repositories: string[], now = new Date()): Pulls {
  let data: Record<string, RawRepository | null>
  try {
    data = JSON.parse(json).data
    if (typeof data !== 'object' || data === null) throw new Error()
  } catch {
    throw new Error("GitHub's answer wasn't the expected list of pull requests.")
  }

  const read = repositories.flatMap((_, i) => data[`r${i}`] ?? [])
  const unseen = repositories.filter((_, i) => !data[`r${i}`])
  const cut = read.filter((r) => r.open.totalCount > r.open.nodes.length)
  const cutIssues = read.filter((r) => r.issues.totalCount > r.issues.nodes.length)
  const inProgress = new Set(
    read.flatMap((r) => [
      ...r.assigned.nodes.map((i) => `${r.nameWithOwner}#${i.number}`),
      ...r.open.nodes.flatMap((p) => p.closingIssuesReferences.nodes.map(refOf)),
    ]),
  )
  const problems = [
    unseen.length > 0 && `GitHub didn't show ${unseen.join(', ')}.`,
    cut.length > 0 &&
      `Only the oldest ${cut[0]!.open.nodes.length} open pull requests show for ${cut.map((r) => r.nameWithOwner).join(', ')}.`,
    cutIssues.length > 0 &&
      `Only the oldest ${cutIssues[0]!.issues.nodes.length} issues for the owner show for ${cutIssues.map((r) => r.nameWithOwner).join(', ')}.`,
  ].filter((p) => p !== false)

  return {
    problem: problems.length > 0 ? problems.join(' ') : null,
    open: read
      .flatMap((r) =>
        r.open.nodes.map((p) => {
          const commit = p.commits.nodes[0]?.commit
          const read = decidingRead(agentOf(p), p.comments.nodes)
          return {
            ...shared(r.nameWithOwner, p),
            draft: p.isDraft,
            openedAt: p.createdAt,
            read,
            changedSinceRead: changedSince(read, commit),
            checks: checksOf(commit),
            conflicts: p.mergeable === 'UNKNOWN' ? null : p.mergeable === 'CONFLICTING',
            needsFirst: needsFirst(p.body, r.nameWithOwner),
          }
        }),
      )
      .toSorted((a, b) => a.openedAt.localeCompare(b.openedAt)),
    issues: read
      .flatMap((r) => r.issues.nodes.map((i) => ownerIssue(r.nameWithOwner, i, inProgress)))
      .toSorted((a, b) => a.openedAt.localeCompare(b.openedAt)),
    merged: read
      .flatMap((r) =>
        r.merged.nodes.map((p) => ({ ...shared(r.nameWithOwner, p), mergedAt: p.mergedAt })),
      )
      .filter((p) => new Date(p.mergedAt) >= startOfDay(now))
      .toSorted((a, b) => b.mergedAt.localeCompare(a.mergedAt)),
  }
}

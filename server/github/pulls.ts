import type { MergedPull, OpenPull, ReadLine } from '../events.ts'
import { startOfDay } from './query.ts'

export type Pulls = {
  open: OpenPull[]
  merged: MergedPull[]
  /** What the reading leaves out, in one sentence, or null when it is whole. */
  problem: string | null
}

const lines = (text: string) =>
  text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== '')

/** The name on the first line, `Agent: <name>`, or null. Nothing else says who wrote a text. */
export function agentOf(text: string): string | null {
  return /^Agent: (\S.*)$/.exec(lines(text)[0] ?? '')?.[1] ?? null
}

const READ = /^Read: (can leave draft|changes asked)(?: at ([0-9a-f]{7,40}))?\.?$/

/**
 * The reader's word: `Agent: <name>`, then the `Read:` line, which can name the commit that was read
 * (`Read: can leave draft at 398e8e4.`). Any other comment isn't one.
 */
export function readLineOf(comment: { body: string; createdAt: string }): ReadLine | null {
  const by = agentOf(comment.body)
  const [, verdict, commit = null] = READ.exec(lines(comment.body)[1] ?? '') ?? []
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

/** The latest reader's word. The author's own comment is never a read of their own work. */
function latestRead(author: string | null, comments: { body: string; createdAt: string }[]) {
  return (
    comments
      .flatMap((c) => readLineOf(c) ?? [])
      .filter((r) => r.by !== author)
      .toSorted((a, b) => a.at.localeCompare(b.at))
      .at(-1) ?? null
  )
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

type RawPull = { number: number; title: string; url: string; body: string }
type RawRepository = {
  nameWithOwner: string
  open: {
    totalCount: number
    nodes: (RawPull & {
      isDraft: boolean
      createdAt: string
      mergeable: string
      comments: { nodes: { body: string; createdAt: string }[] }
      commits: { nodes: { commit: Commit }[] }
    })[]
  }
  merged: { nodes: (RawPull & { mergedAt: string })[] }
}

const shared = (repository: string, p: RawPull) => ({
  repository,
  number: p.number,
  title: p.title,
  url: p.url,
  agent: agentOf(p.body),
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
  const problems = [
    unseen.length > 0 && `GitHub didn't show ${unseen.join(', ')}.`,
    cut.length > 0 &&
      `Only the oldest ${cut[0]!.open.nodes.length} open pull requests show for ${cut.map((r) => r.nameWithOwner).join(', ')}.`,
  ].filter((p) => p !== false)

  return {
    problem: problems.length > 0 ? problems.join(' ') : null,
    open: read
      .flatMap((r) =>
        r.open.nodes.map((p) => {
          const commit = p.commits.nodes[0]?.commit
          const read = latestRead(agentOf(p.body), p.comments.nodes)
          return {
            ...shared(r.nameWithOwner, p),
            draft: p.isDraft,
            openedAt: p.createdAt,
            read,
            changedSinceRead: changedSince(read, commit),
            checks: checksOf(commit),
            conflicts: p.mergeable === 'CONFLICTING',
          }
        }),
      )
      .toSorted((a, b) => a.openedAt.localeCompare(b.openedAt)),
    merged: read
      .flatMap((r) =>
        r.merged.nodes.map((p) => ({ ...shared(r.nameWithOwner, p), mergedAt: p.mergedAt })),
      )
      .filter((p) => new Date(p.mergedAt) >= startOfDay(now))
      .toSorted((a, b) => b.mergedAt.localeCompare(a.mergedAt)),
  }
}

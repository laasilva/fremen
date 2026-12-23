import type { MainBranch, MergedPull, NeedsFirst, OpenPull, OwnerIssue, ReadLine, Unreleased } from '../events.ts'
import { startOfDay } from './query.ts'
import { jobsOf, testedOf, type RawCheck, type Tip, type ToProve } from './tested.ts'

/** An open pull request as GitHub lists it. What the others and the configuration say of it comes after. */
export type ReadPull = Omit<OpenPull, 'stands' | 'release'>

export type Pulls = {
  open: ReadPull[]
  merged: MergedPull[]
  issues: OwnerIssue[]
  unreleased?: Unreleased[]
  mains?: MainBranch[]
  /** Those whose run's log can say what it tested. */
  toProve?: ToProve[]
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

/** Since when no reader's line is about the last commit: since it was opened when there is none at all. */
function unreadSince(p: RawOpen, last: Commit | undefined): string | null {
  const reads = p.comments.nodes.flatMap((c) => readLineOf(c) ?? []).filter((r) => r.by !== agentOf(p))
  if (reads.length === 0) return p.createdAt
  if (reads.some((r) => !changedSince(r, last))) return null
  return [last?.committedDate ?? '', ...reads.map((r) => r.at)].toSorted().at(-1)!
}

type Commit = {
  oid?: string
  committedDate?: string
  statusCheckRollup: {
    state: string
    contexts: {
      totalCount?: number
      /** Only a status has a `state`. A check run is unfinished while it has no `completedAt`. */
      nodes: (RawCheck & { state?: string })[]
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

/** What a text says must merge first, as `owner/name#N`, and whether it says more that can't be read so. */
export type Named = { names: string[]; unreadable: boolean }

/**
 * One reference: `#41`, `PR #41` or `pull request #41` of the text's own repository, and `owner/name#70`.
 * Where `beside` allows it, `example-api#70` is the repository of that name beside the text's own.
 */
function nameOfRef(word: string, repository: string, beside: boolean): string | null {
  const own = /^(?:(?:PR|pull request)\s*)?#(\d+)$/i.exec(word)
  if (own) return `${repository}#${own[1]}`
  const full = /^([\w.-]+\/[\w.-]+)#(\d+)$/.exec(word)
  if (full) return `${full[1]}#${full[2]}`
  const near = beside && /^([\w.-]+)#(\d+)$/.exec(word)
  return near ? `${repository.replace(/[^/]*$/, '')}${near[1]}#${near[2]}` : null
}

/** How much of a list, and of the words between "needs" and "first", is read. A longer one can't be read. */
const LIST = 200
/** How much of a description is looked through for "needs … first". */
export const LOOKED = 16_384

/** Several, joined by commas and "and". One that isn't a reference makes the whole list unreadable. */
function listOf(text: string, repository: string, beside: boolean): Named {
  if (text.length > LIST) return { names: [], unreadable: true }
  const refs = text.trim().split(/\s*,\s*(?:and\s+)?|\s+and\s+/i).map((w) => nameOfRef(w, repository, beside))
  return refs.every((r) => r !== null) ? { names: refs, unreadable: false } : { names: [], unreadable: true }
}

const both = (all: Named[]): Named => ({
  names: [...new Set(all.flatMap((n) => n.names))],
  unreadable: all.some((n) => n.unreadable),
})

/**
 * The words between "needs" and the next "first" in one sentence, where they hold a "#": what is said so is
 * never read as nothing. Each step looks at a part of fixed length, so the cost grows only with the text's.
 */
function said(text: string): string[] {
  const found: string[] = []
  for (const sentence of text.slice(0, LOOKED).split(/[.!?](?=\s|$)/)) {
    for (const start of sentence.matchAll(/\bneeds\s/gi)) {
      const from = start.index + start[0].length
      const window = sentence.slice(from, from + LIST + 8)
      const end = /\sfirst\b/i.exec(window)
      const words = end && window.slice(0, end.index).trim()
      if (words && words.includes('#')) found.push(words)
    }
  }
  return found
}

/**
 * The pull requests a description names in `needs #N first`. A name before "#" counts as a repository only as
 * `owner/name#N`: in a sentence, "PR#41" is not a repository named PR.
 */
export const needsFirst = (text: string, repository: string): Named =>
  both(said(text).map((words) => listOf(words, repository, false)))

/** The pull requests named on a fixed line, `Needs first: #41, owner/name#70.` */
export const needsLine = (text: Written, repository: string): Named =>
  both(
    fixedLines(text).flatMap((l) =>
      l.startsWith('Needs first:') ? listOf(l.slice('Needs first:'.length).replace(/\.$/, ''), repository, true) : [],
    ),
  )

type RawOpen = RawRepository['open']['nodes'][number]

/** With some left out, which run of a check is its newest isn't known. */
const hasAllChecks = (commit: Commit | undefined) =>
  (commit?.statusCheckRollup?.contexts.totalCount ?? 0) <= checksIn(commit).length
const checksIn = (commit: Commit | undefined): RawCheck[] => commit?.statusCheckRollup?.contexts.nodes ?? []

/** The main branch by its name. Another one's name is a pull request's own business. */
const baseOf = (p: RawOpen, r: RawRepository) => (p.baseRefName === r.defaultBranchRef?.name ? p.baseRefName : 'its base')

/**
 * What a pull request needs first, each once, with the first of the three places that says it. A branch of
 * a fork can have any name, and the repository's own main branch can be proposed to another one, so
 * neither is one that others are stacked on.
 */
function needsFirstOf(p: RawOpen, r: RawRepository): Pick<ReadPull, 'needsFirst' | 'unreadable'> {
  const own = p.baseRefName === r.defaultBranchRef?.name
  const under = r.open.nodes.filter((o) => o !== p && !own && !o.isCrossRepository && o.headRefName === p.baseRefName)
  const [line, words] = [needsLine(p, r.nameWithOwner), needsFirst(p.body, r.nameWithOwner)]
  const all: NeedsFirst[] = [
    ...under.map((o) => ({ name: `${r.nameWithOwner}#${o.number}`, from: 'base' as const })),
    ...line.names.map((name) => ({ name, from: 'line' as const })),
    ...words.names.map((name) => ({ name, from: 'words' as const })),
  ]
  return {
    needsFirst: all.filter((n, i) => all.findIndex((o) => o.name.toLowerCase() === n.name.toLowerCase()) === i),
    unreadable: line.unreadable ? 'line' : words.unreadable ? 'words' : null,
  }
}

export type RawPull = Written & { number: number; title: string; url: string }
export type IssueRef = { number: number; repository: { nameWithOwner: string } }
export const refOf = (i: IssueRef) => `${i.repository.nameWithOwner}#${i.number}`

type RawRepository = {
  nameWithOwner: string
  defaultBranchRef: { name: string; target?: Commit | null } | null
  open: {
    totalCount: number
    nodes: (RawPull & {
      isDraft: boolean
      createdAt: string
      mergeable: string
      baseRefName: string
      baseRef?: { target: Tip } | null
      headRefName: string
      isCrossRepository: boolean
      additions: number
      deletions: number
      changedFiles: number
      /** The last time it left draft. */
      timelineItems: { nodes: { createdAt: string }[] }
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
}

/** What an issue for the owner asks: a decision, with its own `Recommendation:` lines. */
export const asked = (issue: Written) => ({
  decides: fixedLines(issue).some((l) => /^#+\s*decide first\b/i.test(l)),
  recommendations: fixedLines(issue).filter((l) => l.startsWith('Recommendation:')),
})

const ownerIssue = (repository: string, i: RawRepository['issues']['nodes'][number]): OwnerIssue => ({
  repository,
  number: i.number,
  title: i.title,
  url: i.url,
  openedAt: i.createdAt,
  ...asked(i),
  agent: agentOf(i),
  holdsUp: i.blocking.nodes.filter((b) => b.state === 'OPEN').map(refOf),
})

export const shared = (repository: string, p: RawPull) => ({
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
            tested: hasAllChecks(commit) ? testedOf(checksIn(commit), baseOf(p, r), p.baseRef?.target) : null,
            conflicts: p.mergeable === 'UNKNOWN' ? null : p.mergeable === 'CONFLICTING',
            size: { added: p.additions, removed: p.deletions, files: p.changedFiles },
            outOfDraftAt: p.isDraft ? null : (p.timelineItems.nodes[0]?.createdAt ?? p.createdAt),
            ...needsFirstOf(p, r),
            unreadSince: unreadSince(p, commit),
          }
        }),
      )
      .toSorted((a, b) => a.openedAt.localeCompare(b.openedAt)),
    mains: read.flatMap(({ nameWithOwner: repository, defaultBranchRef: main }) =>
      main?.target ? { repository, name: main.name, checks: checksOf(main.target) } : [],
    ),
    toProve: read.flatMap((r) =>
      r.open.nodes.flatMap((p) => {
        const [jobs, tip] = [jobsOf(checksIn(p.commits.nodes[0]?.commit)), p.baseRef?.target.oid]
        return jobs.length > 0 && tip ? { url: p.url, repository: r.nameWithOwner, jobs, tip } : []
      }),
    ),
    issues: read
      .flatMap((r) => r.issues.nodes.map((i) => ownerIssue(r.nameWithOwner, i)))
      .toSorted((a, b) => a.openedAt.localeCompare(b.openedAt)),
    merged: read
      .flatMap((r) =>
        r.merged.nodes.map((p) => ({ ...shared(r.nameWithOwner, p), mergedAt: p.mergedAt })),
      )
      .filter((p) => new Date(p.mergedAt) >= startOfDay(now))
      .toSorted((a, b) => b.mergedAt.localeCompare(a.mergedAt)),
  }
}

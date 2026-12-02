import type { OpenIssue } from '../events.ts'
import { agentOf, asked, lines, refOf, type IssueRef } from './pulls.ts'
import { askEach, OWNER_LABEL } from './query.ts'

export type Claim = { agent: string; claimedAt: string }

/** An open issue as GitHub lists it, with the claim its comments hold. No comment's text is kept. */
export type ReadIssue = Omit<OpenIssue, 'holder' | 'closedBy' | 'holdsUp' | 'blockedBy'> & {
  claim: Claim | null
  blockedBy: Omit<OpenIssue['blockedBy'][number], 'forOwner'>[]
}

export type Issues = {
  issues: ReadIssue[]
  /** What the reading leaves out, in one sentence, or null when it is whole. */
  problem: string | null
}

/**
 * Every open issue of every watched repository. It is a question of its own because GitHub charges for
 * each list inside the list, about four points for a repository, and issues change more slowly than
 * pull requests: this one is asked less often.
 */
export const issuesQuery = (repositories: string[]) =>
  askEach(
    repositories,
    `nameWithOwner
  issues(states: OPEN, first: 100, orderBy: {field: CREATED_AT, direction: ASC}) {
    totalCount
    nodes {
      number title url createdAt body
      milestone { title number dueOn }
      labels(first: 20) { nodes { name } }
      assignees(first: 5) { nodes { login } }
      blockedBy(first: 20) { nodes { number title state repository { nameWithOwner } } }
      comments(last: 50) { nodes { body createdAt } }
    }
  }`,
  )

/**
 * Who claimed an issue and still has it. A comment that starts `Agent: <name>` and has `Claimed.` on a
 * line of its own takes it, from whoever had it. `Released.` in the same form gives it back to nobody,
 * and only from the agent who has it. Any other comment isn't one.
 */
export function claimOf(comments: { body: string; createdAt: string }[]): Claim | null {
  let claim: Claim | null = null
  for (const { body, createdAt } of comments.toSorted((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const agent = agentOf(body)
    const word = lines(body).findLast((l) => l === 'Claimed.' || l === 'Released.')
    if (agent && word === 'Claimed.') claim = { agent, claimedAt: createdAt }
    if (word === 'Released.' && claim?.agent === agent) claim = null
  }
  return claim
}

type Nodes<T> = { nodes: T[] }
type RawRepository = {
  nameWithOwner: string
  issues: Nodes<{
    number: number
    title: string
    url: string
    createdAt: string
    body: string
    milestone: OpenIssue['milestone']
    labels: Nodes<{ name: string }>
    assignees: Nodes<{ login: string }>
    blockedBy: Nodes<IssueRef & { title: string; state: string }>
    comments: Nodes<{ body: string; createdAt: string }>
  }> & { totalCount: number }
}

/** `repositories` is the list the question was built from: GitHub answers in that order. */
export function parseIssues(json: string, repositories: string[]): Issues {
  let data: Record<string, RawRepository | null>
  try {
    data = JSON.parse(json).data
    if (typeof data !== 'object' || data === null) throw new Error()
  } catch {
    throw new Error("GitHub's answer wasn't the expected list of issues.")
  }
  const read = repositories.flatMap((_, i) => data[`r${i}`] ?? [])
  const unseen = repositories.filter((_, i) => !data[`r${i}`])
  const cut = read.filter((r) => r.issues.totalCount > r.issues.nodes.length)
  const problems = [
    unseen.length > 0 && `GitHub didn't show the issues of ${unseen.join(', ')}.`,
    cut.length > 0 &&
      `Only the oldest ${cut[0]!.issues.nodes.length} open issues show for ${cut.map((r) => r.nameWithOwner).join(', ')}.`,
  ].filter((p) => p !== false)
  return {
    problem: problems.length > 0 ? problems.join(' ') : null,
    issues: read.flatMap((r) =>
      r.issues.nodes.map((i) => ({
        repository: r.nameWithOwner,
        number: i.number,
        title: i.title,
        url: i.url,
        openedAt: i.createdAt,
        labels: i.labels.nodes.map((l) => l.name),
        milestone: i.milestone,
        assignees: i.assignees.nodes.map((a) => a.login),
        forOwner: i.labels.nodes.some((l) => l.name === OWNER_LABEL) ? asked(i.body) : null,
        blockedBy: i.blockedBy.nodes.map((b) => ({
          name: refOf(b),
          title: b.title,
          open: b.state === 'OPEN',
        })),
        claim: claimOf(i.comments.nodes),
      })),
    ),
  }
}

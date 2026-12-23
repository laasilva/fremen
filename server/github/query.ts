import { execFile } from 'node:child_process'
import type { Repository } from '../config.ts'
import { releaseFields } from './unreleased.ts'

/** The label on an issue that waits for the owner. */
export const OWNER_LABEL = 'needs: owner'

/**
 * A commit's checks. The run says when it was made, and whether it was for a pull request. A pull request that is
 * opened again keeps the runs it had at the same commit, so there can be many; a hundred cost what twenty do.
 */
const CHECKS = `statusCheckRollup {
        state
        contexts(first: 100) { totalCount nodes {
          ... on CheckRun { name databaseId conclusion startedAt completedAt checkSuite { workflowRun { event createdAt workflow { databaseId } } } }
          ... on StatusContext { state createdAt }
        } }
      }`

/**
 * One request for every watched repository, each asked directly. GitHub's search would take fewer
 * points, but it can leave a repository out without saying so. GitHub charges for every list inside
 * a list: a pull request has three of them here, and an
 * issue and a main branch one.
 */
export const buildQuery = (repositories: Repository[]): string =>
  askEach(
    repositories.map((r) => r.name),
    `nameWithOwner
  defaultBranchRef { name target { ... on Commit { oid committedDate ${CHECKS} } } }
  open: pullRequests(states: OPEN, first: 50, orderBy: {field: CREATED_AT, direction: ASC}) {
    totalCount
    nodes {
      number title url isDraft createdAt body authorAssociation mergeable
      baseRefName baseRef { target { oid ... on Commit { committedDate } } } headRefName isCrossRepository additions deletions changedFiles
      comments(last: 50) { nodes { body authorAssociation createdAt } }
      timelineItems(last: 1, itemTypes: [READY_FOR_REVIEW_EVENT]) { nodes { ... on ReadyForReviewEvent { createdAt } } }
      commits(last: 1) { nodes { commit { oid committedDate ${CHECKS} } } }
    }
  }
  merged: pullRequests(states: MERGED, first: 50, orderBy: {field: UPDATED_AT, direction: DESC}) {
    totalCount
    nodes { number title url mergedAt updatedAt baseRefName mergeCommit { oid } body authorAssociation }
  }
  issues(states: OPEN, first: 50, labels: ["${OWNER_LABEL}"], orderBy: {field: CREATED_AT, direction: ASC}) {
    totalCount
    nodes {
      number title url createdAt body authorAssociation
      blocking(first: 20) { nodes { number state repository { nameWithOwner } } }
    }
  }`,
    repositories.map(releaseFields),
  )

/** One question that names every repository, and asks the same of each, with what is asked of one alone. */
export function askEach(repositories: string[], fields: string, alone: string[] = []): string {
  const asked = repositories.map((r, i) => {
    const [owner, name] = r.split('/')
    return `r${i}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) { ...asked ${alone[i] ?? ''} }`
  })
  return `query { ${asked.join(' ')} }\nfragment asked on Repository {\n  ${fields}\n}`
}

/** Midnight where the hub runs, which is when "today" starts for the person reading the page. */
export const startOfDay = (now: Date) => new Date(now.getFullYear(), now.getMonth(), now.getDate())

/** Asks GitHub through the `gh` sign-in already on the machine. Reads only. */
export function askGitHub(query: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      'gh',
      ['api', 'graphql', '-f', `query=${query}`],
      { timeout: 30_000, maxBuffer: 50_000_000 },
      (error, stdout) => {
        // A repository this account can't see makes gh fail, but the others' answers are there.
        if (!error || stdout.startsWith('{"data":{')) return resolve(stdout)
        // What gh prints can hold private text, so only the kind of failure is passed on.
        if (error.code === 'ENOENT') reject(new Error('The gh command was not found.'))
        else if (error.killed) reject(new Error("GitHub didn't answer in 30 seconds."))
        else reject(new Error("GitHub didn't answer, or gh isn't signed in."))
      },
    )
  })
}

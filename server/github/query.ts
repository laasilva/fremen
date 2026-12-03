import { execFile } from 'node:child_process'

/** The label on an issue that waits for the owner. */
export const OWNER_LABEL = 'needs: owner'

/**
 * One request for every watched repository, each asked directly. GitHub's search would take fewer
 * points, but it can leave a repository out without saying so. GitHub charges for every list inside
 * a list, so what is in progress comes from two flat lists, not from each blocked issue.
 */
export function buildQuery(repositories: string[]): string {
  const asked = repositories.map((r, i) => {
    const [owner, name] = r.split('/')
    return `r${i}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) { ...pulls }`
  })
  return `query { ${asked.join(' ')} }
fragment pulls on Repository {
  nameWithOwner
  open: pullRequests(states: OPEN, first: 50, orderBy: {field: CREATED_AT, direction: ASC}) {
    totalCount
    nodes {
      number title url isDraft createdAt body authorAssociation mergeable
      comments(last: 50) { nodes { body authorAssociation createdAt } }
      closingIssuesReferences(first: 10) { nodes { number repository { nameWithOwner } } }
      commits(last: 1) { nodes { commit { oid committedDate statusCheckRollup {
        state
        contexts(first: 20) { nodes {
          ... on CheckRun { startedAt completedAt }
          ... on StatusContext { state createdAt }
        } }
      } } } }
    }
  }
  merged: pullRequests(states: MERGED, first: 50, orderBy: {field: UPDATED_AT, direction: DESC}) {
    nodes { number title url mergedAt body authorAssociation }
  }
  issues(states: OPEN, first: 50, labels: ["${OWNER_LABEL}"], orderBy: {field: CREATED_AT, direction: ASC}) {
    totalCount
    nodes {
      number title url createdAt body authorAssociation
      blocking(first: 20) { nodes { number state repository { nameWithOwner } } }
    }
  }
  assigned: issues(states: OPEN, first: 100, filterBy: {assignee: "*"}) { nodes { number } }
}`
}

/** Midnight where the hub runs, which is when "today" starts for the person reading the page. */
export const startOfDay = (now: Date) => new Date(now.getFullYear(), now.getMonth(), now.getDate())

/** Asks GitHub through the `gh` sign-in already on the machine. Reads only. */
export function askGitHub(repositories: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      'gh',
      ['api', 'graphql', '-f', `query=${buildQuery(repositories)}`],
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

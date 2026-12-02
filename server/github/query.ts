import { execFile } from 'node:child_process'

/**
 * One request for every watched repository: two searches, so the cost doesn't grow with the number
 * of repositories. Everyone who uses the same GitHub account shares its hourly limit.
 */
const QUERY = `query($open: String!, $merged: String!) {
  open: search(query: $open, type: ISSUE, first: 100) {
    issueCount
    nodes { ... on PullRequest {
      number title url isDraft createdAt body mergeable
      repository { nameWithOwner }
      comments(last: 50) { nodes { body createdAt } }
      commits(last: 1) { nodes { commit { statusCheckRollup {
        state
        contexts(first: 50) { nodes {
          ... on CheckRun { completedAt }
          ... on StatusContext { createdAt }
        } }
      } } } }
    } }
  }
  merged: search(query: $merged, type: ISSUE, first: 50) {
    nodes { ... on PullRequest {
      number title url mergedAt body
      repository { nameWithOwner }
    } }
  }
}`

/** Midnight where the hub runs, which is when "today" starts for the person reading the page. */
export const startOfDay = (now: Date) =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString().slice(0, 19) + 'Z'

export function searches(repositories: string[], now: Date) {
  const where = `is:pr ${repositories.map((r) => `repo:${r}`).join(' ')}`
  return {
    open: `${where} is:open sort:created-asc`,
    merged: `${where} is:merged merged:>=${startOfDay(now)} sort:created-asc`,
  }
}

/** Asks GitHub through the `gh` sign-in already on the machine. Reads only. */
export function askGitHub(repositories: string[], now = new Date()): Promise<string> {
  const { open, merged } = searches(repositories, now)
  const variables = ['-f', `open=${open}`, '-f', `merged=${merged}`]
  return new Promise((resolve, reject) => {
    execFile(
      'gh',
      ['api', 'graphql', '-f', `query=${QUERY}`, ...variables],
      { timeout: 30_000, maxBuffer: 50_000_000 },
      (error, stdout) => {
        if (!error) return resolve(stdout)
        // What gh prints can hold private text, so only the kind of failure is passed on.
        if (error.code === 'ENOENT') reject(new Error('The gh command was not found.'))
        else if (error.killed) reject(new Error("GitHub didn't answer in 30 seconds."))
        else reject(new Error("GitHub didn't answer, or gh isn't signed in."))
      },
    )
  })
}

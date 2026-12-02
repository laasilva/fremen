import type { MergedPull, OpenPull, ReadLine } from '../events.ts'

export type Pulls = { open: OpenPull[]; merged: MergedPull[]; openCount: number }

const lines = (text: string) =>
  text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== '')

/** The name on the first line, `Agent: <name>`, or null. Nothing else says who wrote a text. */
export function agentOf(text: string): string | null {
  return /^Agent: (\S.*)$/.exec(lines(text)[0] ?? '')?.[1] ?? null
}

const READ = { 'Read: can leave draft.': 'can leave draft', 'Read: changes asked.': 'changes asked' } as const

/** The reader's word: `Agent: <name>`, then the `Read:` line. Any other comment isn't one. */
export function readLineOf(comment: { body: string; createdAt: string }): ReadLine | null {
  const by = agentOf(comment.body)
  const verdict = READ[lines(comment.body)[1] as keyof typeof READ]
  return by && verdict ? { by, verdict, at: comment.createdAt } : null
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

type Rollup = {
  state: string
  contexts: { nodes: { completedAt?: string | null; createdAt?: string | null }[] }
} | null

function checksOf(rollup: Rollup): OpenPull['checks'] {
  if (!rollup) return { state: 'none', ranAt: null }
  const state =
    rollup.state === 'SUCCESS'
      ? 'passed'
      : rollup.state === 'FAILURE' || rollup.state === 'ERROR'
        ? 'failed'
        : 'running'
  const times = rollup.contexts.nodes.flatMap((c) => c.completedAt ?? c.createdAt ?? [])
  return { state, ranAt: times.toSorted().at(-1) ?? null }
}

type Raw = {
  open: {
    issueCount: number
    nodes: {
      number: number
      title: string
      url: string
      isDraft: boolean
      createdAt: string
      body: string
      mergeable: string
      repository: { nameWithOwner: string }
      comments: { nodes: { body: string; createdAt: string }[] }
      commits: { nodes: { commit: { statusCheckRollup: Rollup } }[] }
    }[]
  }
  merged: {
    nodes: {
      number: number
      title: string
      url: string
      mergedAt: string
      body: string
      repository: { nameWithOwner: string }
    }[]
  }
}

export function parsePulls(json: string): Pulls {
  let data: Raw
  try {
    data = JSON.parse(json).data
    if (!data.open || !data.merged) throw new Error()
  } catch {
    throw new Error("GitHub's answer wasn't the expected list of pull requests.")
  }
  return {
    openCount: data.open.issueCount,
    open: data.open.nodes.map((p) => {
      const agent = agentOf(p.body)
      return {
        repository: p.repository.nameWithOwner,
        number: p.number,
        title: p.title,
        url: p.url,
        agent,
        draft: p.isDraft,
        openedAt: p.createdAt,
        read: latestRead(agent, p.comments.nodes),
        checks: checksOf(p.commits.nodes[0]?.commit.statusCheckRollup ?? null),
        conflicts: p.mergeable === 'CONFLICTING',
      }
    }),
    merged: data.merged.nodes.map((p) => ({
      repository: p.repository.nameWithOwner,
      number: p.number,
      title: p.title,
      url: p.url,
      agent: agentOf(p.body),
      mergedAt: p.mergedAt,
    })),
  }
}

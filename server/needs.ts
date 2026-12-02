import type { Need, OpenPull, OwnerIssue } from './events.ts'

type Ref = { repository: string; number: number }
const nameOf = (r: Ref) => `${r.repository}#${r.number}`
export const pullId = (p: Ref) => `pull:${nameOf(p)}`
export const issueId = (i: Ref) => `issue:${nameOf(i)}`

/**
 * It is the owner's turn to merge: out of draft, with `Read: can leave draft.` on what is there now
 * and no reader still asking for changes, no failed or pending check, and GitHub saying there is no
 * conflict. A repository with no checks has none to wait for.
 */
export const canMerge = (p: OpenPull): boolean =>
  !p.draft &&
  p.read?.verdict === 'can leave draft' &&
  !p.changedSinceRead &&
  (p.checks.state === 'passed' || p.checks.state === 'none') &&
  p.conflicts === false

/** Oldest first, but never before one its description says must merge first. */
function inOrder(pulls: OpenPull[], open: Set<string>): OpenPull[] {
  const left = pulls.toSorted((a, b) => a.openedAt.localeCompare(b.openedAt))
  const placed: OpenPull[] = []
  const done = new Set<string>()
  // One that waits for a pull request that is open but not mergeable itself can't go yet.
  for (let moved = true; moved; ) {
    moved = false
    for (const p of left) {
      if (done.has(nameOf(p).toLowerCase())) continue
      if (p.needsFirst.map((n) => n.toLowerCase()).some((n) => open.has(n) && !done.has(n))) continue
      placed.push(p)
      done.add(nameOf(p).toLowerCase())
      moved = true
      break
    }
  }
  return placed
}

/** Everything that waits for the owner, in the order that frees the most work. */
export function rankNeeds(pulls: OpenPull[], issues: OwnerIssue[]): Need[] {
  const open = new Set(pulls.map((p) => nameOf(p).toLowerCase()))
  const ask = (rank: Need['rank'], i: OwnerIssue): Need => ({
    rank,
    item: issueId(i),
    name: nameOf(i),
    title: i.title,
    url: i.url,
    since: i.openedAt,
    recommendations: i.recommendations,
    holdsUp: i.holdsUp,
  })
  const merge = (p: OpenPull): Need => ({
    rank: 2,
    item: pullId(p),
    name: nameOf(p),
    title: p.title,
    url: p.url,
    since: p.openedAt,
    recommendations: [],
    holdsUp: [],
  })
  const blocking = issues.filter((i) => i.holdsUp.length > 0)
  const rest = issues.filter((i) => i.holdsUp.length === 0)
  return [
    ...blocking
      .toSorted((a, b) => b.holdsUp.length - a.holdsUp.length || a.openedAt.localeCompare(b.openedAt))
      .map((i) => ask(1, i)),
    ...inOrder(pulls.filter(canMerge), open).map(merge),
    ...rest.filter((i) => !i.decides).map((i) => ask(3, i)),
    ...rest.filter((i) => i.decides).map((i) => ask(4, i)),
  ]
}

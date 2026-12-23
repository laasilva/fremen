import type { Repository } from './config.ts'
import type { ClosedReader, Need, NeedsFirst, OpenPull, OwnerIssue, Stands, Stopped } from './events.ts'
import type { ReadPull } from './github/pulls.ts'

type Ref = { repository: string; number: number }
const nameOf = (r: Ref) => `${r.repository}#${r.number}`
/** Two texts can write one repository's name in different letters. */
const keyOf = (r: Ref) => nameOf(r).toLowerCase()
export const pullId = (p: Ref) => `pull:${nameOf(p)}`
export const issueId = (i: Ref) => `issue:${nameOf(i)}`
export const readerId = (r: { name: string }) => `reader:${r.name}`
/** Each stop is a thing of its own: the next question of the same agent is new. */
export const stoppedId = (agent: string, s: Stopped) => `stopped:${agent}@${s.since}`

/**
 * Why it isn't the owner's turn to merge, or null when it is: out of draft, with `Read: can leave draft.`
 * on what is there now and no reader still asking for changes, no failed or pending check, and GitHub
 * saying there is no conflict. Checks from before its base moved say nothing of the two together. A repository
 * with no checks has none to wait for.
 */
function whyNot(p: ReadPull): string | null {
  if (p.draft) return 'a draft'
  if (p.checks.state === 'failed' || p.conflicts === true) return 'in trouble'
  if (p.read === null) return 'not read yet'
  if (p.read.verdict === 'changes asked') return 'with changes asked'
  if (p.changedSinceRead) return 'changed since it was read'
  if (p.checks.state === 'pending') return 'with its checks pending'
  if (p.tested?.old) return `its checks ran before ${p.tested.base} moved`
  return p.conflicts === null ? 'with its conflicts not known yet' : null
}

export const canMerge = (p: ReadPull): boolean => whyNot(p) === null

/** What each pull request needs of the ones that are open, by its key. */
type Stack = Map<string, { pull: ReadPull; needs: NeedsFirst[] }>

function stackOf(pulls: ReadPull[]): Stack {
  const open = new Set(pulls.map(keyOf))
  const needed = (p: ReadPull) =>
    p.needsFirst.filter(({ name }) => open.has(name.toLowerCase()) && name.toLowerCase() !== keyOf(p))
  return new Map(pulls.map((pull) => [keyOf(pull), { pull, needs: needed(pull) }]))
}

/** Everything under a pull request in its stack. Two that need each other are under each other. */
function under(stack: Stack, key: string, seen = new Set<string>()): Set<string> {
  for (const { name } of stack.get(key)?.needs ?? []) {
    const next = name.toLowerCase()
    if (seen.has(next)) continue
    seen.add(next)
    under(stack, next, seen)
  }
  return seen
}

/** The nearest ones only: a stack's third can name both others, and it comes after the second. */
function nearest(stack: Stack, needs: NeedsFirst[]): NeedsFirst[] {
  const below = needs.map((n) => [n.name.toLowerCase(), under(stack, n.name.toLowerCase())] as const)
  return needs.filter(({ name }) => {
    const key = name.toLowerCase()
    return !below.some(([other, its]) => other !== key && its.has(key) && !under(stack, key).has(other))
  })
}

function standsOf(stack: Stack, pull: ReadPull): Stands {
  const why = whyNot(pull)
  if (why) return { can: 'not hers', why }
  // What it can't read might be anything, so nothing here may say it can go now.
  if (pull.unreadable) return { can: 'not known', from: pull.unreadable }
  const { needs } = stack.get(keyOf(pull))!
  if (needs.length === 0) return { can: 'now' }
  const notHers = (n: NeedsFirst) => whyNot(stack.get(n.name.toLowerCase())!.pull)
  // Looked for among all of them: one that isn't hers counts also when a nearer one is.
  const waits = nearest(stack, needs.filter(notHers)).map((n) => ({ ...n, why: notHers(n)! }))
  return waits.length > 0 ? { can: 'not yet', waits } : { can: 'after', after: nearest(stack, needs) }
}

/** Every open pull request with whether the owner can merge it now, and what its title would release. */
export function withStanding(pulls: ReadPull[], repositories: Repository[] = []): OpenPull[] {
  const stack = stackOf(pulls)
  const releases = new Map(repositories.map((r) => [r.name.toLowerCase(), r.releases ?? null]))
  return pulls.map((pull) => {
    const cuts = releases.get(pull.repository.toLowerCase()) ?? null
    const word = /^\w*/.exec(pull.title)![0]
    const release = cuts && { word, cuts: Object.hasOwn(cuts, word) ? cuts[word]! : null }
    return { ...pull, stands: standsOf(stack, pull), release }
  })
}

const byTime = <T>(rows: T[], at: (row: T) => string) => rows.toSorted((a, b) => at(a).localeCompare(at(b)))

/** The repository whose pull request is the oldest first, but never before another that it needs. */
function repositoriesOf(pulls: OpenPull[], stack: Stack): string[] {
  const left = [...new Set(byTime(pulls, (p) => p.openedAt).map((p) => p.repository))]
  const needs = (repository: string, other: string) =>
    pulls.some(
      (p) => p.repository === repository && [...under(stack, keyOf(p))].some((k) => stack.get(k)!.pull.repository === other),
    )
  const order: string[] = []
  while (left.length > 0) {
    const free = left.findIndex((r) => !left.some((other) => other !== r && needs(r, other)))
    order.push(...left.splice(Math.max(free, 0), 1))
  }
  return order
}

/**
 * One repository's: a stack from the bottom up, each set in under the one it comes after. One that is not in
 * the list, such as a draft in the middle, still holds its stack together.
 */
function inOrder(pulls: OpenPull[], stack: Stack): { pull: OpenPull; depth: 0 | 1 | 2 }[] {
  const all = byTime(pulls, (p) => p.outOfDraftAt ?? p.openedAt)
  const left = new Set(all.map(keyOf))
  const placed: { pull: OpenPull; depth: 0 | 1 | 2 }[] = []
  const below = new Map(all.map((p) => [keyOf(p), under(stack, keyOf(p))]))
  const isFree = (p: OpenPull) =>
    left.has(keyOf(p)) && ![...below.get(keyOf(p))!].some((key) => key !== keyOf(p) && left.has(key))
  const place = (pull: OpenPull, depth: 0 | 1 | 2) => {
    left.delete(keyOf(pull))
    placed.push({ pull, depth })
    for (const p of all) if (isFree(p) && below.get(keyOf(p))!.has(keyOf(pull))) place(p, depth === 0 ? 1 : 2)
  }
  while (left.size > 0) {
    // With none free, some need each other. None may be missing from the list, so the oldest of those goes first.
    const inCircle = (p: OpenPull) => left.has(keyOf(p)) && below.get(keyOf(p))!.has(keyOf(p))
    place(all.find(isFree) ?? all.find(inCircle)!, 0)
  }
  return placed
}

/**
 * Everything that waits for the owner, in the order to do it: what to merge, as a run from the first to the
 * last; what to decide, by how much each holds up and then the oldest; and what only the owner can do, the oldest
 * first. A closed reader is as old as the longest that a draft has waited for a read.
 */
export function needsOf(
  pulls: OpenPull[],
  issues: OwnerIssue[],
  readers: ClosedReader[] = [],
  stopped: { agent: string; project: string | null; stopped: Stopped }[] = [],
): Need[] {
  const stack = stackOf(pulls)
  const hers = pulls.filter(canMerge)
  const ask = (kind: 'decide' | 'do', issue: OwnerIssue): Need => ({ kind, item: issueId(issue), issue })
  const oldest = byTime(issues, (i) => i.openedAt)
  const only: { since: string; need: Need }[] = [
    ...oldest.filter((i) => !i.decides).map((i) => ({ since: i.openedAt, need: ask('do', i) })),
    ...readers.map((reader) => ({ since: reader.drafts[0]!.since, need: { kind: 'open' as const, item: readerId(reader), reader } })),
  ]
  return [
    // An agent does nothing until she answers, so these come first, the longest wait first.
    ...byTime(stopped, (s) => s.stopped.since ?? '9999').map((s): Need => ({ kind: 'stopped', item: stoppedId(s.agent, s.stopped), ...s })),
    ...repositoriesOf(hers, stack)
      .flatMap((r) => inOrder(hers.filter((p) => p.repository === r), stack))
      .map(({ pull, depth }): Need => ({ kind: 'merge', item: pullId(pull), pull, depth })),
    ...oldest
      .filter((i) => i.decides)
      .toSorted((a, b) => b.holdsUp.length - a.holdsUp.length)
      .map((i) => ask('decide', i)),
    ...byTime(only, (o) => o.since).map((o) => o.need),
  ]
}

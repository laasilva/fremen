import type { ByHand, Repository } from '../config.ts'
import type { MergedPull, Unreleased } from '../events.ts'
import { shared, type RawPull } from './pulls.ts'

const COMMIT = 'oid ... on Commit { committedDate }'

/** The last release, asked only of a repository that releases by hand. What merged is in the list of every one. */
export function releaseFields({ byHand }: Repository): string {
  if (!byHand) return ''
  if (byHand === 'releases')
    return 'latestRelease { tagName publishedAt tagCommit { oid committedDate } }'
  const start = byHand.tags.split('*')[0]!
  return `tags: refs(refPrefix: "refs/tags/", first: 100, query: ${JSON.stringify(start)}, orderBy: {field: TAG_COMMIT_DATE, direction: DESC}) {
    totalCount
    nodes { name target { ${COMMIT} ... on Tag { tagger { date } target { ${COMMIT} } } } }
  }`
}

type RawCommit = { oid: string; committedDate?: string }
type RawTag = { name: string; target: RawCommit & { tagger?: { date: string } | null; target?: RawCommit } }
type RawRelease = {
  nameWithOwner: string
  defaultBranchRef: { name: string } | null
  latestRelease?: { tagName: string; publishedAt: string | null; tagCommit: RawCommit | null } | null
  tags?: { totalCount: number; nodes: RawTag[] }
  merged: {
    totalCount: number
    nodes: (RawPull & { mergedAt: string; updatedAt: string; baseRefName: string; mergeCommit: { oid: string } | null })[]
  }
}

/** `at` is when the release was made, and `to` the commit it ends with. */
type Made = { name: string; at: string; to: { oid: string | null; date: string } }

const fits = (pattern: string, name: string) =>
  new RegExp(`^${pattern.split('*').map((part) => part.replace(/[^\w]/g, '\\$&')).join('.*')}$`).test(name)

/** Null when there is none, and `unknown` when the tags that were asked for don't settle it. */
function lastRelease(r: RawRelease, byHand: ByHand): Made | null | 'unknown' {
  if (byHand === 'releases') {
    const { tagName, publishedAt, tagCommit } = r.latestRelease ?? {}
    const date = tagCommit?.committedDate ?? publishedAt
    if (!tagName || !date) return null
    return { name: tagName, at: publishedAt ?? date, to: { oid: tagCommit?.oid ?? null, date } }
  }
  const { totalCount, nodes } = r.tags ?? { totalCount: 0, nodes: [] }
  for (const { name, target } of nodes) {
    const commit = target.target ?? target
    if (fits(byHand.tags, name) && commit.committedDate)
      return { name, at: target.tagger?.date ?? commit.committedDate, to: { oid: commit.oid, date: commit.committedDate } }
  }
  return totalCount > nodes.length ? 'unknown' : null
}

/**
 * What merged into the main branch after the commit that the last release ends with, newest first. The commit
 * of a merge has nearly the merge's own time, so the one that was released is told by its id.
 */
function since(r: RawRelease, { to }: Made): Pick<Unreleased, 'merged' | 'cut'> {
  const { nodes, totalCount } = r.merged
  const after = (date: string) => Date.parse(date) > Date.parse(to.date)
  const main = r.defaultBranchRef?.name
  const merged = nodes
    .filter((p) => after(p.mergedAt) && (p.mergeCommit === null || p.mergeCommit.oid !== to.oid) && (!main || p.baseRefName === main))
    .map((p): MergedPull => ({ ...shared(r.nameWithOwner, p), mergedAt: p.mergedAt }))
    .toSorted((a, b) => b.mergedAt.localeCompare(a.mergedAt))
  // They come by their last change, which is never before the merge: with an older one at the end, none is missing.
  return { merged, cut: totalCount > nodes.length && nodes.every((p) => after(p.updatedAt)) }
}

/** For each repository that releases by hand, in the order of the configuration. The answer is that of `buildQuery`. */
export function parseUnreleased(
  json: string,
  repositories: Repository[],
): { unreleased: Unreleased[]; problem: string | null } {
  const { data } = JSON.parse(json) as { data: Record<string, RawRelease | null> }
  const unreleased: Unreleased[] = []
  const unknown: string[] = []
  for (const [i, { byHand }] of repositories.entries()) {
    const r = data[`r${i}`]
    if (!byHand || !r) continue
    const made = lastRelease(r, byHand)
    if (made === 'unknown') unknown.push(r.nameWithOwner)
    else if (made === null) unreleased.push({ repository: r.nameWithOwner, release: null, merged: [], cut: false })
    else unreleased.push({ repository: r.nameWithOwner, release: { name: made.name, at: made.at }, ...since(r, made) })
  }
  return {
    unreleased,
    problem: unknown.length > 0 ? `No release was found among the last tags of ${unknown.join(', ')}.` : null,
  }
}

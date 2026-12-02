import type { MergedPull, OpenPull, TreeNode } from '../../server/events.ts'

/** What this browser saw last time, kept in its own storage: references and a time, no titles. */
export type Visit = { at: string; open: string[] }

export type Since = { at: string; opened: string[]; merged: string[]; gone: string[] }

const nameOf = (p: { repository: string; number: number }) => `${p.repository}#${p.number}`

export function openPulls(node: TreeNode): OpenPull[] {
  return [...(node.pull ? [node.pull] : []), ...node.children.flatMap(openPulls)]
}

/**
 * What changed since the last visit. `gone` left the open ones and isn't among those merged today:
 * it was closed, or merged on an earlier day. Nothing recorded here says which.
 */
export function since(last: Visit, open: OpenPull[], merged: MergedPull[]): Since {
  const now = new Set(open.map(nameOf))
  const before = new Set(last.open)
  const newlyMerged = merged.filter((p) => p.mergedAt > last.at).map(nameOf)
  return {
    at: last.at,
    opened: [...now].filter((n) => !before.has(n)),
    merged: newlyMerged,
    gone: last.open.filter((n) => !now.has(n) && !newlyMerged.includes(n)),
  }
}

const KEY = 'fremen.lastVisit'

export function readVisit(storage: Storage): Visit | null {
  try {
    const raw = JSON.parse(storage.getItem(KEY) ?? 'null')
    return typeof raw?.at === 'string' && Array.isArray(raw.open) ? raw : null
  } catch {
    return null
  }
}

export const keepVisit = (storage: Storage, open: OpenPull[], at: string) =>
  storage.setItem(KEY, JSON.stringify({ at, open: open.map(nameOf) } satisfies Visit))

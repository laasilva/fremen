import type { Agent } from './config.ts'
import type { ClosedReader, OpenPull, Unread } from './events.ts'

/**
 * The closed readers whose drafts can't move. A draft waits when no reader's line is about its last commit
 * and none of the readers the roster gives its agent has an open session. `open` has the names of the
 * sessions that are, or is null until they have been read: until then nobody can be called closed.
 */
export function closedReaders(
  roster: Agent[],
  open: Set<string> | null,
  pulls: OpenPull[],
  lastOpen: Map<string, string> = new Map(),
): ClosedReader[] {
  if (open === null) return []
  const readersOf = new Map(roster.map((a) => [a.name, a.readers ?? []]))
  const stuck = pulls.flatMap((p): (Unread & { agent: string; readers: string[] })[] => {
    const readers = readersOf.get(p.agent ?? '') ?? []
    if (!p.draft || p.unreadSince === null || readers.length === 0 || readers.some((r) => open.has(r))) return []
    return [{ agent: p.agent!, readers, name: `${p.repository}#${p.number}`, title: p.title, url: p.url, since: p.unreadSince }]
  })
  return roster.flatMap(({ name }) => {
    const waits = stuck.filter((d) => d.readers.includes(name)).toSorted((a, b) => a.since.localeCompare(b.since))
    if (waits.length === 0) return []
    return {
      name,
      since: lastOpen.get(name) ?? null,
      of: [...new Set(waits.map((d) => d.agent))],
      drafts: waits.map(({ agent: _, readers: __, ...draft }) => draft),
    }
  })
}

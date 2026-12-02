import { basename, relative } from 'node:path'
import type { AgentDetail, Known, Reason, Status, Turn } from '../events.ts'
import { isInside, type OpenSession } from '../sessions/read.ts'
import { between, cameBack, firstLineOf, recorded, type TextOf } from './activity.ts'
import type { Digest, LineAt, TurnAt } from './digest.ts'

export type DetailSources = {
  names: Set<string>
  sessions: OpenSession[]
  digests: Map<string, Digest>
  /** The workspace folders, under every name they have. */
  folders: string[]
  /** What a message calls the owner. */
  owner: string[]
  textOf: TextOf
  wordsOf: (sessionId: string, at: LineAt, call: string | null) => Promise<string | null>
  now: Date
}

const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString())
const RANK: Status[] = ['busy', 'open', 'idle']
const statusOf = (s: OpenSession): Status =>
  s.status === 'busy' || s.status === 'idle' ? s.status : 'open'

/** From the workspace folder down, so that no full path reaches the page. Outside of them it is nothing. */
export function shownFolder(path: string, folders: string[]): string | null {
  const inside = folders.filter((f) => isInside(f, path)).toSorted((a, b) => b.length - a.length)[0]
  if (inside === undefined) return null
  return relative(inside, path) || basename(inside)
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** A message names the owner when it has one of the configuration's names as whole words. */
export const namesOwner = (text: string, owner: string[]): boolean =>
  owner.some((name) =>
    new RegExp(`(?<![\\p{L}\\p{N}])${escaped(name)}(?![\\p{L}\\p{N}])`, 'iu').test(text),
  )
/** One sentence has "decision" or "decide", and a word for waiting: wait, need or pending. */
export const saysDecisionWaits = (text: string): boolean =>
  text
    .split(/[.!?\n]+/)
    .some((s) => /\b(decisions?|decide)\b/i.test(s) && /\b(wait(s|ing)?|need(s|ed)?|pending)\b/i.test(s))

const HOUR = 3_600_000
const SILENT_AFTER = 4 * HOUR
const KEPT = 48 * HOUR

/** The messages the rules pick, of the last two days, newest first. No model reads them. */
async function knownOf(name: string, from: DetailSources): Promise<Known[]> {
  const { names, sessions, digests, textOf, owner, now } = from
  const all = recorded(names, sessions, digests)
  const known: Known[] = []
  for (const other of names) {
    if (other === name) continue
    const said = between(all, name, other)
    const lastSent = said.findLast((r) => r.from === name && r.m.ok)
    for (const r of said) {
      const age = now.getTime() - Date.parse(r.m.at)
      if (age > KEPT) continue
      const text = (await textOf(r.session, r.m).catch(() => null)) ?? ''
      const silent = r === lastSent && age > SILENT_AFTER && !cameBack(all, name, other, r.m.at)
      const reasons = [
        !r.m.ok && 'not delivered',
        namesOwner(text, owner) && 'names the owner',
        saysDecisionWaits(text) && 'a decision waits',
        silent && 'nothing back',
      ].filter((w): w is Reason => w !== false)
      if (reasons.length > 0)
        known.push({ with: other, out: r.from === name, at: r.m.at, firstLine: firstLineOf(text), reasons })
    }
  }
  return known.toSorted((a, b) => b.at.localeCompare(a.at))
}

/** What an agent's panel shows of it. Its own words are read here, for this answer, and kept nowhere. */
export async function agentDetail(name: string, from: DetailSources): Promise<AgentDetail | null> {
  const { names, sessions, digests, folders, wordsOf } = from
  if (!names.has(name)) return null
  const own = sessions
    .filter((s) => s.name === name)
    .toSorted((a, b) => RANK.indexOf(statusOf(a)) - RANK.indexOf(statusOf(b)) || a.id.localeCompare(b.id))
  const first = own[0]
  const digest = first && digests.get(first.id)
  const idle = first?.status === 'idle'
  const turn = async (t: TurnAt): Promise<Turn> => ({
    startedAt: t.startedAt,
    // Cut off, and nothing runs now.
    endedAt: t.endedAt ?? (idle ? t.lastAt : null),
    count: t.count,
    mostly: Object.entries(t.names)
      .toSorted((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([tool]) => tool),
    calls: await Promise.all(
      t.calls.toReversed().map(async ({ id, name: tool, at, end, ...line }) => ({
        id,
        name: tool,
        at,
        end: end ?? (idle || t.endedAt ? at : null),
        words: await wordsOf(first!.id, line, id).catch(() => null),
      })),
    ),
  })
  return {
    sessions: own.map((s) => {
      const place = digests.get(s.id)?.place
      return {
        id: s.id,
        status: statusOf(s),
        since: iso(s.statusSince),
        startedAt: iso(s.startedAt),
        folder: shownFolder(place?.cwd ?? s.folder, folders),
        branch: place?.branch ?? null,
        model: place?.model ?? null,
        effort: place?.effort ?? null,
      }
    }),
    reply: digest?.reply ? await wordsOf(first!.id, digest.reply, null).catch(() => null) : null,
    turns: digest ? await Promise.all((digest.turns ?? []).toReversed().map(turn)) : [],
    known: await knownOf(name, from),
  }
}

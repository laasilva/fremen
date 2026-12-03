import { basename, relative } from 'node:path'
import type { AgentDetail, Known, Reason, Status, Turn } from '../events.ts'
import { isInside, type OpenSession } from '../sessions/read.ts'
import { between, cameBack, firstLineOf, recorded, type TextOf } from './activity.ts'
import { unanswered, type Digest, type LineAt, type TurnAt } from './digest.ts'
import { oneLine } from './line.ts'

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
/** The rules read a message's first sentence only: what it opens with is what it is about. */
export const firstSentence = (text: string): string =>
  /^.*?[.!?](?=\s|$)/.exec(oneLine(text, Infinity))?.[0] ?? oneLine(text, Infinity)

/** It waits on the owner or asks something of them. A mere mention isn't that. */
export function waitsForOwner(text: string, owner: string[]): boolean {
  const name = `(?:${owner.map(escaped).join('|')})(?![\\p{L}\\p{N}])`
  const before = '(?<![\\p{L}\\p{N}])'
  const forms = [
    `${before}(?:wait(?:s|ing)? (?:for|on)|needs?|asks?|only) ${name}`,
    `${before}for ${name} to `,
    `${before}${name}['’]s (?:yes|word|answer|decision)(?![\\p{L}])`,
  ]
  return owner.length > 0 && new RegExp(forms.join('|'), 'iu').test(firstSentence(text))
}
/** It has "decision" or "decide", and a word for waiting: wait, need or pending. */
export function saysDecisionWaits(text: string): boolean {
  const s = firstSentence(text)
  return /\b(decisions?|decide)\b/i.test(s) && /\b(wait(s|ing)?|need(s|ed)?|pending)\b/i.test(s)
}

/** In the order of the tags. */
const REASONS: Reason[] = ['not delivered', 'a decision waits', 'waits for the owner', 'nothing back']
const HOUR = 3_600_000
const SILENT_AFTER = 4 * HOUR
const KEPT = 48 * HOUR

/**
 * The conversations in which the rules picked a message of the last two days: the newest picked one, with
 * the reasons of all of them. The newest first. No model reads them.
 */
async function knownOf(name: string, from: DetailSources): Promise<Known[]> {
  const { names, sessions, digests, textOf, owner, now } = from
  const all = recorded(names, sessions, digests)
  const known: Known[] = []
  for (const other of names) {
    if (other === name) continue
    const said = between(all, name, other)
    const lastSent = said.findLast((r) => r.from === name && r.m.ok)
    const picked: { r: (typeof said)[number]; text: string; reasons: Reason[] }[] = []
    for (const r of said) {
      const age = now.getTime() - Date.parse(r.m.at)
      if (age > KEPT) continue
      const text = (await textOf(r.session, r.m).catch(() => null)) ?? ''
      const silent = r === lastSent && age > SILENT_AFTER && !cameBack(all, name, other, r.m.at)
      const reasons = [
        !r.m.ok && 'not delivered',
        silent && 'nothing back',
        saysDecisionWaits(text) && 'a decision waits',
        waitsForOwner(text, owner) && 'waits for the owner',
      ].filter((w): w is Reason => w !== false)
      if (reasons.length > 0) picked.push({ r, text, reasons })
    }
    const newest = picked.at(-1)
    if (!newest) continue
    const { r, text } = newest
    known.push({
      with: other,
      at: r.m.at,
      firstLine: firstLineOf(text),
      reasons: REASONS.filter((reason) => picked.some((p) => p.reasons.includes(reason))),
      silentSince: picked.find((p) => p.reasons.includes('nothing back'))?.r.m.at ?? null,
      more: picked.length - 1,
    })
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
  const turns = (digest?.turns ?? []).filter((t) => !idle || !unanswered(t)).toReversed().slice(0, 2)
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
    turns: await Promise.all(turns.map(turn)),
    known: await knownOf(name, from),
  }
}

import type { Activities, Activity, Said, Stopped } from '../events.ts'
import type { OpenSession } from '../sessions/read.ts'
import { dayOf, type Digest, type MessageAt } from './digest.ts'
import { oneLine } from './line.ts'

export type TextOf = (sessionId: string, message: MessageAt) => Promise<string | null>

/** One message as an agent's session recorded it, with the other agent by the roster's name. */
type Recorded = { session: string; owner: string; other: string | null; m: MessageAt }

const FIRST_LINE = 160
export const firstLineOf = (text: string) => oneLine(text, FIRST_LINE)

/** Every message the followed sessions recorded, each with who it was to or from, when that is known. */
export function recorded(
  names: Set<string>,
  sessions: OpenSession[],
  digests: Map<string, Digest>,
): Recorded[] {
  const own = sessions.filter((s) => s.name !== null && names.has(s.name))
  const ownerOf = new Map(own.map((s) => [s.id, s.name!]))
  // An address can be a name, a socket named by the process id, or the desktop app's id. A process id
  // is used again, so it is a session's only from the time that session started.
  const byAddress = (m: MessageAt): string | null => {
    const pid = /\/(\d+)\.sock$/.exec(m.other)?.[1]
    const session = own.find((s) =>
      pid
        ? s.pid === Number(pid) && s.startedAt !== null && Date.parse(m.at) >= s.startedAt
        : s.desktopId === m.other,
    )
    return session?.name ?? null
  }
  // A message the receiver recorded says who got it, even when its address is gone.
  const receiver = new Map<string, string>()
  for (const [id, d] of digests)
    for (const m of d.messages)
      if (m.call === null && m.messageId && ownerOf.has(id)) receiver.set(m.messageId, ownerOf.get(id)!)

  const addressee = (m: MessageAt): string | null => {
    const name = m.other.replace(/ \[[^\]]*\]$/, '')
    if (names.has(name)) return name
    return (m.messageId && receiver.get(m.messageId)) || byAddress(m)
  }
  return [...digests].flatMap(([session, d]) => {
    const owner = ownerOf.get(session)
    if (!owner) return []
    return d.messages.map((m) => ({
      session,
      owner,
      other: m.call === null ? (names.has(m.other) ? m.other : null) : addressee(m),
      m,
    }))
  })
}

/**
 * Both ends can record one message. The sender's record is kept: it says when sending failed, and when
 * it was written. The receiver's can be a minute later.
 */
function once(all: Recorded[]): Recorded[] {
  const sent = new Set(all.filter((r) => r.m.call !== null).flatMap((r) => r.m.messageId ?? []))
  return all.filter((r) => r.m.call !== null || !r.m.messageId || !sent.has(r.m.messageId))
}

export function between(all: Recorded[], a: string, b: string): (Recorded & { from: string })[] {
  return once(all.filter((r) => (r.owner === a && r.other === b) || (r.owner === b && r.other === a)))
    .map((r) => ({ ...r, from: r.m.call === null ? r.other! : r.owner }))
    .toSorted((x, y) => x.m.at.localeCompare(y.m.at))
}

/** Whether `to` sent `name` something after a time, by either end's record. */
export const cameBack = (all: Recorded[], name: string, to: string, at: string): boolean =>
  all.some(
    (r) =>
      r.m.ok &&
      r.m.at > at &&
      (r.m.call !== null ? r.owner === to && r.other === name : r.owner === name && r.other === to),
  )

/**
 * Who an agent last wrote to. For what came back either end's record counts, so one sent before and
 * received after does too: the line then claims less.
 */
function lastWrote(all: Recorded[], name: string): Activity['lastWrote'] {
  const sent = once(all)
    .filter((r) => r.m.ok && (r.m.call !== null ? r.owner === name : r.other === name))
    .map((r) => ({ to: r.m.call !== null ? r.other : r.owner, at: r.m.at }))
    .toSorted((a, b) => a.at.localeCompare(b.at))
    .at(-1)
  if (!sent?.to) return null
  const { to, at } = sent
  return { to, at, back: cameBack(all, name, to, at) }
}

/**
 * The tools that only ask the owner, by name. Any other is added one at a time, by the designer's word.
 * What they were given stays in the record: only the name is read.
 */
export const WAITS: Record<string, Stopped['on']> = { AskUserQuestion: 'question', ExitPlanMode: 'plan' }

/**
 * A session's record ends with a call to one of them, with no end and no work after it. An answer, a new
 * message from her, or any other line of the conversation clears it. A message from another agent that
 * waits in the queue doesn't: the session still waits for her. An idle session counts too.
 */
export function stoppedIn(digest: Digest): Stopped | null {
  const call = digest.calls.at(-1)
  const on = call && WAITS[call.name]
  // The latest turn's last line of work; an older record without turns has only its last line.
  const worked = digest.turns?.at(-1)?.lastAt ?? digest.last ?? call?.at ?? ''
  if (!call || !on || call.end !== null || worked > call.at) return null
  return { on, tool: call.name, since: call.at, call: call.at }
}

/** What Claude Code says a `waiting` session is blocked on. Any other word of its, or none, is `unknown`. */
const WAITING_FOR: Record<string, Stopped['on']> = {
  'permission prompt': 'permission',
  'sandbox request': 'permission',
  'input needed': 'question',
  'dialog open': 'screen',
}

/** A helper that the session waits for can be the one that asks, and then its call isn't the one named. */
const HELPERS = new Set(['Agent', 'Task'])

/**
 * What a session is stopped on, once, from its record or from its status. The record comes first: it has
 * the tool that asks, and Claude Code can put a question to the owner as a permission. With a helper at work
 * (`helped`) no tool is named for a permission: Claude Code shows a background helper's in the session itself.
 */
export function stopOf(session: OpenSession, digest: Digest | undefined, helped = false): Stopped | null {
  const asked = digest ? stoppedIn(digest) : null
  if (asked || session.status !== 'waiting') return asked
  const on = WAITING_FOR[session.waitingFor ?? ''] ?? 'unknown'
  const since = session.statusSince === null ? null : new Date(session.statusSince).toISOString()
  if (session.waitingFor !== 'permission prompt') return { on, tool: null, since, call: null }
  // An older turn that was cut off left its calls with no end.
  const turn = digest?.turns?.at(-1)?.startedAt ?? ''
  const open = (digest?.calls ?? []).filter((c) => c.end === null && c.at >= turn)
  const names = new Set(open.map((c) => c.name))
  const tool = !helped && names.size === 1 && !HELPERS.has(open[0]!.name) ? open[0]!.name : null
  const call = tool && open.length === 1 ? open[0]!.at : null
  return { on, tool, since: since ?? call, call }
}

/**
 * The record and the status are read apart, so two looks at one stop can have another time for it. This keeps
 * the time it was first seen with, which is what makes a stop itself: a second one would be a second notice.
 */
export class Stops {
  readonly #last = new Map<string, { session: string; call: string | null; waiting: number | null; since: string | null }>()

  /** What `name` is stopped on at this look, or null. */
  same(name: string, found: { session: OpenSession; stopped: Stopped } | null): Stopped | null {
    const before = this.#last.get(name)
    if (!found) {
      this.#last.delete(name)
      return null
    }
    const { session, stopped } = found
    const waiting = session.status === 'waiting' ? session.statusSince : null
    // Another call, or a wait that began anew, is the next stop. One that this look doesn't have says nothing.
    const other = <T>(a: T | null, b: T | null) => a !== null && b !== null && a !== b
    const one = before?.session === session.id && !other(before.call, stopped.call) && !other(before.waiting, waiting)
    const since = one ? before.since : stopped.since
    this.#last.set(name, {
      session: session.id,
      call: stopped.call ?? (one ? before.call : null),
      waiting: waiting ?? (one ? before.waiting : null),
      since,
    })
    return { ...stopped, since }
  }
}

/** After every time there is. */
const LAST = '9999'

/** The longest wait first, and one with no time last. */
const byWait = (a: Stopped, b: Stopped) => (a.since ?? LAST).localeCompare(b.since ?? LAST)

/** What the page may see of each agent of the roster. */
export async function activities(
  names: Set<string>,
  sessions: OpenSession[],
  digests: Map<string, Digest>,
  textOf: TextOf,
  now = new Date(),
  stops = new Stops(),
  /** The sessions with a helper at work. */
  helped: Set<string> = new Set(),
): Promise<Activities> {
  const all = recorded(names, sessions, digests)
  const result: Activities = {}
  for (const name of names) {
    const own = sessions.filter((s) => s.name === name)
    const mine = own.flatMap((s) => digests.get(s.id) ?? [])
    const found = own.flatMap((session) => {
      const stopped = stopOf(session, digests.get(session.id), helped.has(session.id))
      return stopped ? { session, stopped } : []
    })
    const stopped = stops.same(name, found.toSorted((a, b) => byWait(a.stopped, b.stopped))[0] ?? null)
    // A session can wait before it has a record, on its first screen.
    if (mine.length === 0 && !stopped) continue
    const idle = new Set(own.filter((s) => s.status === 'idle').map((s) => s.id))
    const calls = own.flatMap((s) =>
      // A call with no end in an idle session was cut off, so it isn't running.
      (digests.get(s.id)?.calls ?? []).map((c) => (idle.has(s.id) && !c.end ? { ...c, end: c.at } : c)),
    )
    const partners = new Set(all.flatMap((r) => (r.owner === name ? (r.other ?? []) : [])))
    for (const r of all) if (r.other === name) partners.add(r.owner)
    partners.delete(name)
    const exchanges = await Promise.all(
      [...partners].map(async (other) => {
        const said = between(all, name, other)
        const last = said.at(-1)!
        return {
          with: other,
          out: last.from === name,
          at: last.m.at,
          // The file can go between the read and this.
          firstLine: firstLineOf((await textOf(last.session, last.m).catch(() => null)) ?? ''),
          failed: !last.m.ok,
          count: said.length,
        }
      }),
    )
    const hourAgo = now.getTime() - 3_600_000
    result[name] = {
      calls: calls
        .toSorted((a, b) => b.at.localeCompare(a.at))
        .slice(0, 5)
        .map(({ name, at, end }) => ({ name, at, end })),
      lastHour: mine.flatMap((d) => Object.values(d.lastHour)).filter((at) => Date.parse(at) > hourAgo).length,
      strip: [
        ...new Set(mine.filter((d) => d.day === dayOf(now)).flatMap((d) => d.strip)),
      ].toSorted((a, b) => a - b),
      exchanges: exchanges.toSorted((a, b) => b.at.localeCompare(a.at)),
      lastWrote: lastWrote(all, name),
      others: all.filter((r) => r.owner === name && r.other === null).length,
      stopped,
    } satisfies Activity
  }
  return result
}

/** The messages between two agents of the roster, in full and in order. */
export async function conversation(
  names: Set<string>,
  sessions: OpenSession[],
  digests: Map<string, Digest>,
  textOf: TextOf,
  a: string,
  b: string,
): Promise<Said[]> {
  if (!names.has(a) || !names.has(b) || a === b) return []
  const said = between(recorded(names, sessions, digests), a, b)
  return Promise.all(
    said.map(async (r) => ({
      from: r.from,
      at: r.m.at,
      text: (await textOf(r.session, r.m)) ?? '',
      failed: !r.m.ok,
    })),
  )
}

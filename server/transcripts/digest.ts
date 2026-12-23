import type { Fact, Tokens, Usage } from './line.ts'

/** Where a message between agents is in its transcript. Its text stays there and is read on demand. */
export type MessageAt = {
  /** The call that sent it, or null for one received. */
  call: string | null
  /** The address it was sent to, or the sender's name. */
  other: string
  at: string
  position: number
  length: number
  ok: boolean
  messageId: string | null
}

export type Call = { id: string; name: string; at: string; end: string | null }

/** Where a line is, for the words that are read from it on demand and kept nowhere. */
export type LineAt = { position: number; length: number }

export type TurnAt = {
  startedAt: string
  endedAt: string | null
  lastAt: string
  /** How many tool calls it made, and of each tool. `calls` has the last of them. */
  count: number
  names: Record<string, number>
  calls: (Call & LineAt)[]
}

/**
 * What has been read of one transcript: how far, and what it added up to. It holds tool names, and
 * each message's address or its sender's recorded name, but no message's text.
 */
export type Digest = {
  offset: number
  /** The latest moment a line recorded. A record from before this was read has none. */
  last?: string | null
  calls: Call[]
  pending: Record<string, { name: string; at: string }>
  /** The last two turns, the latest last, and one more because the latest may stay unanswered. This and the two after are missing in an older record. */
  turns?: TurnAt[]
  /** The line of the last reply that ended a turn. */
  reply?: (LineAt & { at: string }) | null
  /** The folder is a full path, and stays in the record and on the server. */
  place?: { cwd: string; branch: string | null; model: string | null; effort: string | null } | null
  /** When each call of the hour before the last one was made, by its id. */
  lastHour: Record<string, string>
  /** The five-minute parts of the day something happened in, counted from local midnight. */
  day: string
  strip: number[]
  messages: MessageAt[]
  /** Tokens by day, then by model, for the last week. */
  usage: Record<string, Record<string, Tokens>>
  /** How much the session's last answer read: its context now. */
  context: number
}

export const emptyDigest = (): Digest => ({
  offset: 0,
  last: null,
  turns: [],
  reply: null,
  place: null,
  calls: [],
  pending: {},
  lastHour: {},
  day: '',
  strip: [],
  messages: [],
  usage: {},
  context: 0,
})

const LAST_CALLS = 5
const TURN_CALLS = 100
const HOUR = 3_600_000
const PART = 5 * 60_000

const two = (n: number) => String(n).padStart(2, '0')

/** A day where the hub runs, as 2030-01-02, so that days sort as text. */
export const dayOf = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`

/** The last seven days, today last. */
export const weekTo = (now: Date) =>
  [6, 5, 4, 3, 2, 1, 0].map((n) => dayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n)))

/** Marks the parts of the day between two times, so a long call fills the strip. */
function mark(digest: Digest, from: string, to: string): void {
  const end = new Date(to)
  const midnight = new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime()
  // A resumed session's file can repeat older lines.
  if (dayOf(end) < digest.day) return
  if (digest.day !== dayOf(end)) {
    digest.day = dayOf(end)
    digest.strip = []
  }
  const first = Math.max(0, Math.floor((Date.parse(from) - midnight) / PART))
  const parts = new Set(digest.strip)
  for (let p = first; p <= Math.floor((end.getTime() - midnight) / PART); p++) parts.add(p)
  digest.strip = [...parts].toSorted((a, b) => a - b)
}

/** Adds a message, unless it is an older line repeated. */
function addMessage(digest: Digest, m: MessageAt): void {
  const known = digest.messages.some((o) =>
    m.call !== null || m.messageId !== null
      ? o.call === m.call && (m.call !== null || o.messageId === m.messageId)
      : o.call === null && o.other === m.other && o.at === m.at,
  )
  if (!known) digest.messages.push(m)
}

/** It has no call and no end. While the agent works, the answer may still come. */
export const unanswered = (turn: TurnAt) => turn.count === 0 && turn.endedAt === null

/** Adds what a line says of its turn. A repeated older line is before the turn's start, and adds nothing. */
function addToTurn(digest: Digest, f: Fact, line: LineAt): void {
  const turns = (digest.turns ??= [])
  const turn = turns.at(-1)
  if (f.kind === 'turn' && f.at > (turn?.startedAt ?? '')) {
    // Nothing was done on it, such as a command of Claude Code's own, so it was no turn.
    if (turn && unanswered(turn)) turns.pop()
    // One that was cut off has no end of its own.
    else if (turn) turn.endedAt ??= turn.lastAt
    turns.push({ startedAt: f.at, endedAt: null, lastAt: f.at, count: 0, names: {}, calls: [] })
    digest.turns = turns.slice(-3)
  }
  if (f.kind === 'end') {
    const call = turns.flatMap((t) => t.calls).find((c) => c.id === f.id && !c.end)
    if (call) call.end = f.at
  }
  if (!turn || !('at' in f) || f.at < turn.startedAt) return
  if (f.kind === 'active' && f.at > turn.lastAt) turn.lastAt = f.at
  if (f.kind === 'ended') turn.endedAt = f.at
  if (f.kind === 'call' && !turn.calls.some((c) => c.id === f.id)) {
    turn.endedAt = null
    turn.count++
    turn.names[f.name] = (turn.names[f.name] ?? 0) + 1
    turn.calls = [...turn.calls, { id: f.id, name: f.name, at: f.at, end: null, ...line }].slice(-TURN_CALLS)
  }
}

/** Of a helper, only which of its calls have no end yet. */
export function addOpen(digest: Digest, facts: Fact[]): void {
  for (const f of facts)
    if (f.kind === 'call') digest.pending[f.id] = { name: f.name, at: f.at }
    else if (f.kind === 'end') delete digest.pending[f.id]
}

/** Adds one line's facts. `position` and `length` say where the line is, for its messages. */
export function add(digest: Digest, facts: Fact[], position: number, length: number): void {
  for (const f of facts) {
    const newest = 'at' in f && f.at >= (digest.last ?? '')
    if (newest) digest.last = f.at
    addToTurn(digest, f, { position, length })
    if (newest && f.kind === 'reply') digest.reply = { at: f.at, position, length }
    if (newest && f.kind === 'place')
      digest.place = { model: null, effort: null, ...digest.place, cwd: f.cwd, branch: f.branch }
    if (newest && f.kind === 'model' && digest.place)
      digest.place = { ...digest.place, model: f.model, effort: f.effort }
    if (f.kind === 'active') mark(digest, f.at, f.at)
    if (f.kind === 'call') {
      digest.pending[f.id] = { name: f.name, at: f.at }
      // The file can repeat an older line, so the last calls are the latest by time, each once.
      if (!digest.calls.some((c) => c.id === f.id))
        digest.calls = [...digest.calls, { id: f.id, name: f.name, at: f.at, end: null }]
          .toSorted((a, b) => a.at.localeCompare(b.at))
          .slice(-LAST_CALLS)
      digest.lastHour[f.id] = f.at
      for (const [id, at] of Object.entries(digest.lastHour))
        if (Date.parse(f.at) - Date.parse(at) >= HOUR) delete digest.lastHour[id]
    }
    if (f.kind === 'end') {
      const call = digest.pending[f.id]
      if (!call) continue
      delete digest.pending[f.id]
      mark(digest, call.at, f.at)
      const shown = digest.calls.find((c) => c.id === f.id && !c.end)
      if (shown) shown.end = f.at
    }
    if (f.kind === 'sent')
      addMessage(digest, {
        call: f.id,
        other: f.to,
        at: f.at,
        position,
        length,
        ok: true,
        messageId: null,
      })
    if (f.kind === 'delivery') {
      const message = digest.messages.find((m) => m.call === f.id)
      if (message) Object.assign(message, { ok: f.ok, messageId: f.messageId })
    }
    if (f.kind === 'received')
      addMessage(digest, {
        call: null,
        other: f.from,
        at: f.at,
        position,
        length,
        ok: true,
        messageId: f.messageId,
      })
  }
}

/** The latest moment a digest knows of, or null. */
export const lastOf = ({ last, calls, messages }: Digest): string | null =>
  [last, ...calls.flatMap((c) => [c.at, c.end]), ...messages.map((m) => m.at)]
    .filter((at) => typeof at === 'string')
    .toSorted()
    .at(-1) ?? null

/** Adds an answer's tokens to its day. The caller has made sure the answer is counted once. */
export function addUsage(digest: Digest, { at, model, tokens }: Usage): void {
  const models = (digest.usage[dayOf(new Date(at))] ??= {})
  const before = models[model] ?? [0, 0, 0, 0, 0]
  models[model] = before.map((n, i) => n + tokens[i]!) as Tokens
}

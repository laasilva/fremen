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

export type Call = { name: string; at: string; end: string | null }

/** What has been read of one transcript: how far, and what it added up to. It holds no text. */
export type Digest = {
  offset: number
  calls: Call[]
  pending: Record<string, { name: string; at: string }>
  lastHour: string[]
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
  calls: [],
  pending: {},
  lastHour: [],
  day: '',
  strip: [],
  messages: [],
  usage: {},
  context: 0,
})

const LAST_CALLS = 5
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

/** Adds one line's facts. `position` and `length` say where the line is, for its messages. */
export function add(digest: Digest, facts: Fact[], position: number, length: number): void {
  for (const f of facts) {
    if (f.kind === 'active') mark(digest, f.at, f.at)
    if (f.kind === 'call') {
      digest.pending[f.id] = { name: f.name, at: f.at }
      digest.calls = [...digest.calls, { name: f.name, at: f.at, end: null }].slice(-LAST_CALLS)
      digest.lastHour = [...digest.lastHour, f.at].filter(
        (at) => Date.parse(f.at) - Date.parse(at) < HOUR,
      )
    }
    if (f.kind === 'end') {
      const call = digest.pending[f.id]
      if (!call) continue
      delete digest.pending[f.id]
      mark(digest, call.at, f.at)
      const shown = digest.calls.find((c) => c.at === call.at && c.name === call.name && !c.end)
      if (shown) shown.end = f.at
    }
    if (f.kind === 'sent')
      digest.messages.push({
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
      digest.messages.push({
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

/** Adds an answer's tokens to its day. The caller has made sure the answer is counted once. */
export function addUsage(digest: Digest, { at, model, tokens }: Usage): void {
  const models = (digest.usage[dayOf(new Date(at))] ??= {})
  const before = models[model] ?? [0, 0, 0, 0, 0]
  models[model] = before.map((n, i) => n + tokens[i]!) as Tokens
}

/**
 * Claude Code's transcript is undocumented, so this is the one module that knows its shape.
 *
 * A line holds prompts, tool input, tool output and the model's text. Nothing of that leaves this
 * file: `factsOf` returns names, ids and times, and `messageText` returns the text of a message one
 * agent sent another, and nothing else.
 */

/** What one line adds. Every `at` is an ISO time as recorded. */
export type Fact =
  | { kind: 'active'; at: string }
  | { kind: 'call'; id: string; name: string; at: string }
  | { kind: 'end'; id: string; at: string }
  | { kind: 'sent'; id: string; to: string; at: string }
  | { kind: 'delivery'; id: string; ok: boolean; messageId: string | null }
  | { kind: 'received'; from: string; messageId: string | null; at: string }

type Block = {
  type?: string
  id?: string
  name?: string
  tool_use_id?: string
  input?: Record<string, unknown>
  content?: unknown
  is_error?: unknown
}
type Origin = {
  kind?: string
  name?: string
  msg_id?: string
  body?: string
  handback?: unknown
  senderTaskId?: unknown
}
type Line = {
  type?: string
  timestamp?: string
  isSidechain?: boolean
  message?: { content?: unknown }
  origin?: Origin
  attachment?: { type?: string; origin?: Origin }
}

const text = (v: unknown) => (typeof v === 'string' ? v : null)
const blocksOf = (line: Line): Block[] =>
  Array.isArray(line.message?.content) ? (line.message.content as Block[]) : []

/** Most lines are records of requests. They start with their type, and are skipped unread. */
const OTHER = Buffer.from('{"type":"')
export function isTurn(line: Buffer): boolean {
  if (!line.subarray(0, OTHER.length).equals(OTHER)) return true
  const type = line.subarray(OTHER.length, OTHER.length + 11).toString('latin1')
  return ['user"', 'assistant"', 'attachment"'].some((t) => type.startsWith(t))
}

function parse(line: Buffer): Line | null {
  try {
    const value = JSON.parse(line.toString('utf8'))
    return typeof value === 'object' && value !== null ? value : null
  } catch {
    return null
  }
}

/**
 * Who sent the message a line holds, when another agent did. One that arrives while the agent works is
 * an attachment. A helper's report comes the same way, and is the model's own text, so it is none.
 */
function peerOf(line: Line): Origin | null {
  const queued = line.type === 'attachment' && line.attachment?.type === 'queued_command'
  const origin = line.type === 'user' ? line.origin : queued ? line.attachment?.origin : undefined
  if (origin?.kind !== 'peer' || origin.handback || origin.senderTaskId) return null
  return text(origin.body) === null ? null : origin
}

/** What a tool that sent a message answered: whether it went, and the id it was given. */
function deliveryOf(block: Block): { ok: boolean; messageId: string | null } {
  const answer = JSON.stringify(block.content ?? '')
  return {
    ok: block.is_error !== true && !/\\*"success\\*":\s*false/.test(answer),
    messageId: /(?:msg_id|message_id)\\*"?:\s*\\*"?([0-9a-f-]{36})/.exec(answer)?.[1] ?? null,
  }
}

export function factsOf(raw: Buffer): Fact[] {
  const line = parse(raw)
  const at = line?.timestamp
  if (!line || !at || line.isSidechain) return []
  const peer = peerOf(line)
  const received: Fact[] = peer
    ? [{ kind: 'received', from: text(peer.name) ?? '', messageId: text(peer.msg_id), at }]
    : []
  // A message that arrives isn't work.
  if (line.type !== 'user' && line.type !== 'assistant') return received
  const facts: Fact[] = [{ kind: 'active', at }]
  for (const b of blocksOf(line)) {
    if (line.type === 'assistant' && b.type === 'tool_use' && b.id && b.name) {
      facts.push({ kind: 'call', id: b.id, name: b.name, at })
      const to = text(b.input?.to)
      if (b.name === 'SendMessage' && to && text(b.input?.message))
        facts.push({ kind: 'sent', id: b.id, to, at })
    }
    if (line.type === 'user' && b.type === 'tool_result' && b.tool_use_id) {
      facts.push({ kind: 'end', id: b.tool_use_id, at })
      facts.push({ kind: 'delivery', id: b.tool_use_id, ...deliveryOf(b) })
    }
  }
  return [...facts, ...received]
}

/** The text of the message that a `sent` (by its call's id) or a `received` line holds. */
export function messageText(raw: Buffer, sentCall: string | null): string | null {
  const line = parse(raw)
  if (!line) return null
  if (sentCall === null) return text(peerOf(line)?.body)
  const block = blocksOf(line).find((b) => b.id === sentCall && b.name === 'SendMessage')
  return text(block?.input?.message)
}

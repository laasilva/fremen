/**
 * Claude Code's transcript is undocumented, so this is the one module that knows its shape.
 *
 * A line holds prompts, tool input, tool output and the model's text. Nothing of that leaves this
 * file but three things: `factsOf` returns names, ids, times, and where the session worked and on what
 * model; `messageText` the text of a message one agent sent another; and `ownWords` one line of the
 * agent's own, which the owner allowed for the panel.
 */

/** What one line adds. Every `at` is an ISO time as recorded. */
export type Fact =
  | { kind: 'active'; at: string }
  | { kind: 'call'; id: string; name: string; at: string }
  | { kind: 'end'; id: string; at: string }
  | { kind: 'sent'; id: string; to: string; at: string }
  | { kind: 'delivery'; id: string; ok: boolean; messageId: string | null }
  | { kind: 'received'; from: string; messageId: string | null; at: string }
  /** Where the session worked. `cwd` is a full path, which stays on the server. */
  | { kind: 'place'; cwd: string; branch: string | null; at: string }
  | { kind: 'model'; model: string; effort: string | null; at: string }
  /** Something to answer began a turn, and an answer with no tool call ended it. */
  | { kind: 'turn'; at: string }
  | { kind: 'ended'; at: string }
  /** The line holds the text of the answer that ended a turn. */
  | { kind: 'reply'; at: string }

/** What one answer of the model used. Its line is repeated for each part of the answer, with one id. */
export type Usage = { id: string; at: string; model: string; tokens: Tokens; aside: boolean }

/** Tokens by what they cost: input, written to the cache for 5 minutes and for an hour, read, output. */
export type Tokens = [input: number, write5m: number, write1h: number, read: number, output: number]

type Block = {
  type?: string
  id?: string
  name?: string
  tool_use_id?: string
  input?: Record<string, unknown>
  content?: unknown
  text?: unknown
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
export type Line = {
  type?: string
  timestamp?: string
  isSidechain?: boolean
  isMeta?: boolean
  isCompactSummary?: boolean
  cwd?: unknown
  gitBranch?: unknown
  requestedModel?: unknown
  effort?: unknown
  message?: {
    content?: unknown
    id?: string
    model?: string
    usage?: Record<string, unknown>
    stop_reason?: unknown
  }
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

export function parse(line: Buffer): Line | null {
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

const firstText = (line: Line) =>
  text(line.message?.content) ?? text(blocksOf(line).find((b) => b.type === 'text')?.text) ?? ''

/** Claude Code's own lines, written as if a person had: what a command of its own printed, and an interruption. */
const PRINTED = /^\s*<(local-command|bash)-/
const INTERRUPTED = /^\s*\[Request interrupted by user/

/** What a person, another agent or a notice gave the session to answer. A tool's result isn't that. */
const beginsTurn = (line: Line) =>
  line.type === 'user' &&
  !PRINTED.test(firstText(line)) &&
  !INTERRUPTED.test(firstText(line)) &&
  !line.isCompactSummary &&
  (line.origin?.kind !== undefined || !line.isMeta) &&
  !blocksOf(line).some((b) => b.type === 'tool_result')

const endsTurn = (line: Line) =>
  line.type === 'assistant'
    ? line.message?.stop_reason === 'end_turn' || line.message?.stop_reason === 'stop_sequence'
    : line.type === 'user' && INTERRUPTED.test(firstText(line))

/** Claude Code writes answers of its own, such as an error, under a name in angle brackets. No model made those. */
const isNotice = (line: Line) => line.message?.model?.startsWith('<') === true

/** The agent's, and only one that ended its turn. */
const replyOf = (line: Line): string | null =>
  line.type === 'assistant' && endsTurn(line) && !isNotice(line) ? text(blocksOf(line).find((b) => b.type === 'text')?.text) : null

export function factsOf(line: Line | null): Fact[] {
  const at = line?.timestamp
  if (!line || !at || line.isSidechain) return []
  const peer = peerOf(line)
  const received: Fact[] = peer
    ? [{ kind: 'received', from: text(peer.name) ?? '', messageId: text(peer.msg_id), at }]
    : []
  // A message that arrives isn't work.
  if (line.type !== 'user' && line.type !== 'assistant') return received
  const facts: Fact[] = []
  if (beginsTurn(line)) facts.push({ kind: 'turn', at })
  facts.push({ kind: 'active', at })
  const cwd = text(line.cwd)
  const model = text(line.requestedModel)
  if (cwd) facts.push({ kind: 'place', cwd, branch: text(line.gitBranch) || null, at })
  if (model) facts.push({ kind: 'model', model, effort: text(line.effort), at })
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
  if (replyOf(line) !== null) facts.push({ kind: 'reply', at })
  if (endsTurn(line)) facts.push({ kind: 'ended', at })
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

const OWN_WORDS = 140
/** One line, of a fixed length at most. */
export function oneLine(words: string, most: number): string {
  const line = words.split('\n').find((l) => l.trim() !== '')?.trim() ?? ''
  return line.length > most ? `${line.slice(0, most - 1)}…` : line
}

/**
 * The agent's own words, one line of them: its description of a command, by the call's id, or with none
 * the first line of the reply that ended a turn. Never the command, another tool's input, or more of a reply.
 */
export function ownWords(raw: Buffer, call: string | null): string | null {
  const line = parse(raw)
  if (!line || line.isSidechain) return null
  const words =
    call === null
      ? replyOf(line)
      : text(blocksOf(line).find((b) => b.id === call && b.name === 'Bash')?.input?.description)
  return words ? oneLine(words, OWN_WORDS) || null : null
}

const count = (v: unknown) => (typeof v === 'number' && v > 0 ? v : 0)

/** The tokens an answer used, as the API counted them. `aside` is a helper's, not the session's own. */
export function usageOf(line: Line | null): Usage | null {
  const { id, model, usage } = line?.message ?? {}
  if (line?.type !== 'assistant' || !line.timestamp || !id || !usage) return null
  if (!model || isNotice(line)) return null
  const written = (usage.cache_creation ?? {}) as Record<string, unknown>
  const hour = count(written.ephemeral_1h_input_tokens)
  return {
    id,
    at: line.timestamp,
    // Fast mode has prices of its own, so it counts as a model of its own.
    model: usage.speed === 'fast' ? `${model}-fast` : model,
    tokens: [
      count(usage.input_tokens),
      Math.max(0, count(usage.cache_creation_input_tokens) - hour),
      hour,
      count(usage.cache_read_input_tokens),
      count(usage.output_tokens),
    ],
    aside: line.isSidechain === true,
  }
}

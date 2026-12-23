import { mkdir, open, readdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { addOpen, add, addUsage, dayOf, emptyDigest, lastOf, weekTo, type Digest, type LineAt, type MessageAt } from './digest.ts'
import { factsOf, isTurn, messageText, ownWords, parse, usageOf } from './line.ts'

const CHUNK = 4 * 1024 * 1024
const NEWLINE = 10

/** The answers already counted, with their day. A resumed session's file repeats another's answers. */
export type Counted = Record<string, string>

/**
 * Reads what was added since `digest.offset`. An unfinished last line waits for the next read. Of a
 * helper's transcript only the tokens are taken.
 */
export async function readOn(
  path: string,
  digest: Digest,
  counted: Counted,
  helper = false,
): Promise<Digest> {
  const file = await open(path, 'r')
  try {
    const { size } = await file.stat()
    // A file shorter than what was read is another file under the same name. The tokens were spent, and
    // `counted` has their answers, so they stay.
    const next = size < digest.offset ? { ...emptyDigest(), usage: digest.usage } : digest
    let rest: Buffer = Buffer.alloc(0)
    let at = next.offset
    while (at < size) {
      const chunk = Buffer.alloc(Math.min(CHUNK, size - at))
      const { bytesRead } = await file.read(chunk, 0, chunk.length, at)
      if (bytesRead === 0) break
      at += bytesRead
      const data = Buffer.concat([rest, chunk.subarray(0, bytesRead)])
      let from = 0
      for (let to = data.indexOf(NEWLINE); to >= 0; to = data.indexOf(NEWLINE, from)) {
        const line = data.subarray(from, to)
        if (isTurn(line)) {
          const turn = parse(line)
          // Each line of a helper's own record is marked as aside.
          if (helper) addOpen(next, factsOf(turn && { ...turn, isSidechain: false }))
          else add(next, factsOf(turn), next.offset, line.length)
          const usage = usageOf(turn)
          if (usage && !helper && !usage.aside)
            next.context = usage.tokens.slice(0, 4).reduce((a, b) => a + b, 0)
          if (usage && !(usage.id in counted)) {
            counted[usage.id] = dayOf(new Date(usage.at))
            addUsage(next, usage)
          }
        }
        next.offset += line.length + 1
        from = to + 1
      }
      rest = data.subarray(from)
    }
    return next
  } finally {
    await file.close()
  }
}

/** A session's transcript, in whichever project folder it is. The id is a file name, so it is checked. */
async function find(folder: string, sessionId: string): Promise<string | null> {
  if (!/^[\w-]+$/.test(sessionId)) return null
  const projects = join(folder, 'projects')
  for (const project of await readdir(projects)) {
    const path = join(projects, project, `${sessionId}.jsonl`)
    const file = await open(path, 'r').catch(() => null)
    if (!file) continue
    await file.close()
    return path
  }
  return null
}

/** The transcripts of the helpers a session started, beside its own. */
async function helpersOf(path: string): Promise<string[]> {
  const folder = join(path.replace(/\.jsonl$/, ''), 'subagents')
  const names = await readdir(folder).catch(() => [])
  return names.filter((n) => n.endsWith('.jsonl')).map((n) => join(folder, n))
}

/** `owner` is the roster's agent it belongs to. Its tokens still count after the session closes. */
type Followed = {
  /** Null when the file couldn't be read there, and is looked for again. */
  path: string | null
  owner: string | null
  digest: Digest
  helpers: Record<string, Digest>
  /** Its last change of status, and when the hub last saw it open. An older record has neither. */
  since?: string | null
  seen?: string | null
}
type Saved = { version: 3; sessions: Record<string, Followed>; counted: Counted }

const SAVE_EVERY_MS = 10_000

/** Follows the transcripts of the sessions it is given, and of no other. */
export class Transcripts {
  readonly #folder: string
  readonly #record: string
  #known: Saved | null = null
  #saved = ''
  #savedAt = 0
  /** When each open session was last seen. It changes all the time, so it is written when one closes. */
  readonly #open = new Map<string, Date>()

  /** `record` is the hub's own local file. It holds what `Digest` does, for each session. */
  constructor(folder: string, record: string) {
    this.#folder = folder
    this.#record = record
  }

  async read(
    sessions: { id: string; owner: string | null; since?: number | null }[],
    now = new Date(),
    /** When the list they come from was read, which is when they were seen open. */
    listed = now,
  ): Promise<Map<string, Digest>> {
    const known = (this.#known ??= await this.#load())
    const read = new Map<string, Digest>()
    this.#closed(known, new Set(sessions.map((s) => s.id)))
    for (const { id, owner, since } of sessions) {
      this.#open.set(id, listed)
      const before = known.sessions[id]
      const path = before?.path ?? (await find(this.#folder, id))
      if (!path) continue
      const digest = before?.digest ?? emptyDigest()
      const helpers = before?.helpers ?? {}
      const followed: Followed = (known.sessions[id] = {
        path,
        owner,
        digest,
        helpers,
        since: since ? new Date(since).toISOString() : (before?.since ?? null),
        seen: before?.seen ?? null,
      })
      try {
        followed.digest = await readOn(path, digest, known.counted)
        read.set(id, followed.digest)
      } catch {
        // One that can't be read, such as a deleted one, doesn't stop the others. Its tokens still count.
        followed.path = null
        continue
      }
      for (const h of await helpersOf(path)) {
        const helper = (helpers[h] ??= emptyDigest())
        helpers[h] = await readOn(h, helper, known.counted, true).catch(() => helper)
      }
    }
    this.#forget(known, weekTo(now)[0]!)
    if (now.getTime() - this.#savedAt >= SAVE_EVERY_MS) await this.save(now)
    return read
  }

  /** The sessions with a helper whose record ends in the middle of a call, one that was cut off included. */
  helped(): Set<string> {
    const at = (h: Digest) => Object.keys(h.pending).length > 0
    return new Set(Object.entries(this.#known?.sessions ?? {}).flatMap(([id, { helpers }]) => (Object.values(helpers).some(at) ? id : [])))
  }

  /** Keeps when the hub last saw the sessions that are open no more. */
  #closed(known: Saved, still: Set<string>): void {
    for (const [id, seen] of this.#open) {
      if (still.has(id)) continue
      this.#open.delete(id)
      const followed = known.sessions[id]
      if (followed) followed.seen = seen.toISOString()
    }
  }

  /**
   * When each agent of the roster was last known to be open: the latest of what its sessions recorded,
   * their last change of status, and when the hub last saw one.
   */
  lastOpen(): Map<string, string> {
    const latest = new Map<string, string>()
    for (const [id, { owner, digest, since, seen }] of Object.entries(this.#known?.sessions ?? {}))
      // The list and the transcripts are read apart, so a closed one can still be in memory only.
      for (const at of [lastOf(digest), since, seen, this.#open.get(id)?.toISOString()])
        if (owner && at && at > (latest.get(owner) ?? '')) latest.set(owner, at)
    return latest
  }

  /** The hub stops. The sessions still open were last seen now. */
  async stop(): Promise<void> {
    if (this.#known) this.#closed(this.#known, new Set())
    await this.save()
  }

  /** Every transcript's tokens, with whose they are, a closed session's that was followed included. */
  used(): { owner: string | null; usage: Digest['usage'] }[] {
    return Object.values(this.#known?.sessions ?? {}).flatMap(({ owner, digest, helpers }) =>
      [digest, ...Object.values(helpers)].map((d) => ({ owner, usage: d.usage })),
    )
  }

  /** The text of one message, read again from where it is. */
  async text(sessionId: string, m: MessageAt): Promise<string | null> {
    const line = await this.#line(sessionId, m)
    return line && messageText(line, m.call)
  }

  /** One line of the agent's own words, read again from where it is, and kept nowhere. */
  async words(sessionId: string, at: LineAt, call: string | null): Promise<string | null> {
    const line = await this.#line(sessionId, at)
    return line && ownWords(line, call)
  }

  async #line(sessionId: string, at: LineAt): Promise<Buffer | null> {
    const path = this.#known?.sessions[sessionId]?.path
    if (!path) return null
    const file = await open(path, 'r')
    try {
      const line = Buffer.alloc(at.length)
      await file.read(line, 0, at.length, at.position)
      return line
    } finally {
      await file.close()
    }
  }

  /** Only the last week is shown, so nothing older is kept. */
  #forget(known: Saved, first: string): void {
    for (const [id, day] of Object.entries(known.counted)) if (day < first) delete known.counted[id]
    for (const { digest, helpers } of Object.values(known.sessions))
      for (const d of [digest, ...Object.values(helpers)])
        for (const day of Object.keys(d.usage)) if (day < first) delete d.usage[day]
  }

  async #load(): Promise<Saved> {
    try {
      const saved = JSON.parse(await readFile(this.#record, 'utf8'))
      if (saved?.version === 3) return saved
    } catch {
      // There is none yet, or it was cut off. The transcripts are read again from the start.
    }
    return { version: 3, sessions: {}, counted: {} }
  }

  async save(now = new Date()): Promise<void> {
    if (!this.#known) return
    this.#savedAt = now.getTime()
    const text = JSON.stringify(this.#known)
    if (text === this.#saved) return
    await mkdir(dirname(this.#record), { recursive: true })
    await writeFile(`${this.#record}.new`, text, { mode: 0o600 })
    await rename(`${this.#record}.new`, this.#record)
    this.#saved = text
  }
}

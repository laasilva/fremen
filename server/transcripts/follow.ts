import { mkdir, open, readdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { add, emptyDigest, type Digest, type MessageAt } from './digest.ts'
import { factsOf, isTurn, messageText } from './line.ts'

const CHUNK = 4 * 1024 * 1024
const NEWLINE = 10

/** Reads what was added since `digest.offset`. An unfinished last line waits for the next read. */
export async function readOn(path: string, digest: Digest): Promise<Digest> {
  const file = await open(path, 'r')
  try {
    const { size } = await file.stat()
    // A file shorter than what was read is another file under the same name.
    const next = size < digest.offset ? emptyDigest() : digest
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
        if (isTurn(line)) add(next, factsOf(line), next.offset, line.length)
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

/** `path` is null when the file couldn't be read there, and is looked for again. */
type Saved = Record<string, { path: string | null; digest: Digest }>

/** Follows the transcripts of the sessions it is given, and of no other. */
export class Transcripts {
  readonly #folder: string
  readonly #record: string
  #known: Saved | null = null
  #saved = ''

  /** `record` is the hub's own local file. It holds what `Digest` does, for each session. */
  constructor(folder: string, record: string) {
    this.#folder = folder
    this.#record = record
  }

  async read(sessionIds: string[]): Promise<Map<string, Digest>> {
    const known = (this.#known ??= await this.#load())
    const read = new Map<string, Digest>()
    for (const id of sessionIds) {
      const path = known[id]?.path ?? (await find(this.#folder, id))
      if (!path) continue
      const before = known[id]?.digest ?? emptyDigest()
      try {
        const digest = await readOn(path, before)
        known[id] = { path, digest }
        read.set(id, digest)
      } catch {
        // One that can't be read, such as a deleted one, doesn't stop the others.
        known[id] = { path: null, digest: before }
      }
    }
    await this.#save(known)
    return read
  }

  /** The text of one message, read again from where it is. */
  async text(sessionId: string, m: MessageAt): Promise<string | null> {
    const path = this.#known?.[sessionId]?.path
    if (!path) return null
    const file = await open(path, 'r')
    try {
      const line = Buffer.alloc(m.length)
      await file.read(line, 0, m.length, m.position)
      return messageText(line, m.call)
    } finally {
      await file.close()
    }
  }

  async #load(): Promise<Saved> {
    try {
      const saved = JSON.parse(await readFile(this.#record, 'utf8'))
      return saved?.version === 2 ? saved.sessions : {}
    } catch {
      return {}
    }
  }

  async #save(sessions: Saved): Promise<void> {
    const text = JSON.stringify({ version: 2, sessions })
    if (text === this.#saved) return
    await mkdir(dirname(this.#record), { recursive: true })
    await writeFile(`${this.#record}.new`, text, { mode: 0o600 })
    await rename(`${this.#record}.new`, this.#record)
    this.#saved = text
  }
}

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { closeSync, openSync, readFileSync, renameSync, rmSync, writeSync } from 'node:fs'
import { join } from 'node:path'
import { SignInError, wrongWith } from './folder.ts'

/** A browser that signed in. Only its token's hash is kept: the file gives no token that works. */
export type Browser = { hash: Buffer; made: string; used: string }

/** A browser not used for this long is forgotten. */
export const UNUSED_MS = 30 * 24 * 3600_000
/** "Last used" is written at most this often: kept in memory between, so a request costs no write. */
export const WRITE_EVERY_MS = 3600_000

const FILE = 'sessions'
const VERSION = 'fremen-sessions 1'
const FORGET = 'Run ./fremen.sh forget all to start with no browser signed in.'

export const hashOf = (token: string) => createHash('sha256').update(token).digest()

/**
 * The browsers that signed in, held in memory by the hub, which is the only writer of their file.
 * A token is 256 random bits, so one SHA-256 without a salt is enough to keep it.
 */
export class Sessions {
  #browsers: Browser[]
  #wrote: number
  #changed = false
  /** What each browser has open now, as the way to end it. */
  readonly #open = new Map<Browser, Set<() => void>>()
  readonly folder: string
  readonly now: () => number

  private constructor(folder: string, browsers: Browser[], now: () => number) {
    this.folder = folder
    this.#browsers = browsers
    this.now = now
    this.#wrote = now()
  }

  /** Reads the file, or starts empty without one. A file it can't read stops the hub: it never makes a new one by itself. */
  static load(folder: string, now: () => number = Date.now): Sessions {
    const path = join(folder, FILE)
    const wrong = wrongWith(path, 'file')
    if (wrong) throw new SignInError(`${wrong} ${FORGET}`)
    let text: string | null
    try {
      text = readFileSync(path, 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
        throw new SignInError(`The sign-in file ${path} can't be read. ${FORGET}`)
      text = null
    }
    const sessions = new Sessions(folder, text === null ? [] : parse(text, path), now)
    sessions.expire()
    return sessions
  }

  /** Starts with no browser and writes that, for "forget all" when the file can't be read. */
  static empty(folder: string, now: () => number = Date.now): Sessions {
    const sessions = new Sessions(folder, [], now)
    sessions.save()
    return sessions
  }

  /** A new browser's token. It is given once, and only its hash stays. */
  make(): string {
    const token = randomBytes(32).toString('base64url')
    const at = new Date(this.now()).toISOString()
    this.#browsers.push({ hash: hashOf(token), made: at, used: at })
    this.save()
    return token
  }

  /** Whether a token is a browser's that is signed in. It marks it used, in memory. */
  check(token: string | null): boolean {
    return this.#find(token) !== null
  }

  /**
   * `check`, for a request whose answer can outlast it. `end` is called once if the browser is forgotten or
   * runs out before the answer is over. Gives what to call when it is over, or null when the token is no browser's.
   */
  hold(token: string | null, end: () => void): (() => void) | null {
    const browser = this.#find(token)
    if (!browser) return null
    const open = this.#open.get(browser) ?? new Set()
    this.#open.set(browser, open.add(end))
    return () => {
      open.delete(end)
      if (open.size === 0 && this.#open.get(browser) === open) this.#open.delete(browser)
    }
  }

  #find(token: string | null): Browser | null {
    if (!token) return null
    const hash = hashOf(token)
    // Every hash is compared, in the same time, so the answer's time says nothing.
    let found: Browser | null = null
    for (const b of this.#browsers) if (timingSafeEqual(b.hash, hash)) found = b
    if (!found) return null
    if (this.now() - UNUSED_MS > Date.parse(found.used)) return null
    found.used = new Date(this.now()).toISOString()
    this.#changed = true
    return found
  }

  /** The browsers, numbered from 1, with times only. */
  list(): { n: number; made: string; used: string }[] {
    return this.#browsers.map((b, i) => ({ n: i + 1, made: b.made, used: b.used }))
  }

  /** Forgets one browser by its number in `list`, or all. Says whether anything went. */
  forget(which: number | 'all'): boolean {
    return this.#keep(which === 'all' ? [] : this.#browsers.filter((_, i) => i + 1 !== which))
  }

  /** Forgets the browsers not used for 30 days. A page left open is no use of it: only a request is. */
  expire(): void {
    this.#keep(this.#browsers.filter((b) => this.now() - Date.parse(b.used) < UNUSED_MS))
  }

  /** Lets the others go, and ends what they have open before the file is written, which can fail. */
  #keep(kept: Browser[]): boolean {
    const gone = this.#browsers.filter((b) => !kept.includes(b))
    if (gone.length === 0) return false
    this.#browsers = kept
    for (const b of gone) {
      const open = this.#open.get(b) ?? []
      this.#open.delete(b)
      for (const end of open) end()
    }
    this.save()
    return true
  }

  /** Writes "last used" when it changed and an hour has gone by since the last write, or always with `now`. */
  flush(now = false): void {
    this.expire()
    if (this.#changed && (now || this.now() - this.#wrote >= WRITE_EVERY_MS)) this.save()
  }

  /** A new file next to the old, made with mode 0600 and never there before, then put in its place. */
  save(): void {
    const path = join(this.folder, FILE)
    const temporary = `${path}.${randomBytes(6).toString('hex')}`
    const lines = [VERSION, ...this.#browsers.map((b) => `${b.hash.toString('hex')} ${b.made} ${b.used}`)]
    const file = openSync(temporary, 'wx', 0o600)
    try {
      writeSync(file, lines.join('\n') + '\n')
    } finally {
      closeSync(file)
    }
    try {
      renameSync(temporary, path)
    } catch (error) {
      rmSync(temporary, { force: true })
      throw error
    }
    this.#wrote = this.now()
    this.#changed = false
  }
}

const LINE = /^([0-9a-f]{64}) (\S+) (\S+)$/

function parse(text: string, path: string): Browser[] {
  const [first, ...rest] = text.split('\n').filter((l) => l !== '')
  const bad = () => new SignInError(`The sign-in file ${path} is not as Fremen writes it. ${FORGET}`)
  if (first !== VERSION) throw bad()
  return rest.map((line) => {
    const m = LINE.exec(line)
    if (!m || Number.isNaN(Date.parse(m[2]!)) || Number.isNaN(Date.parse(m[3]!))) throw bad()
    return { hash: Buffer.from(m[1]!, 'hex'), made: m[2]!, used: m[3]! }
  })
}

import { randomBytes, timingSafeEqual } from 'node:crypto'
import { hashOf } from './sessions.ts'

/** How long a one-time code works. */
export const CODE_MS = 60_000
/** Wrong tries that burn a code. */
export const TRIES = 5

/**
 * The one-time code that opens the page in a browser: 128 random bits, kept only as a hash and only in
 * memory, so a restart loses it. One waits at a time: a new one replaces it.
 */
export class Codes {
  #waiting: { hash: Buffer; until: number; tries: number } | null = null
  readonly now: () => number

  constructor(now: () => number = Date.now) {
    this.now = now
  }

  make(): string {
    const code = randomBytes(16).toString('base64url')
    this.#waiting = { hash: hashOf(code), until: this.now() + CODE_MS, tries: 0 }
    return code
  }

  /** Whether the code is the one waiting. Right, it is spent. Wrong five times, or late, it is gone. */
  spend(code: unknown): boolean {
    const waiting = this.#waiting
    if (!waiting || typeof code !== 'string' || code.length > 64) return false
    if (this.now() > waiting.until) {
      this.#waiting = null
      return false
    }
    if (timingSafeEqual(waiting.hash, hashOf(code))) {
      this.#waiting = null
      return true
    }
    if (++waiting.tries >= TRIES) this.#waiting = null
    return false
  }
}

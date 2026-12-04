import { chmodSync, rmSync } from 'node:fs'
import { connect, createServer, type Server } from 'node:net'
import { SignInError, wrongWith } from './folder.ts'

/** What `./fremen.sh` asks the hub over its socket. */
export type Asked = { do: 'open' } | { do: 'list' } | { do: 'forget'; which: number | 'all' }
export type Answer =
  | { code: string }
  | { browsers: { n: number; made: string; used: string }[] }
  | { forgot: boolean }
  | { error: string }

const HELD = 'Another Fremen, or ./fremen.sh forget, holds the sign-in now: stop it first.'
const LONGEST = 1024

/** Asks over the socket and waits for one line back. Fails as the socket does: ENOENT or ECONNREFUSED when no hub answers. */
export function ask(path: string, asked: Asked, timeoutMs = 3000): Promise<Answer> {
  return new Promise((resolve, reject) => {
    const socket = connect(path)
    let said = ''
    socket.setTimeout(timeoutMs, () => socket.destroy(new Error('The hub did not answer.')))
    socket.on('connect', () => socket.write(JSON.stringify(asked) + '\n'))
    socket.on('data', (d) => (said += d))
    socket.on('end', () => {
      try {
        resolve(JSON.parse(said) as Answer)
      } catch {
        reject(new Error('The hub answered something else.'))
      }
    })
    socket.on('error', reject)
  })
}

/** Whether something answers on the socket now. */
const answers = (path: string) =>
  new Promise<boolean>((resolve) => {
    const socket = connect(path)
    socket.on('connect', () => (socket.destroy(), resolve(true)))
    socket.on('error', () => resolve(false))
  })

/**
 * Holds the socket: the hub answers on it, and `forget` with no hub holds it while it writes, so the two
 * never write the file together. A socket left by a process that died is removed, but only when nothing
 * answers on it.
 */
export async function hold(path: string, answer: (asked: Asked) => Answer): Promise<{ close: () => Promise<void> }> {
  const wrong = wrongWith(path, 'socket')
  if (wrong) throw new SignInError(`${wrong} Remove it, then start again.`)
  if (await answers(path)) throw new SignInError(HELD)
  rmSync(path, { force: true })

  const server: Server = createServer((socket) => {
    let heard = ''
    socket.setTimeout(3000, () => socket.destroy())
    socket.on('error', () => {})
    socket.on('data', (d) => {
      heard += d
      if (heard.length > LONGEST) return socket.destroy()
      const end = heard.indexOf('\n')
      if (end < 0) return
      let said: Answer
      try {
        said = answer(JSON.parse(heard.slice(0, end)) as Asked)
      } catch {
        said = { error: 'Fremen did not understand that.' }
      }
      socket.end(JSON.stringify(said) + '\n')
    })
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', (error: NodeJS.ErrnoException) =>
      reject(error.code === 'EADDRINUSE' ? new SignInError(HELD) : error),
    )
    server.listen(path, resolve)
  })
  // The folder is 0700 already; the socket is made as private as the file.
  chmodSync(path, 0o600)
  return {
    close: () =>
      new Promise((resolve) =>
        server.close(() => {
          rmSync(path, { force: true })
          resolve()
        }),
      ),
  }
}

/** What the hub answers on its socket. */
export function answering(
  sessions: { list: () => { n: number; made: string; used: string }[]; forget: (which: number | 'all') => boolean },
  codes: { make: () => string },
): (asked: Asked) => Answer {
  return (asked) => {
    if (asked.do === 'open') return { code: codes.make() }
    if (asked.do === 'list') return { browsers: sessions.list() }
    if (asked.do === 'forget' && (asked.which === 'all' || (Number.isInteger(asked.which) && asked.which > 0)))
      return { forgot: sessions.forget(asked.which) }
    return { error: 'Fremen did not understand that.' }
  }
}

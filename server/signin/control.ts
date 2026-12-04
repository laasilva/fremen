import { randomBytes } from 'node:crypto'
import { chmodSync, linkSync, lstatSync, readdirSync, rmSync } from 'node:fs'
import { connect, createServer, type Server } from 'node:net'
import { basename, dirname, join } from 'node:path'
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

/** The private name a socket is made under before it is linked to the path: a dot and seven hex digits. */
const PRIVATE = /^\.[0-9a-f]{7}$/
const privateName = () => `.${randomBytes(4).toString('hex').slice(0, 7)}`

/**
 * Removes the private names a crash left in the folder: the hub's own naming, sockets only, this user's
 * only, and never through a link. Called only by whoever holds the path, so a process that is starting at
 * the same moment loses nothing it could have won: its link would be refused anyway.
 */
function removeLeftovers(folder: string, keep: string): void {
  const uid = process.getuid?.() ?? null
  for (const name of readdirSync(folder)) {
    if (name === keep || !PRIVATE.test(name)) continue
    const found = lstatSync(join(folder, name), { throwIfNoEntry: false })
    if (!found?.isSocket() || (uid !== null && found.uid !== uid)) continue
    rmSync(join(folder, name), { force: true })
  }
}

/** The file at a path, as one file: the same device and inode. */
const fileAt = (path: string) => {
  const found = lstatSync(path, { throwIfNoEntry: false })
  return found ? `${found.dev}:${found.ino}` : null
}

/**
 * Holds the socket: the hub answers on it, and `forget` with no hub holds it while it writes, so the two
 * never write the file together.
 *
 * It listens on a name of its own in the folder, then links that socket to the path. A link never replaces
 * a file, so a live socket is never removed, and two takers can't both win. Closing a server unlinks the
 * name it listened on; that is the private name, gone by then, never the path, which may by then be another
 * process's. A socket left by a process that died is removed only when nothing answers on it, and only while
 * it is still that very file.
 */
export async function hold(path: string, answer: (asked: Asked) => Answer): Promise<{ close: () => Promise<void> }> {
  const wrong = wrongWith(path, 'socket')
  if (wrong) throw new SignInError(`${wrong} Remove it, then start again.`)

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
  // As short as "hub.sock", so it fits wherever the path does.
  const own = join(dirname(path), privateName())
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(own, resolve)
  })
  // The folder is 0700 already; the socket is made as private as the file before it is linked into place.
  chmodSync(own, 0o600)
  const linked = () => {
    try {
      linkSync(own, path)
      return true
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code === 'EEXIST') return false
      // The holder of the path removed this private name as a leftover: it holds the sign-in.
      if (code === 'ENOENT') throw new SignInError(HELD)
      throw error
    }
  }
  try {
    if (!linked()) {
      const found = fileAt(path)
      if (await answers(path)) throw new SignInError(HELD)
      // Between the two looks, another process may have taken the path over: its socket is then left alone.
      if (found !== null && fileAt(path) === found) rmSync(path, { force: true })
      if (!linked()) throw new SignInError(HELD)
    }
  } catch (error) {
    await new Promise((resolve) => server.close(resolve))
    rmSync(own, { force: true })
    throw error
  }
  rmSync(own, { force: true })
  removeLeftovers(dirname(path), basename(own))
  const mine = fileAt(path)
  return {
    close: () =>
      new Promise((resolve) =>
        server.close(() => {
          // Only its own: a socket another process has made at the path since stays.
          if (fileAt(path) === mine) rmSync(path, { force: true })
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

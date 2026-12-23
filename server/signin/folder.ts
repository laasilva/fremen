import { lstatSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'

/** Why the hub won't start with its sign-in as it finds it. The message says what to do. */
export class SignInError extends Error {}

/** A socket's path must fit in 108 bytes with its closing zero, on Linux and on macOS alike. */
export const SOCKET_BYTES = 103

/**
 * The hub's own folder for what it keeps between starts: outside the repository, readable by this user
 * only. A demo keeps its own, by port, so it never touches the hub's sign-in.
 */
export function stateFolder(env: NodeJS.ProcessEnv = process.env, demoPort: number | null = null): string {
  // The XDG specification says a relative path there is to be ignored.
  const set = env.XDG_STATE_HOME
  const base = set && isAbsolute(set) ? set : join(homedir(), '.local', 'state')
  const folder = join(base, 'fremen')
  return demoPort === null ? folder : join(folder, `demo-${demoPort}`)
}

const own = () => process.getuid?.() ?? null

/** Says what is wrong with a path the hub keeps a secret in, or null. A link is never followed. */
export function wrongWith(path: string, kind: 'folder' | 'file' | 'socket'): string | null {
  const found = lstatSync(path, { throwIfNoEntry: false })
  if (!found) return null
  const is = kind === 'folder' ? found.isDirectory() : kind === 'file' ? found.isFile() : found.isSocket()
  if (!is) return `${path} is not a ${kind}.`
  const uid = own()
  if (uid !== null && found.uid !== uid) return `${path} belongs to another user.`
  // A socket left by a process that died has the mode it was made with; the 0700 folder around it is
  // what keeps others out, and the hub makes its own 0600. A drive of Windows under WSL shows every
  // file as 0777, and chmod does nothing there.
  if (kind !== 'socket' && (found.mode & 0o077) !== 0) return `${path} can be read by other users (mode ${(found.mode & 0o777).toString(8)}).`
  return null
}

/** Does it, or says that the folder can't be used, and why. */
function reach<T>(folder: string, act: () => T): T {
  try {
    return act()
  } catch (error) {
    throw new SignInError(
      `Fremen keeps its sign-in in ${folder} and can't use it (${(error as Error).message}): set XDG_STATE_HOME to a folder you can write in.`,
    )
  }
}

/** Makes the folder if it is missing, with mode 0700, and refuses one that others can reach. */
export function ensureFolder(folder: string): void {
  checkFolder(folder)
  reach(folder, () => mkdirSync(folder, { recursive: true, mode: 0o700 }))
  checkFolder(folder)
}

/** Refuses a folder that is there and that others can reach. It only looks. */
export function checkFolder(folder: string): void {
  const wrong = reach(folder, () => wrongWith(folder, 'folder'))
  if (wrong)
    throw new SignInError(
      `${wrong} Fremen keeps its sign-in there, so it must be yours alone: chmod 700 it, or set XDG_STATE_HOME to a folder on this system's own disk.`,
    )
}

/** The control socket's path, refused when it is too long for a socket. */
export function socketPath(folder: string): string {
  const path = join(folder, 'hub.sock')
  if (Buffer.byteLength(path) > SOCKET_BYTES)
    throw new SignInError(
      `${path} is too long for a socket (${Buffer.byteLength(path)} bytes, at most ${SOCKET_BYTES}): set XDG_STATE_HOME to a shorter folder.`,
    )
  return path
}

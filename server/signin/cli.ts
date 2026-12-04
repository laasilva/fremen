import { fileURLToPath } from 'node:url'
import { type Answer, type Asked, ask, hold } from './control.ts'
import { ensureFolder, SignInError, socketPath, stateFolder } from './folder.ts'
import { Sessions } from './sessions.ts'

type Said = { code: number; out: string; err: string }

const USAGE = 'Usage: node server/signin/cli.ts [--demo=PORT] open | list | forget [NUMBER | all]'
const NOT_RUNNING = "Fremen isn't running: start it with ./fremen.sh, which opens the page."
const day = (iso: string) => iso.slice(0, 16).replace('T', ' ')

/**
 * What `./fremen.sh open` and `./fremen.sh forget` do. They ask the running hub over its socket; with no
 * hub, `list` and `forget` hold the socket themselves while they read and write, so a hub that starts
 * meanwhile is refused. The code is printed alone, for the script to read: never to a terminal by it.
 */
export async function run(args: string[], env: NodeJS.ProcessEnv = process.env): Promise<Said> {
  const demo = args.find((a) => a.startsWith('--demo='))
  const [what, which] = args.filter((a) => !a.startsWith('--demo='))
  const folder = stateFolder(env, demo ? Number(demo.split('=')[1]) : null)
  const asked = toAsk(what, which)
  if (!asked) return { code: 2, out: '', err: USAGE + '\n' }
  try {
    const path = socketPath(folder)
    let answer: Answer
    try {
      answer = await ask(path, asked)
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code !== 'ENOENT' && code !== 'ECONNREFUSED') throw error
      if (asked.do === 'open') return { code: 1, out: '', err: NOT_RUNNING + '\n' }
      answer = await alone(folder, path, asked)
    }
    return said(asked, answer)
  } catch (error) {
    if (error instanceof SignInError) return { code: 1, out: '', err: error.message + '\n' }
    throw error
  }
}

function toAsk(what: string | undefined, which: string | undefined): Asked | null {
  if (what === 'open' && which === undefined) return { do: 'open' }
  if ((what === 'list' || what === 'forget') && which === undefined) return { do: 'list' }
  if (what !== 'forget') return null
  if (which === 'all') return { do: 'forget', which: 'all' }
  const n = Number(which)
  return Number.isInteger(n) && n > 0 ? { do: 'forget', which: n } : null
}

/** With no hub: holds the socket, reads or writes the file, lets go. "All" needs no readable file. */
async function alone(folder: string, path: string, asked: Asked): Promise<Answer> {
  ensureFolder(folder)
  const held = await hold(path, () => ({ error: 'Fremen is changing its sign-in: try again in a moment.' }))
  try {
    if (asked.do === 'forget' && asked.which === 'all') {
      Sessions.empty(folder)
      return { forgot: true }
    }
    const sessions = Sessions.load(folder)
    if (asked.do === 'forget') return { forgot: sessions.forget(asked.which) }
    return { browsers: sessions.list() }
  } finally {
    await held.close()
  }
}

function said(asked: Asked, answer: Answer): Said {
  if ('error' in answer) return { code: 1, out: '', err: answer.error + '\n' }
  if ('code' in answer) return { code: 0, out: answer.code + '\n', err: '' }
  if ('browsers' in answer) {
    if (answer.browsers.length === 0) return { code: 0, out: 'No browser is signed in.\n', err: '' }
    const lines = answer.browsers.map((b) => `${b.n}  signed in ${day(b.made)}, last used ${day(b.used)}`)
    const how = './fremen.sh forget NUMBER forgets one browser, and ./fremen.sh forget all every one.'
    return { code: 0, out: [...lines, how].join('\n') + '\n', err: '' }
  }
  const which = asked.do === 'forget' ? asked.which : 'all'
  if (which === 'all') return { code: 0, out: 'Forgot every browser.\n', err: '' }
  return answer.forgot
    ? { code: 0, out: `Forgot browser ${which}.\n`, err: '' }
    : { code: 1, out: '', err: `No browser ${which} is signed in: ./fremen.sh forget lists them.\n` }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { code, out, err } = await run(process.argv.slice(2))
  process.stdout.write(out)
  process.stderr.write(err)
  process.exitCode = code
}

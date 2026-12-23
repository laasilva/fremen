import { spawn } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { CODE_MS, Codes } from './codes.ts'
import { answering, ask, hold } from './control.ts'
import { ensureFolder, SignInError, socketPath, stateFolder } from './folder.ts'
import { Sessions, UNUSED_MS, WRITE_EVERY_MS } from './sessions.ts'
import { run } from './cli.ts'

const made: string[] = []
afterAll(() => made.forEach((f) => rmSync(f, { recursive: true, force: true })))
/** A private folder for one test, never the real one. */
const folder = () => {
  const f = mkdtempSync(join(tmpdir(), 'fremen-si-'))
  made.push(f)
  chmodSync(f, 0o700)
  return f
}
const modeOf = (path: string) => (statSync(path).mode & 0o777).toString(8)

describe('where the sign-in is kept', () => {
  it('is a folder of its own outside the repository, and one for each demo', () => {
    expect(stateFolder({ XDG_STATE_HOME: '/state' })).toBe('/state/fremen')
    expect(stateFolder({ XDG_STATE_HOME: '/state' }, 4748)).toBe('/state/fremen/demo-4748')
    expect(stateFolder({})).toMatch(/\/\.local\/state\/fremen$/)
    // The XDG specification: a relative path is ignored, never taken from wherever the hub was started.
    expect(stateFolder({ XDG_STATE_HOME: 'state' })).toMatch(/\/\.local\/state\/fremen$/)
  })

  it('makes the folder 0700, and refuses one that others can read', () => {
    const base = folder()
    const own = join(base, 'fremen')
    ensureFolder(own)
    expect(modeOf(own)).toBe('700')
    chmodSync(own, 0o755)
    expect(() => ensureFolder(own)).toThrow(/can be read by other users \(mode 755\)/)
  })

  it('refuses a socket path too long for a socket', () => {
    expect(socketPath('/state/fremen')).toBe('/state/fremen/hub.sock')
    expect(() => socketPath('/' + 'x'.repeat(100))).toThrow(SignInError)
    expect(() => socketPath('/' + 'x'.repeat(100))).toThrow(/too long for a socket/)
  })
})

describe('the browsers that signed in', () => {
  it('keeps only a hash of each token, in a file only its user can read, written whole', () => {
    const f = folder()
    const sessions = Sessions.load(f)
    const token = sessions.make()
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    const text = readFileSync(join(f, 'sessions'), 'utf8')
    expect(text).not.toContain(token)
    expect(text.split('\n')[0]).toBe('fremen-sessions 1')
    expect(modeOf(join(f, 'sessions'))).toBe('600')
    expect(readdirSync(f)).toEqual(['sessions'])
    expect(Sessions.load(f).check(token)).toBe(true)
    expect(Sessions.load(f).check(token.slice(1) + 'A')).toBe(false)
    expect(Sessions.load(f).check(null)).toBe(false)
  })

  it('refuses a file it did not write, or that others can read, and makes no new one by itself', () => {
    const f = folder()
    writeFileSync(join(f, 'sessions'), 'something else\n', { mode: 0o600 })
    expect(() => Sessions.load(f)).toThrow(/not as Fremen writes it\. Run \.\/fremen\.sh forget all/)
    expect(readFileSync(join(f, 'sessions'), 'utf8')).toBe('something else\n')
    writeFileSync(join(f, 'sessions'), 'fremen-sessions 1\n', { mode: 0o600 })
    chmodSync(join(f, 'sessions'), 0o644)
    expect(() => Sessions.load(f)).toThrow(/can be read by other users/)
  })

  it('forgets one browser by its number, or all, at once', () => {
    const sessions = Sessions.load(folder())
    const [a, b] = [sessions.make(), sessions.make()]
    expect(sessions.list().map((s) => s.n)).toEqual([1, 2])
    expect(sessions.forget(1)).toBe(true)
    expect([sessions.check(a), sessions.check(b)]).toEqual([false, true])
    expect(sessions.forget(5)).toBe(false)
    expect(sessions.forget('all')).toBe(true)
    expect(sessions.check(b)).toBe(false)
  })

  it('ends what a browser has open once, when it is forgotten, and not what was over before', () => {
    const sessions = Sessions.load(folder())
    const [ada, grace] = [sessions.make(), sessions.make()]
    const ended: string[] = []
    const hold = (token: string, name: string) => sessions.hold(token, () => ended.push(name))!
    hold(ada, 'ada 1')
    hold(ada, 'ada 2')()
    hold(ada, 'ada 3')
    hold(grace, 'grace')
    expect(sessions.hold('not-a-token', () => {})).toBeNull()
    sessions.forget(1)
    expect(ended).toEqual(['ada 1', 'ada 3'])
    sessions.forget('all')
    expect(ended).toEqual(['ada 1', 'ada 3', 'grace'])
  })

  it('forgets a browser unused for 30 days, and writes "last used" at most once an hour', () => {
    let now = Date.parse('2030-01-01T10:00:00Z')
    const f = folder()
    const sessions = Sessions.load(f, () => now)
    const token = sessions.make()
    const file = () => readFileSync(join(f, 'sessions'), 'utf8')
    const first = file()
    now += 60_000
    expect(sessions.check(token)).toBe(true)
    sessions.flush()
    expect(file()).toBe(first)
    now += WRITE_EVERY_MS
    sessions.flush()
    expect(file()).not.toBe(first)
    now += UNUSED_MS + 1
    expect(Sessions.load(f, () => now).check(token)).toBe(false)
    expect(Sessions.load(f, () => now).list()).toEqual([])
  })
})

describe('the one-time code', () => {
  it('works once', () => {
    const codes = new Codes()
    const code = codes.make()
    expect(code).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(codes.spend(code)).toBe(true)
    expect(codes.spend(code)).toBe(false)
  })

  it('works for a minute only, and five wrong tries burn it', () => {
    let now = 0
    const codes = new Codes(() => now)
    const late = codes.make()
    now += CODE_MS + 1
    expect(codes.spend(late)).toBe(false)
    const tried = codes.make()
    for (let i = 0; i < 5; i++) expect(codes.spend('wrong')).toBe(false)
    expect(codes.spend(tried)).toBe(false)
    const replaced = codes.make()
    codes.make()
    expect(codes.spend(replaced)).toBe(false)
    expect(codes.spend({ not: 'a code' })).toBe(false)
  })
  it('is given afresh at once when one went to an opener that opened nothing, and the lost one is dead', () => {
    let now = 0
    const codes = new Codes(() => now)
    const lost = codes.make()
    now += 1000
    const fresh = codes.make()
    expect(codes.spend(lost)).toBe(false)
    expect(codes.spend(fresh)).toBe(true)
    // Left alone, a lost code is dead after its minute however it is sent.
    const unused = codes.make()
    now += CODE_MS + 1
    expect(codes.spend(unused)).toBe(false)
  })
})

describe("the hub's socket", () => {
  const begin = async (f: string) => {
    const sessions = Sessions.load(f)
    const codes = new Codes()
    const held = await hold(socketPath(f), answering(sessions, codes))
    return { sessions, codes, held }
  }

  it('gives a code, the list, and forgets, to its own user only', async () => {
    const f = folder()
    const { sessions, codes, held } = await begin(f)
    expect(modeOf(join(f, 'hub.sock'))).toBe('600')
    const answer = (await ask(socketPath(f), { do: 'open' })) as { code: string }
    expect(codes.spend(answer.code)).toBe(true)
    sessions.make()
    expect(await ask(socketPath(f), { do: 'list' })).toMatchObject({ browsers: [{ n: 1 }] })
    expect(await ask(socketPath(f), { do: 'forget', which: 'all' })).toEqual({ forgot: true })
    expect(sessions.list()).toEqual([])
    expect(await ask(socketPath(f), { do: 'forget', which: -1 } as never)).toEqual({ error: 'Fremen did not understand that.' })
    await held.close()
    expect(existsSync(join(f, 'hub.sock'))).toBe(false)
  })

  it('is held by one only: a second hub, or a forget, is refused while one answers', async () => {
    const f = folder()
    const { held } = await begin(f)
    await expect(hold(socketPath(f), () => ({ error: '' }))).rejects.toThrow(/holds the sign-in now/)
    await held.close()
  })

  it('is taken over from a process that died holding it, and only then', async () => {
    const f = folder()
    const path = socketPath(f)
    const child = spawn(process.execPath, ['-e', `require('net').createServer().listen(${JSON.stringify(path)}, () => console.log('up'))`])
    await new Promise((resolve) => child.stdout.once('data', resolve))
    child.kill('SIGKILL')
    await new Promise((resolve) => child.once('exit', resolve))
    expect(existsSync(path)).toBe(true)
    const { held } = await begin(f)
    expect(await ask(path, { do: 'list' })).toEqual({ browsers: [] })
    await held.close()
  })

  it('is taken over by one only, when two take a dead socket at once', async () => {
    const f = folder()
    const path = socketPath(f)
    const child = spawn(process.execPath, ['-e', `require('net').createServer().listen(${JSON.stringify(path)}, () => console.log('up'))`])
    await new Promise((resolve) => child.stdout.once('data', resolve))
    child.kill('SIGKILL')
    await new Promise((resolve) => child.once('exit', resolve))
    for (let round = 0; round < 20; round++) {
      const both = await Promise.allSettled([hold(path, () => ({ error: 'a' })), hold(path, () => ({ error: 'b' }))])
      const won = both.filter((b) => b.status === 'fulfilled')
      expect(won).toHaveLength(1)
      expect(both.find((b) => b.status === 'rejected')?.reason).toBeInstanceOf(SignInError)
      // Left as a process that died leaves it, for the next round.
      const answer = (await ask(path, { do: 'list' })) as { error: string }
      await (won[0] as PromiseFulfilledResult<{ close: () => Promise<void> }>).value.close()
      expect(['a', 'b']).toContain(answer.error)
      const dead = spawn(process.execPath, ['-e', `require('net').createServer().listen(${JSON.stringify(path)}, () => console.log('up'))`])
      await new Promise((resolve) => dead.stdout.once('data', resolve))
      dead.kill('SIGKILL')
      await new Promise((resolve) => dead.once('exit', resolve))
    }
    expect(readdirSync(f)).toEqual(['hub.sock'])
  })

  /** A socket at the path, left as a process that died leaves it. */
  const leftAt = async (path: string) => {
    const child = spawn(process.execPath, ['-e', `require('net').createServer().listen(${JSON.stringify(path)}, () => console.log('up'))`])
    await new Promise((resolve) => child.stdout.once('data', resolve))
    child.kill('SIGKILL')
    await new Promise((resolve) => child.once('exit', resolve))
  }

  it('removes a private name a crash left in the folder, once it holds the path', async () => {
    const f = folder()
    await leftAt(join(f, '.0a1b2c3'))
    await leftAt(join(f, '.fedcba9'))
    const held = await hold(socketPath(f), () => ({ error: '' }))
    expect(readdirSync(f)).toEqual(['hub.sock'])
    await held.close()
  })

  it('leaves alone what it did not make: another name, a file, a link, the sessions file', async () => {
    const f = folder()
    Sessions.load(f).make()
    await leftAt(join(f, 'other.sock'))
    await leftAt(join(f, '.1234567x'))
    writeFileSync(join(f, '.2345678'), 'a file, not a socket')
    await leftAt(join(f, 'target.sock'))
    symlinkSync(join(f, 'target.sock'), join(f, '.3456789'))
    const before = readdirSync(f).toSorted()
    expect(before).toEqual(['.1234567x', '.2345678', '.3456789', 'other.sock', 'sessions', 'target.sock'])
    const held = await hold(socketPath(f), () => ({ error: '' }))
    expect(readdirSync(f).toSorted()).toEqual([...before, 'hub.sock'].toSorted())
    await held.close()
    expect(readdirSync(f).toSorted()).toEqual(before)
  })

  it('removes only its own socket when it lets go', async () => {
    const f = folder()
    const path = socketPath(f)
    const first = await hold(path, () => ({ error: 'first' }))
    // Another process takes the path over meanwhile: its socket must outlive the first one's close.
    rmSync(path)
    const second = await hold(path, () => ({ error: 'second' }))
    await first.close()
    expect(await ask(path, { do: 'list' })).toEqual({ error: 'second' })
    await second.close()
    expect(existsSync(path)).toBe(false)
  })
})

describe('./fremen.sh open, list and forget', () => {
  const env = (f: string) => ({ XDG_STATE_HOME: f })

  it('asks the running hub, and prints the code and nothing else', async () => {
    const base = folder()
    const f = join(base, 'fremen')
    mkdirSync(f, { mode: 0o700 })
    const { held, codes } = await (async () => {
      const sessions = Sessions.load(f)
      const codes = new Codes()
      return { held: await hold(socketPath(f), answering(sessions, codes)), codes }
    })()
    const opened = await run(['open'], env(base))
    expect(opened.code).toBe(0)
    expect(opened.err).toBe('')
    expect(codes.spend(opened.out.trim())).toBe(true)
    expect((await run(['forget'], env(base))).out).toBe('No browser is signed in.\n')
    await held.close()
  })

  it('forgets with no hub running, holding the socket while it writes', async () => {
    const base = folder()
    const f = join(base, 'fremen')
    mkdirSync(f, { mode: 0o700 })
    const sessions = Sessions.load(f)
    sessions.make()
    sessions.make()
    expect((await run(['forget', '1'], env(base))).out).toBe('Forgot browser 1.\n')
    expect(Sessions.load(f).list()).toHaveLength(1)
    expect(existsSync(join(f, 'hub.sock'))).toBe(false)
    writeFileSync(join(f, 'sessions'), 'broken\n', { mode: 0o600 })
    expect((await run(['forget', 'all'], env(base))).code).toBe(0)
    expect(Sessions.load(f).list()).toEqual([])
  })

  it('says the hub is not running when there is nothing to open', async () => {
    const said = await run(['open'], env(folder()))
    expect(said).toMatchObject({ code: 1, out: '' })
    expect(said.err).toMatch(/isn't running/)
  })
})

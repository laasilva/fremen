import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import {
  chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs'
import { createServer, type AddressInfo, type Server } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

/** Each test runs the script in a copy of the repository, with a PATH that holds only its tools. */
let root: string
let copy: string
let bin: string
let home: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'fremen-run-'))
  copy = join(root, 'copy')
  bin = join(root, 'bin')
  home = join(root, 'home')
  for (const folder of [copy, bin, home]) mkdirSync(folder)
  for (const file of ['fremen.sh', 'package.json', 'package-lock.json', 'fremen.config.example.json', 'server'])
    cpSync(join(import.meta.dirname, file), join(copy, file), { recursive: true })
  const tools = ['bash', 'cat', 'cksum', 'cp', 'dirname', 'grep', 'head', 'mkdir', 'ps', 'rm', 'sed', 'sleep', 'tr', 'uname', 'lsof', 'ss']
  for (const tool of tools) {
    const found = spawnSync('/bin/sh', ['-c', `command -v ${tool}`], { encoding: 'utf8' }).stdout.trim()
    if (found.startsWith('/')) symlinkSync(found, join(bin, tool))
  }
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const program = (name: string, text: string, folder = bin) => {
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, name), `#!/bin/sh\n${text}\n`)
  chmodSync(join(folder, name), 0o755)
}
const realNode = () => symlinkSync(process.execPath, join(bin, 'node'))
/** An npm that only notes what it was asked, and "builds" an empty page. */
const fakeNpm = () =>
  program('npm', `echo "$1" >> "${root}/npm"; mkdir -p node_modules web/dist; echo page > web/dist/index.html`)
const npmCalls = () => (existsSync(join(root, 'npm')) ? readFileSync(join(root, 'npm'), 'utf8') : '')
const env = () => ({ PATH: bin, HOME: home })
const run = (...args: string[]) => runWith({}, ...args)
const runWith = (more: Record<string, string>, ...args: string[]) =>
  spawnSync(join(bin, 'bash'), ['fremen.sh', ...args], { cwd: copy, env: { ...env(), ...more }, encoding: 'utf8', timeout: 20_000 })

const configure = (port: number) => {
  const example = JSON.parse(readFileSync(join(copy, 'fremen.config.example.json'), 'utf8'))
  writeFileSync(join(copy, 'fremen.config.json'), JSON.stringify({ ...example, port }))
}
const listen = () =>
  new Promise<Server>((resolve) => {
    const server = createServer().listen(0, '127.0.0.1', () => resolve(server))
  })
const portOf = (server: Server) => (server.address() as AddressInfo).port
const freePort = async () => {
  const server = await listen()
  const port = portOf(server)
  await new Promise((resolve) => server.close(resolve))
  return port
}

describe('without a Node it can use, the script says so in one sentence and installs nothing', () => {
  const refuses = (sentence: string) => {
    fakeNpm()
    const { status, stdout, stderr } = run()
    expect([status, stdout]).toEqual([1, ''])
    expect(stderr).toContain(sentence)
    expect(stderr.trim().split('\n')).toHaveLength(1)
    expect(npmCalls()).toBe('')
    expect(existsSync(join(copy, 'fremen.config.json'))).toBe(false)
  }

  it('when there is none', () => refuses('this shell finds none'))
  it('when it is the Windows one', () => {
    program('node', 'echo win32 24.0.0')
    refuses('the Windows one')
  })
  it('when it is the Windows one, which is called node.exe', () => {
    program('node.exe', 'exit 1')
    refuses('the Windows one')
  })
  it('when it is too old', () => {
    program('node', 'echo linux 22.17.1')
    refuses('Node 22.17.1 is too old')
  })
})

it('finds a Node a version manager installed, and says which it uses', async () => {
  program('node', 'echo linux 18.0.0')
  const managed = join(home, '.nvm/versions/node/v22.18.0/bin')
  program('npm', 'echo "$1" >> "$HOME/npm"; exit 1', managed)
  symlinkSync(process.execPath, join(managed, 'node'))
  configure(await freePort())
  const { stdout, stderr } = run()
  expect(stdout).toContain(`Using the Node at ${join(managed, 'node')}`)
  expect(stderr).toContain('could not be installed')
})

it('leaves alone the program that holds the port, and names the port', async () => {
  const other = await listen()
  realNode()
  fakeNpm()
  configure(portOf(other))
  const { status, stderr } = await new Promise<{ status: number | null; stderr: string }>((resolve) => {
    const child = spawn(join(bin, 'bash'), ['fremen.sh', '--no-open'], { cwd: copy, env: env() })
    let stderr = ''
    child.stderr.on('data', (d) => (stderr += d))
    child.on('close', (status) => resolve({ status, stderr }))
  })
  expect(status).toBe(1)
  expect(stderr).toContain(`Port ${portOf(other)} is taken by`)
  expect(npmCalls()).toBe('')
  expect(other.listening).toBe(true)
  await new Promise((resolve) => other.close(resolve))
})

describe('a start that is refused ends, says why, and leaves the port free', () => {
  const refused = async (state: string, why: RegExp) => {
    realNode()
    fakeNpm()
    const port = await freePort()
    configure(port)
    const { status, signal, stderr } = runWith({ XDG_STATE_HOME: state }, '--no-open')
    expect({ status, signal }).toEqual({ status: 1, signal: null })
    expect(stderr).toMatch(why)
    expect(stderr.trim().split('\n')).toHaveLength(1)
    expect(existsSync(join(copy, 'local/hub.pid'))).toBe(false)
    await new Promise<void>((resolve, reject) => {
      const server = createServer().once('error', reject)
      server.listen(port, '127.0.0.1', () => server.close(() => resolve()))
    })
  }

  it('when the path of its state folder is too long for a socket', () =>
    refused(join(root, 'long'.repeat(30)), /hub\.sock is too long for a socket \(\d+ bytes, at most 103\): set XDG_STATE_HOME/))
  it('when others can read its state folder', () => {
    mkdirSync(join(root, 's/fremen'), { recursive: true })
    chmodSync(join(root, 's/fremen'), 0o755)
    return refused(join(root, 's'), /can be read by other users \(mode 755\)/)
  })
  it('when its state folder can\'t be used', () => {
    writeFileSync(join(root, 's'), '')
    return refused(join(root, 's'), /can't use it .*set XDG_STATE_HOME to a folder you can write in/)
  })
  it('when another process holds the sign-in, which is known only after the port is taken', async () => {
    mkdirSync(join(root, 's/fremen'), { recursive: true, mode: 0o700 })
    const holder = createServer()
    await new Promise<void>((resolve) => holder.listen(join(root, 's/fremen/hub.sock'), resolve))
    await refused(join(root, 's'), /holds the sign-in now: stop it first/)
    await new Promise((resolve) => holder.close(resolve))
  })
})

describe('a hub it started', () => {
  let child: ChildProcess
  let output: string
  let port: number
  const record = () => join(copy, 'local/hub.pid')
  const until = async (done: () => boolean | Promise<boolean>) => {
    for (let i = 0; i < 100 && !(await done()); i++) await new Promise((r) => setTimeout(r, 100))
    expect(await done()).toBe(true)
  }
  const answers = () => fetch(`http://127.0.0.1:${port}/`).then((r) => r.ok, () => false)
  const ended = () => new Promise((resolve) => child.on('close', resolve))
  const begin = async (configured = true) => {
    realNode()
    fakeNpm()
    port = await freePort()
    if (configured) configure(port)
    output = ''
    child = spawn(join(bin, 'bash'), ['fremen.sh', '--no-open'], { cwd: copy, env: env(), detached: true })
    child.stdout!.on('data', (d) => (output += d))
    await until(answers)
  }
  afterEach(() => {
    try {
      process.kill(-child.pid!, 'SIGKILL')
    } catch {
      // It has ended, as it should.
    }
  })

  it('is opened signed in by "open", with the code given to the browser only, and forgotten by "forget"', async () => {
    await begin()
    // A browser opener that notes what it was given, under each name the script may use: this test runs
    // on WSL and elsewhere alike.
    for (const opener of ['powershell.exe', 'xdg-open', 'open']) program(opener, `for a; do last=$a; done; echo "$last" >> "${root}/opened"`)
    const opened = () => readFileSync(join(root, 'opened'), 'utf8').trim().split('\n')
    const withDisplay = (...args: string[]) =>
      spawnSync(join(bin, 'bash'), ['fremen.sh', ...args], { cwd: copy, env: { ...env(), DISPLAY: ':0' }, encoding: 'utf8', timeout: 20_000 })
    const said = withDisplay('open')
    expect([said.status, said.stderr]).toEqual([0, ''])
    const [address] = opened()
    const code = new RegExp(`http://127\\.0\\.0\\.1:${port}/#open=([A-Za-z0-9_-]{22})`).exec(address!)?.[1]
    expect(code).toBeDefined()
    for (const text of [said.stdout, said.stderr, output]) expect(text).not.toContain(code)
    const send = () => fetch(`http://127.0.0.1:${port}/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) })
    const first = await send()
    expect(first.status).toBe(200)
    const { token } = (await first.json()) as { token: string }
    expect((await fetch(`http://127.0.0.1:${port}/agent?name=Nobody`, { headers: { Authorization: `Bearer ${token}` } })).status).toBe(404)
    expect((await send()).status).toBe(401)
    expect(run('forget').stdout).toMatch(/^1  signed in .*, last used /)
    expect(run('forget', '1').stdout).toBe('Forgot browser 1.\n')
    expect((await fetch(`http://127.0.0.1:${port}/agent?name=Nobody`, { headers: { Authorization: `Bearer ${token}` } })).status).toBe(401)
    expect(run('forget').stdout).toBe('No browser is signed in.\n')
  })

  describe('on WSL', () => {
    const onWsl = (...args: string[]) =>
      spawnSync(join(bin, 'bash'), ['fremen.sh', ...args], { cwd: copy, env: { ...env(), WSL_DISTRO_NAME: 'Test' }, encoding: 'utf8', timeout: 20_000 })
    /** What each stand-in Windows program was given, one call to a line. */
    const given = () => (existsSync(join(root, 'given')) ? readFileSync(join(root, 'given'), 'utf8').trim().split('\n') : [])
    const note = (name: string, then = 'exit 0') => program(name, `echo "${name} $*" >> "${root}/given"; ${then}`)
    const codeIn = (text: string) => new RegExp(`http://127\\.0\\.0\\.1:${port}/#open=([A-Za-z0-9_-]{22})`).exec(text)?.[1]
    const NEXT = 'If no Fremen page opened, run ./fremen.sh open again, or see "When no page opens" in the README.\n'

    it("opens the whole address with Windows' Start-Process, never explorer.exe, and says the next step", async () => {
      await begin()
      for (const name of ['powershell.exe', 'rundll32.exe', 'explorer.exe', 'wslview']) note(name)
      const said = onWsl('open')
      expect([said.status, said.stdout, said.stderr]).toEqual([0, NEXT, ''])
      const [call, ...more] = given()
      expect(more).toEqual([])
      expect(call).toMatch(new RegExp(`^powershell\\.exe -NoProfile -NonInteractive -Command try \\{ Start-Process 'http://127\\.0\\.0\\.1:${port}/#open=[A-Za-z0-9_-]{22}' -ErrorAction Stop \\} catch \\{ exit 1 \\}$`))
      const code = codeIn(call!)!
      for (const text of [said.stdout, said.stderr, output]) expect(text).not.toContain(code)
      const answer = await fetch(`http://127.0.0.1:${port}/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) })
      expect(answer.status).toBe(200)
    })

    it("falls back to Windows' own handler of addresses when PowerShell fails, and never explorer.exe", async () => {
      await begin()
      note('powershell.exe', 'echo "Start-Process: the address $*" >&2; exit 1')
      for (const name of ['rundll32.exe', 'explorer.exe']) note(name)
      const said = onWsl('open')
      expect([said.status, said.stdout, said.stderr]).toEqual([0, NEXT, ''])
      const calls = given()
      expect(calls).toHaveLength(2)
      expect(calls[1]).toMatch(new RegExp(`^rundll32\\.exe url\\.dll,FileProtocolHandler http://127\\.0\\.0\\.1:${port}/#open=[A-Za-z0-9_-]{22}$`))
      // What PowerShell said held the address: none of it reaches the terminal.
      expect(said.stdout + said.stderr).not.toContain(codeIn(calls[0]!)!)
    })

    it('says so when there is no Windows program to open with, and gives explorer.exe nothing', async () => {
      await begin()
      note('explorer.exe')
      const said = onWsl('open')
      expect(said.status).toBe(1)
      expect(said.stderr).toContain('No browser can be opened from here')
      expect(said.stderr).toContain('"When no page opens"')
      expect(given()).toEqual([])
    })
  })

  it('says it is not running when there is nothing to open', () => {
    realNode()
    const { status, stderr } = run('open')
    expect(status).toBe(1)
    expect(stderr).toContain("Fremen isn't running here")
  })

  it('is stopped by "stop", and nothing else is', async () => {
    await begin()
    const bystander = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'])
    expect(npmCalls()).toBe('ci\nrun\n')
    const gone = ended()
    expect(run('stop').stdout).toContain('The hub is stopped.')
    await gone
    expect(await answers()).toBe(false)
    expect(bystander.exitCode).toBeNull()
    bystander.kill()
    expect(existsSync(record())).toBe(false)
    expect(run('stop').stdout).toContain('No hub started by this script is running.')
  })

  it('leaves nothing running after Ctrl+C', async () => {
    await begin()
    const gone = ended()
    process.kill(-child.pid!, 'SIGINT') // the terminal sends it to the whole group
    await gone
    expect(await answers()).toBe(false)
    expect(existsSync(record())).toBe(false)
  })

  it('is recognised by a second start, which changes nothing', async () => {
    await begin()
    const { status, stderr } = run()
    expect(status).toBe(1)
    expect(stderr).toContain('Fremen is already running')
    expect(await answers()).toBe(true)
  })

  it('is still known after the port in the configuration changes', async () => {
    await begin()
    configure(await freePort())
    const { status, stderr } = run()
    expect(status).toBe(1)
    expect(stderr).toContain(`Fremen is already running at http://127.0.0.1:${port}`)
    const gone = ended()
    expect(run('stop').stdout).toContain('The hub is stopped.')
    await gone
    expect(await answers()).toBe(false)
  })

  it('is stopped where ps pads the start time', async () => {
    const ps = spawnSync('/bin/sh', ['-c', 'command -v ps'], { encoding: 'utf8' }).stdout.trim()
    rmSync(join(bin, 'ps'))
    program('ps', `"${ps}" "$@" | "${join(bin, 'sed')}" 's/^/  /; s/$/    /'`)
    await begin()
    const gone = ended()
    expect(run('stop').stdout).toContain('The hub is stopped.')
    await gone
  })

  it('keeps its record when another start ends', async () => {
    await begin()
    const before = readFileSync(record(), 'utf8')
    expect(run('--no-open').status).toBe(1)
    expect(readFileSync(record(), 'utf8')).toBe(before)
  })

  it('is not mistaken for another process that got its id', () => {
    const bystander = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'])
    child = bystander
    mkdirSync(join(copy, 'local'))
    writeFileSync(record(), `${bystander.pid}\nMon Jan 1 00:00:00 2001\n`)
    expect(run('stop').stdout).toContain('No hub started by this script is running.')
    expect(bystander.exitCode).toBeNull()
    expect(() => process.kill(bystander.pid!, 0)).not.toThrow()
    bystander.kill()
  })
})

it('runs the demo without a configuration, beside a hub, and stops only it', async () => {
  realNode()
  fakeNpm()
  const port = await freePort()
  const child = spawn(join(bin, 'bash'), ['fremen.sh', 'demo', '--no-open', `--port=${port}`], {
    cwd: copy,
    env: env(),
    detached: true,
  })
  const answers = () => fetch(`http://127.0.0.1:${port}/`).then((r) => r.ok, () => false)
  for (let i = 0; i < 100 && !(await answers()); i++) await new Promise((r) => setTimeout(r, 100))
  expect(await answers()).toBe(true)
  expect(existsSync(join(copy, 'fremen.config.json'))).toBe(false)
  expect(run('stop').stdout).toContain('No hub started by this script is running.')
  expect(await answers()).toBe(true)
  const gone = new Promise((resolve) => child.on('close', resolve))
  expect(run('demo', 'stop').stdout).toContain('The hub is stopped.')
  await gone
  expect(await answers()).toBe(false)
})

it('creates the configuration from the example and says what to change', () => {
  realNode()
  program('npm', 'exit 1')
  const { stdout } = run('--no-open')
  expect(stdout).toContain('Created fremen.config.json')
  expect(stdout).toContain('workspaceFolders, repositories and roster')
  expect(readFileSync(join(copy, 'fremen.config.json'), 'utf8')).toBe(
    readFileSync(join(copy, 'fremen.config.example.json'), 'utf8'),
  )
})

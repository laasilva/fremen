import { spawn } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { get } from 'node:http'
import { createServer, type AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { AgentDetail, HubState, Need, Said, ServerEvents, TreeNode } from './events.ts'
import { parsePulls } from './github/pulls.ts'

let root: string
beforeEach(() => void (root = mkdtempSync(join(tmpdir(), 'fremen-test-'))))
afterEach(() => rmSync(root, { recursive: true, force: true }))

const freePort = () =>
  new Promise<number>((resolve) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address() as AddressInfo
      s.close(() => resolve(port))
    })
  })

/** The server's code in a folder of its own, with or without a built page beside it. */
function program(built: boolean): string {
  cpSync(import.meta.dirname, join(root, 'server'), { recursive: true })
  if (built) {
    mkdirSync(join(root, 'web', 'dist'), { recursive: true })
    writeFileSync(join(root, 'web', 'dist', 'index.html'), 'page')
  }
  return join(root, 'server', 'main.ts')
}

/** Runs the real program, until each kind of event has come and the sources have been read. */
async function run(signals: NodeJS.Signals[] = ['SIGTERM']): Promise<{
  events: Partial<ServerEvents>
  raw: string
  talk: Said[]
  details: Record<string, AgentDetail>
  left: string[]
}> {
  const port = await freePort()
  const [bin, home, temp] = ['bin', 'home', 'temp'].map((n) => join(root, n)) as [string, string, string]
  for (const folder of [bin, join(home, '.claude', 'sessions'), join(home, '.claude', 'projects', 'p'), temp])
    mkdirSync(folder, { recursive: true })
  for (const command of ['claude', 'gh']) {
    writeFileSync(join(bin, command), `#!/bin/sh\ntouch "${join(root, `${command}-was-called`)}"\n`)
    chmodSync(join(bin, command), 0o755)
  }
  // What a real machine would have. None of it may be read.
  writeFileSync(join(home, '.claude', 'sessions', '1.json'), '{"sessionId":"demo-tomas","hostSessionId":"SECRET"}')
  writeFileSync(join(home, '.claude', 'projects', 'p', 'demo-tomas.jsonl'), 'SECRET\n')
  writeFileSync(join(home, 'fremen.config.json'), 'SECRET')

  const child = spawn(process.execPath, [program(true), `--demo=${port}`], {
    cwd: home,
    env: { HOME: home, PATH: `${bin}:${dirname(process.execPath)}`, TMPDIR: temp },
  })
  const closed = new Promise((resolve) => child.on('close', resolve))
  let raw = ''
  let talk: Said[] = []
  const details: Record<string, AgentDetail> = {}
  const events: Partial<ServerEvents> = {}
  // Signed in as fremen.sh does it: a code from the hub's socket, spent on /sign-in for a token.
  let token = ''
  const signIn = async () => {
    for (let i = 0; i < 100 && !token; i++) {
      const code = await new Promise<string>((resolve) => {
        const cli = spawn(process.execPath, [join(root, 'server', 'signin', 'cli.ts'), `--demo=${port}`, 'open'], { env: { HOME: home, PATH: '' } })
        let out = ''
        cli.stdout.on('data', (d) => (out += d))
        cli.on('close', () => resolve(out.trim()))
      })
      if (code) {
        const answer = await fetch(`http://127.0.0.1:${port}/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) })
        token = ((await answer.json()) as { token: string }).token
      } else await new Promise((resolve) => setTimeout(resolve, 100))
    }
  }
  const ready = () =>
    (events.hub?.sources.every((s) => s.lastReadAt !== null) && events.activity && Object.keys(events.activity).length > 0) ?? false
  try {
    await signIn()
    const signed = { Authorization: `Bearer ${token}` }
    for (let i = 0; i < 100 && !ready(); i++) {
      await new Promise<void>((resolve) => {
        const request = get({ host: '127.0.0.1', port, path: '/events', headers: signed }, (res) => {
          let text = ''
          res.on('data', (d) => (text += d))
          setTimeout(() => {
            res.destroy()
            raw = text
            for (const [, event, data] of text.matchAll(/event: (\w+)\ndata: (.*)\n\n/g))
              Object.assign(events, { [event!]: JSON.parse(data!) })
            resolve()
          }, 150)
        })
        request.on('error', () => setTimeout(resolve, 100))
      })
    }
    talk = (await (await fetch(`http://127.0.0.1:${port}/conversation?a=Odile&b=Tomas`, { headers: signed })).json()) as Said[]
    for (const name of ['Tomas', 'Odile', 'Kei'])
      details[name] = (await (await fetch(`http://127.0.0.1:${port}/agent?name=${name}`, { headers: signed })).json()) as AgentDetail
  } finally {
    for (const signal of signals) child.kill(signal)
    await closed
  }
  return { events, raw, talk, details, left: readdirSync(temp) }
}

const every = (n: TreeNode): TreeNode[] => [n, ...n.children.flatMap(every)]

it('reads nothing of this machine and asks GitHub nothing', async () => {
  const { events, raw, left } = await run()
  expect((events.hub as HubState).demo).toBe(true)
  expect(existsSync(join(root, 'claude-was-called'))).toBe(false)
  expect(existsSync(join(root, 'gh-was-called'))).toBe(false)
  expect(raw).not.toContain('SECRET')
  expect(raw).not.toContain('somebody typed')
  expect(raw).toContain('"folder":"apps/tools"')
  expect(raw).not.toContain('/demo/work')
  expect(left).toEqual([])
}, 30_000)

it('has every state the drawings show', async () => {
  const { events, raw, talk, details } = await run()
  const nodes = every(events.tree!)
  const agents = nodes.filter((n) => n.type === 'agent')
  expect(new Set(agents.map((a) => a.summary!.state))).toEqual(
    new Set(['trouble', 'pending', 'merged', 'none']),
  )
  expect(new Set(agents.map((a) => a.status))).toEqual(new Set(['busy', 'idle', 'closed', 'elsewhere']))
  expect(agents.some((a) => a.holds.sessions.length > 1)).toBe(true)
  expect(nodes.map((n) => n.type)).toContain('session')
  const needs = events.needs as Need[]
  expect(new Set(needs.map((n) => n.kind))).toEqual(new Set(['stopped', 'merge', 'decide', 'do', 'open']))
  // An agent that asked the owner a question is first, and what it asked is in nothing that is sent.
  expect(needs[0]).toMatchObject({ kind: 'stopped', agent: 'Ines', project: 'Orchard', stopped: { on: 'question', tool: 'AskUserQuestion' } })
  expect(nodes.find((n) => n.name === 'Ines')!.holds.stopped).toEqual((needs[0] as Extract<Need, { kind: 'stopped' }>).stopped)
  expect(raw).not.toMatch(/Invented question|Invented choice/)
  expect(JSON.stringify(details)).not.toMatch(/Invented question|Invented choice/)
  // A stack of three, one that waits for a draft, a release where titles choose it, and none elsewhere.
  const merges = needs.flatMap((n) => (n.kind === 'merge' ? n : []))
  expect(merges.some((n, i) => [0, 1, 2].every((d) => merges[i + d]?.depth === d && merges[i + d]?.pull.stands.can === (d === 0 ? 'now' : 'after')))).toBe(true)
  expect(merges.some((n) => n.pull.stands.can === 'not yet' && n.pull.stands.waits[0]!.why === 'a draft')).toBe(true)
  expect(merges.some((n) => n.pull.release?.cuts)).toBe(true)
  expect(merges.some((n) => n.pull.release === null)).toBe(true)
  // One closed reader with two drafts. Another agent's drafts wait too, and one of their readers is open.
  expect(needs.flatMap((n) => (n.kind === 'open' ? [[n.reader.name, n.reader.of, n.reader.drafts.length]] : []))).toEqual([['Kei', ['Bram'], 2]])
  const held = needs.flatMap((n) => (n.kind === 'decide' ? n.issue.holdsUp.length : []))
  expect(held[0]).toBeGreaterThan(1)
  expect(held.at(-1)).toBe(0)
  // One is open where the hub doesn't watch, and nothing else of that session is sent, nor of a stranger's beside it.
  const juno = agents.find((a) => a.name === 'Juno')!
  expect(juno).toMatchObject({ status: 'elsewhere', since: null, holds: { sessions: [] } })
  expect(events.activity!.Juno).toBeUndefined()
  expect(raw + JSON.stringify(details)).not.toMatch(/not-watched|demo-juno|demo-stranger|session elsewhere/)
  // One closed agent folds to a line, and another keeps its node.
  const closed = agents.filter((a) => a.status === 'closed')
  expect(closed.map((a) => a.summary!.state === 'none').toSorted()).toEqual([false, true])
  expect(closed.every((a) => a.since !== null && Date.now() - Date.parse(a.since) > 86_400_000)).toBe(true)
  // An idle agent with nothing back since it last wrote, and one with an answer.
  const idle = agents.filter((a) => a.status === 'idle').flatMap((a) => events.activity![a.name]?.lastWrote ?? [])
  expect(new Set(idle.map((l) => l.back))).toEqual(new Set([true, false]))
  // A conversation with a message of another day, and one from today unless it is early.
  expect(talk.some((m) => new Date(m.at).toDateString() !== new Date().toDateString())).toBe(true)
  expect(talk.length).toBeGreaterThan(1)
  const pulls = nodes.flatMap((n) => n.holds.pulls)
  expect(pulls.some((p) => p.changedSinceRead)).toBe(true)
  expect(pulls.some((p) => p.conflicts === null)).toBe(true)
  expect(pulls.some((p) => p.checks.state === 'pending')).toBe(true)
  expect(pulls.some((p) => p.agent === null)).toBe(true)
  // An agent and a project with both kinds pending, and each way an issue can stand.
  const { nodes: pending, issues } = events.pending!
  for (const id of ['agent:Tomas', 'project:Orchard']) {
    expect(pending[id]!.pulls.length, id).toBeGreaterThan(0)
    expect(pending[id]!.issues.length, id).toBeGreaterThan(0)
  }
  expect(issues.some((i) => i.assignees.length > 0 && !i.agent)).toBe(true)
  expect(issues.some((i) => i.blockedBy.some((b) => b.open && b.forOwner) && i.agent)).toBe(true)
  expect(issues.filter((i) => !i.forOwner && !i.agent && i.assignees.length === 0 && i.blockedBy.length === 0).length).toBeGreaterThan(7)
  expect(new Set(issues.flatMap((i) => i.milestone?.title ?? [])).size).toBeGreaterThan(1)
  const exchanges = Object.values(events.activity!).flatMap((a) => a.exchanges)
  expect(exchanges.some((e) => e.failed)).toBe(true)
  // An agent at work and an idle one, with their turns, their own words and each reason to know of something.
  const { Tomas, Odile, Kei } = details as Record<'Tomas' | 'Odile' | 'Kei', AgentDetail>
  expect(Tomas.sessions.map((s) => [s.folder, s.branch, s.effort])).toEqual([
    ['orchard-app', '61-share-links', 'high'],
    ['orchard-app', 'main', 'medium'],
  ])
  expect(Tomas.turns.map((t) => [t.count, t.endedAt === null])).toEqual([[31, true], [55, false]])
  expect(Odile.turns[0]!.endedAt).not.toBeNull()
  expect(Kei.sessions).toEqual([])
  expect(new Set([...Tomas.known, ...Odile.known].flatMap((k) => k.reasons))).toEqual(
    new Set(['not delivered', 'nothing back', 'a decision waits', 'waits for the owner']),
  )
  expect(Tomas.known.some((k) => k.more > 0 && k.reasons.length > 1)).toBe(true)
  // The agents' own words are in their panels' answer, and not in what every page is sent.
  expect(Tomas.reply).toMatch(/^The expiry/)
  expect(raw).not.toMatch(/The expiry is stored|Run the tests/)
  // No model holds more than this.
  const contexts = Object.values(events.spending!.agents).flatMap((a) => a.context ?? [])
  expect(Math.max(...contexts)).toBeLessThan(200_000)
  expect(Math.max(...contexts)).toBeGreaterThan(50_000)
  expect(Object.values(events.spending!.agents).some((a) => (a.week.at(-1)?.cost ?? 0) > 0)).toBe(true)
}, 30_000)

it('leaves nothing behind when its terminal is closed', async () => {
  expect((await run(['SIGHUP'])).left).toEqual([])
  // The script that started it passes the end on, so a second signal can come while it stops.
  expect((await run(['SIGHUP', 'SIGTERM'])).left).toEqual([])
}, 60_000)

it('leaves nothing behind when it cannot start', async () => {
  const temp = join(root, 'temp')
  mkdirSync(temp)
  const child = spawn(process.execPath, [program(false), `--demo=${await freePort()}`], {
    env: { HOME: root, PATH: '', TMPDIR: temp },
  })
  expect(await new Promise((resolve) => child.on('close', resolve))).toBe(1)
  expect(readdirSync(temp)).toEqual([])
})

it('has pull requests merged today, even just after midnight', async () => {
  const { demo } = await import('./demo.ts')
  vi.useFakeTimers({ now: new Date(2030, 0, 2, 0, 0, 20), toFake: ['Date'] })
  const sources = await demo(4748)
  try {
    const names = sources.config.repositories.map((r) => r.name)
    const days = parsePulls(await sources.github(), names).merged.map((p) => new Date(p.mergedAt).getDate())
    expect(days.length).toBeGreaterThan(0)
    expect(new Set(days)).toEqual(new Set([2]))
  } finally {
    vi.useRealTimers()
    await sources.end()
  }
})

it('now and then GitHub does not answer', async () => {
  const { demo } = await import('./demo.ts')
  const sources = await demo(4748)
  const answers = await Promise.allSettled([1, 2, 3].map(() => sources.github()))
  expect(answers.map((a) => a.status)).toEqual(['fulfilled', 'fulfilled', 'rejected'])
  await sources.end()
})

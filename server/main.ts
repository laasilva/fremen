import { fileURLToPath } from 'node:url'
import { ConfigError } from './config.ts'
import { demo, DEMO_PORT } from './demo.ts'
import { readPage } from './files.ts'
import { parseIssues } from './github/issues.ts'
import { parsePulls } from './github/pulls.ts'
import { Proofs } from './github/tested.ts'
import { parseUnreleased } from './github/unreleased.ts'
import { Hub } from './hub.ts'
import { poll, slowerOnceRead } from './poll.ts'
import { start, type SignIn } from './server.ts'
import { Codes } from './signin/codes.ts'
import { answering, hold } from './signin/control.ts'
import { checkFolder, ensureFolder, SignInError, socketPath, stateFolder } from './signin/folder.ts'
import { STARTING } from './signin/gate.ts'
import { Sessions, WRITE_EVERY_MS } from './signin/sessions.ts'
import { spendings } from './spending.ts'
import { bothNames, readSessions } from './sessions/read.ts'
import { machine, type Sources } from './sources.ts'
import { Stops, activities, conversation } from './transcripts/activity.ts'
import { agentDetail } from './transcripts/detail.ts'
import type { Digest } from './transcripts/digest.ts'
import { Transcripts } from './transcripts/follow.ts'

const SESSIONS_EVERY_MS = 3000
/** How many readings of the pull requests go by for one of the issues, which costs more. */
const ISSUES_EVERY = 5

const demoPort = process.argv.find((a) => a.startsWith('--demo'))?.split('=')

let sources: Sources | undefined
/** What this start has running, for one that is refused: the last begun is ended first. */
const begun: (() => unknown)[] = []
try {
  sources = demoPort
    ? await demo(Number(demoPort[1] ?? DEMO_PORT))
    : machine(process.cwd())
  const { config, sessions: readers, github, log, issues, githubEveryMs, end } = sources
  const page = readPage(fileURLToPath(new URL('../web/dist', import.meta.url)))
  const hub = new Hub(config, sources.demo)
  const names = new Set(config.roster.map((a) => a.name))
  const transcripts = new Transcripts(sources.transcripts, sources.record)
  const textOf = transcripts.text.bind(transcripts)
  let digests = new Map<string, Digest>()
  const stops = new Stops()
  const folders = config.workspaceFolders.flatMap(bothNames)
  const signIn: SignIn = { sessions: null, codes: new Codes() }
  const folderAt = (port: number) => stateFolder(process.env, demoPort ? port : null)
  // What can be known by looking is known before the port is taken.
  socketPath(folderAt(config.port))
  checkFolder(folderAt(config.port))
  const running = await start({
    port: config.port,
    hub,
    page,
    signIn,
    conversation: (a, b) => conversation(names, hub.sessions(), digests, textOf, a, b),
    agent: (name) =>
      agentDetail(name, {
        names,
        sessions: hub.sessions(),
        digests,
        folders,
        owner: config.owner,
        textOf,
        wordsOf: transcripts.words.bind(transcripts),
        now: new Date(),
      }),
  })
  begun.push(running.close)
  // Only once it has the port: a second start that finds it taken never touches the sign-in.
  const folder = folderAt(running.port)
  ensureFolder(folder)
  // The socket first, then the file: whoever holds the socket is the only one reading and writing it, so a
  // ./fremen.sh forget that ends just before is never undone by an older copy.
  let read: Sessions | null = null
  const control = await hold(socketPath(folder), (asked) =>
    read ? answering(read, signIn.codes)(asked) : { error: STARTING },
  )
  begun.push(control.close)
  const sessions = (read = Sessions.load(folder))
  signIn.sessions = sessions
  const keep = setInterval(() => sessions.flush(), WRITE_EVERY_MS / 4)
  console.log(`Fremen is at http://127.0.0.1:${running.port} (Ctrl+C stops it). ./fremen.sh open opens it in a browser.`)

  const polls = [
    poll(() => hub.refreshSessions(() => readSessions(folders, readers)), SESSIONS_EVERY_MS),
    poll(
      () =>
        hub.refreshActivity(async () => {
          const sessions = hub.sessions()
          const owned = sessions.map((s) => ({
            id: s.id,
            owner: s.name !== null && names.has(s.name) ? s.name : null,
            since: s.statusSince,
          }))
          const now = new Date()
          digests = await transcripts.read(owned, now, hub.readAt('sessions') ?? now)
          const contexts = new Map<string, number>()
          for (const { id, owner } of owned)
            if (owner)
              contexts.set(owner, Math.max(contexts.get(owner) ?? 0, digests.get(id)?.context ?? 0))
          return {
            activity: await activities(names, sessions, digests, textOf, now, stops, transcripts.helped()),
            spending: spendings(names, transcripts.used(), contexts, config.prices),
            lastOpen: transcripts.lastOpen(),
          }
        }),
      SESSIONS_EVERY_MS,
    ),
  ]
  const repositories = config.repositories.map((r) => r.name)
  const proofs = new Proofs(log)
  if (repositories.length > 0)
    polls.push(
      poll(
        () =>
          hub.refreshPulls(async () => {
            const answer = await github()
            const pulls = await proofs.check(parsePulls(answer, repositories))
            const { unreleased, problem } = parseUnreleased(answer, config.repositories)
            return { ...pulls, unreleased, problem: [pulls.problem, problem].filter(Boolean).join(' ') || null }
          }),
        githubEveryMs,
      ),
      poll(
        () => hub.refreshIssues(async () => parseIssues(await issues(repositories), repositories)),
        slowerOnceRead(() => hub.readAt('issues'), githubEveryMs, ISSUES_EVERY),
      ),
    )

  let stopping = false
  const stop = () => {
    if (stopping) return
    stopping = true
    for (const stopPolling of polls) stopPolling()
    clearInterval(keep)
    sessions.flush(true)
    void Promise.all([running.close(), control.close(), transcripts.stop().catch(() => {})])
      .then(end)
      .finally(() => process.exit(0))
  }
  // A closed terminal sends SIGHUP, and the script that started it can send SIGTERM after that.
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, stop)
} catch (error) {
  for (const end of begun.reverse()) await end()
  await sources?.end()
  const code = (error as NodeJS.ErrnoException).code
  if (error instanceof ConfigError || error instanceof SignInError) console.error(error.message)
  else if (code === 'EADDRINUSE')
    console.error('The port in fremen.config.json is already in use: stop what uses it, or choose another.')
  else if (code === 'ENOENT') console.error("The page isn't built yet: start Fremen with npm start.")
  else throw error
  process.exitCode = 1
}

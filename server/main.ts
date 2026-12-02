import { fileURLToPath } from 'node:url'
import { ConfigError, loadConfig } from './config.ts'
import { readPage } from './files.ts'
import { parsePulls } from './github/pulls.ts'
import { askGitHub } from './github/query.ts'
import { Hub } from './hub.ts'
import { poll } from './poll.ts'
import { start } from './server.ts'
import { listSessions } from './sessions/command.ts'
import { checkProcess } from './sessions/process.ts'
import { bothNames, readSessions } from './sessions/read.ts'
import { claudeFolder, readRecorded } from './sessions/registry.ts'
import { activities, conversation } from './transcripts/activity.ts'
import type { Digest } from './transcripts/digest.ts'
import { Transcripts } from './transcripts/follow.ts'

const SESSIONS_EVERY_MS = 3000

try {
  const config = loadConfig(process.cwd())
  const page = readPage(fileURLToPath(new URL('../web/dist', import.meta.url)))
  const hub = new Hub(config)
  const names = new Set(config.roster.map((a) => a.name))
  const transcripts = new Transcripts(claudeFolder(), 'local/transcripts.json')
  const textOf = transcripts.text.bind(transcripts)
  let digests = new Map<string, Digest>()
  const running = await start({
    port: config.port,
    hub,
    page,
    conversation: (a, b) => conversation(names, hub.sessions(), digests, textOf, a, b),
  })
  console.log(`Fremen is at http://127.0.0.1:${running.port} (Ctrl+C stops it)`)

  const folders = config.workspaceFolders.flatMap(bothNames)
  const readers = {
    list: listSessions,
    recorded: (pid: number) => readRecorded(claudeFolder(), pid),
    check: checkProcess,
  }
  const polls = [
    poll(() => hub.refreshSessions(() => readSessions(folders, readers)), SESSIONS_EVERY_MS),
    poll(
      () =>
        hub.refreshActivity(async () => {
          const sessions = hub.sessions()
          digests = await transcripts.read(sessions.map((s) => s.id))
          return activities(names, sessions, digests, textOf)
        }),
      SESSIONS_EVERY_MS,
    ),
  ]
  const repositories = config.repositories.map((r) => r.name)
  if (repositories.length > 0)
    polls.push(
      poll(
        () =>
          hub.refreshPulls(async () =>
            parsePulls(await askGitHub(repositories), repositories),
          ),
        config.githubEverySeconds * 1000,
      ),
    )

  const stop = () => {
    for (const stopPolling of polls) stopPolling()
    void running.close().then(() => process.exit(0))
  }
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
} catch (error) {
  const code = (error as NodeJS.ErrnoException).code
  if (error instanceof ConfigError) console.error(error.message)
  else if (code === 'EADDRINUSE')
    console.error('The port in fremen.config.json is already in use: stop what uses it, or choose another.')
  else if (code === 'ENOENT') console.error("The page isn't built yet: start Fremen with npm start.")
  else throw error
  process.exitCode = 1
}

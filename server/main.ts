import { fileURLToPath } from 'node:url'
import { ConfigError, loadConfig } from './config.ts'
import { readPage } from './files.ts'
import { Hub } from './hub.ts'
import { poll } from './poll.ts'
import { start } from './server.ts'
import { listSessions } from './sessions/command.ts'
import { checkProcess } from './sessions/process.ts'
import { bothNames, readSessions } from './sessions/read.ts'
import { claudeFolder, readRecorded } from './sessions/registry.ts'

const SESSIONS_EVERY_MS = 3000

try {
  const config = loadConfig(process.cwd())
  const page = readPage(fileURLToPath(new URL('../web/dist', import.meta.url)))
  const hub = new Hub(config)
  const running = await start({ port: config.port, hub, page })
  console.log(`Fremen is at http://localhost:${running.port} (Ctrl+C stops it)`)

  const folders = config.workspaceFolders.flatMap(bothNames)
  const readers = {
    list: listSessions,
    recorded: (pid: number) => readRecorded(claudeFolder(), pid),
    check: checkProcess,
  }
  const stopPolling = poll(
    () => hub.refreshSessions(() => readSessions(folders, readers)),
    SESSIONS_EVERY_MS,
  )

  const stop = () => {
    stopPolling()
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

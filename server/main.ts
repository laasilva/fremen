import { fileURLToPath } from 'node:url'
import { ConfigError, loadConfig } from './config.ts'
import { readPage } from './files.ts'
import { Hub } from './hub.ts'
import { start } from './server.ts'

try {
  const config = loadConfig(process.cwd())
  const page = readPage(fileURLToPath(new URL('../web/dist', import.meta.url)))
  const running = await start({ port: config.port, hub: new Hub(config), page })
  console.log(`Fremen is at http://localhost:${running.port} (Ctrl+C stops it)`)

  const stop = () => void running.close().then(() => process.exit(0))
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

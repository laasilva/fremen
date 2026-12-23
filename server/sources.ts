import { loadConfig, type Config } from './config.ts'
import { issuesQuery } from './github/issues.ts'
import { askGitHub, buildQuery } from './github/query.ts'
import { readLog } from './github/tested.ts'
import { listSessions } from './sessions/command.ts'
import { checkProcess } from './sessions/process.ts'
import type { Readers } from './sessions/read.ts'
import { claudeFolder, readRecorded } from './sessions/registry.ts'

/** Everything the hub reads. The demo has its own, and the rest of the hub can't tell them apart. */
export type Sources = {
  config: Config
  demo: boolean
  sessions: Readers
  github: () => Promise<string>
  /** The log of one job of a run. */
  log: (repository: string, job: number) => Promise<string | null>
  /** Every open issue, which costs more and is asked less often. */
  issues: (repositories: string[]) => Promise<string>
  githubEveryMs: number
  /** The folder that holds `projects/`, with the transcripts. */
  transcripts: string
  /** The hub's own record of how far each was read. */
  record: string
  /** Removes what the sources made for themselves. */
  end: () => Promise<void>
}

/** This machine: `claude`, Claude Code's own files, and GitHub through `gh`. */
export function machine(directory: string): Sources {
  const config = loadConfig(directory)
  return {
    config,
    demo: false,
    sessions: {
      list: listSessions,
      recorded: (pid) => readRecorded(claudeFolder(), pid),
      check: checkProcess,
    },
    github: () => askGitHub(buildQuery(config.repositories)),
    log: readLog,
    issues: (repositories) => askGitHub(issuesQuery(repositories)),
    githubEveryMs: config.githubEverySeconds * 1000,
    transcripts: claudeFolder(),
    record: 'local/transcripts.json',
    end: async () => {},
  }
}

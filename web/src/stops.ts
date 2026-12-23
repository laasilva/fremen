import type { Need, Stopped } from '../../server/events.ts'
import { roughly } from './ago.ts'

/** An agent of no project works across all of them, as the canvas says. */
export const ACROSS = 'Across every project'

export type StoppedNeed = Extract<Need, { kind: 'stopped' }>

/** What each kind of stop is called: in a row's facts, and in a notice. One the hub has no word for has none. */
export const WHAT: Record<Stopped['on'], string | null> = {
  question: 'a question',
  plan: 'a plan to approve',
  permission: 'a permission',
  screen: 'something open on its screen',
  unknown: null,
}

/** "Odile asked a question", "Tomas wants to run Bash". */
export function titleOfStop(agent: string, { on, tool }: Stopped): string {
  if (on === 'question') return `${agent} asked a question`
  if (on === 'plan') return `${agent} has a plan to approve`
  if (on === 'permission') return tool ? `${agent} wants to run ${tool}` : `${agent} needs a permission`
  return on === 'screen' ? `${agent} has something open on its screen` : `${agent} is stopped on you`
}

/** The notice's second line: "A permission, to run Bash". */
export function noticeOf({ on, tool }: Stopped): string {
  const what = WHAT[on]
  if (!what) return 'Answer in its session'
  return `${what[0]!.toUpperCase()}${what.slice(1)}${on === 'permission' && tool ? `, to run ${tool}` : ''}`
}

/** The node's line, with the tool apart: "Asked with AskUserQuestion", "Wants to run Bash". */
export function stopLine({ on, tool }: Stopped): [before: string, tool: string] {
  if (on === 'permission') return tool ? ['Wants to run ', tool] : ['Needs a permission', '']
  if (on === 'screen') return ['Something is open on its screen', '']
  if (on === 'unknown') return ['', '']
  return tool ? ['Asked with ', tool] : ['Asked a question', '']
}

/** The amber block's words, the same on the node and in the panel. */
export const blockOf = ({ since }: Stopped, now: number) => (since ? `Stopped on you · ${roughly(since, now)}` : 'Stopped on you')

export const answerIn = (agent: string) => `Answer in ${agent}'s session`

/** Its row's line of facts: where, what, and for how long. */
export const stopFacts = ({ project, stopped }: StoppedNeed, now: number) =>
  [project ?? ACROSS, WHAT[stopped.on], stopped.since && roughly(stopped.since, now)].filter(Boolean).join(' · ')

import type { Need, Stopped } from '../../server/events.ts'
import { clock, duration, roughly } from './ago.ts'
import { Words } from './Canvas.tsx'
import { Fact } from './IssueFacts.tsx'

/** An agent of no project works across all of them, as the canvas says. */
const ACROSS = 'Across every project'

export type StoppedNeed = Extract<Need, { kind: 'stopped' }>

/** "Odile asked a question", or "Odile has a plan to approve". */
export const titleOfStop = (agent: string, { on }: Stopped) =>
  on === 'plan' ? `${agent} has a plan to approve` : `${agent} asked a question`

export const whatOf = ({ on }: Stopped) => (on === 'plan' ? 'a plan to approve' : 'a question')

export const answerIn = (agent: string) => `Answer in ${agent}'s session`

/** Its row's line of facts: where, what, and for how long. */
export const stopFacts = ({ project, stopped }: StoppedNeed, now: number) =>
  `${project ?? ACROSS} · ${whatOf(stopped)} · ${roughly(stopped.since, now)}`

/** The amber block, on the node and in the panel. */
export const StopBlock = ({ stopped, now }: { stopped: Stopped; now: number }) => (
  <span className="fr-words">
    <Words parts={[{ text: `Stopped on you · ${roughly(stopped.since, now)}`, forYou: true }]} />
  </span>
)

/** What the session's record says, and only that: never what was asked. */
export function StoppedFacts({ need, now }: { need: StoppedNeed; now: number }) {
  const { agent, stopped } = need
  return (
    <>
      <h3 className="fr-item-title">{titleOfStop(agent, stopped)}</h3>
      <p className="fr-mono fr-dim">{agent} · {need.project ?? ACROSS}</p>
      <dl className="fr-facts">
        <Fact name="State" from={`Its session's record ends with a call to ${stopped.tool}, and nothing after it.`}>
          Stopped on you for {duration(stopped.since, now)}
        </Fact>
        <Fact name="Asked" from="What it asked stays in its session. Fremen doesn't show it.">
          With <span className="fr-mono">{stopped.tool}</span> at {clock(stopped.since, now)}
        </Fact>
        <Fact name="Answer" from="Fremen only reads. It can't answer for you.">
          In {agent}'s session
        </Fact>
      </dl>
    </>
  )
}

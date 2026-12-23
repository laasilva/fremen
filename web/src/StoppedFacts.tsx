import type { Stopped } from '../../server/events.ts'
import { clock, duration } from './ago.ts'
import { Words } from './Canvas.tsx'
import { Fact } from './IssueFacts.tsx'
import { ACROSS, blockOf, stopLine, titleOfStop, WHAT, type StoppedNeed } from './stops.ts'

/** The amber block, on the node and in the panel. */
export const StopBlock = ({ stopped, now }: { stopped: Stopped; now: number }) => (
  <span className="fr-words">
    <Words parts={[{ text: blockOf(stopped, now), forYou: true }]} />
  </span>
)

const KEPT = "Fremen shows a tool's name and never what it was given."
const KEPT_BUT = "Fremen shows the tool's name and the agent's own line about it, never the command itself."

/** What the hub says of it below the block, in the panel. Never what was asked. `own`: the agent's line follows. */
export function StopSays({ stopped, own, now }: { stopped: Stopped; own: boolean; now: number }) {
  const [before, tool] = stopLine(stopped)
  const at = stopped.since && ` at ${clock(stopped.since, now)}`
  const asks = stopped.on === 'question' || stopped.on === 'plan'
  return (
    before && (
      <p>
        {before}
        {tool && <span className="fr-mono">{tool}</span>}
        {at && (stopped.on === 'permission' ? `, asked${at}` : at)}. {asks && 'What it asked stays in its session.'}
        {stopped.on === 'permission' && (own ? KEPT_BUT : KEPT)}
      </p>
    )
  )
}

/** What the session's record or Claude Code says, and only that: never what was asked. */
export function StoppedFacts({ need, now }: { need: StoppedNeed; now: number }) {
  const { agent, stopped } = need
  const { on, tool, since } = stopped
  const recorded = tool && on !== 'permission'
  return (
    <>
      <h3 className="fr-item-title">{titleOfStop(agent, stopped)}</h3>
      <p className="fr-mono fr-dim">{agent} · {need.project ?? ACROSS}</p>
      <dl className="fr-facts">
        <Fact
          name="State"
          from={
            recorded
              ? `Its session's record ends with a call to ${tool}, and nothing after it.`
              : `Claude Code says that its session waits${on === 'unknown' ? ', and not for what in a way Fremen knows' : ` for ${WHAT[on]}`}.`
          }
        >
          Stopped on you{since && ` for ${duration(since, now)}`}
        </Fact>
        {on === 'permission' && tool && (
          <Fact name="Wants" from={KEPT}>
            To run <span className="fr-mono">{tool}</span>
          </Fact>
        )}
        {recorded && since && (
          <Fact name="Asked" from="What it asked stays in its session. Fremen doesn't show it.">
            With <span className="fr-mono">{tool}</span> at {clock(since, now)}
          </Fact>
        )}
        <Fact name="Answer" from="Fremen only reads. It can't answer for you.">
          In {agent}'s session
        </Fact>
      </dl>
    </>
  )
}

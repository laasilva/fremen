import { useEffect, useState } from 'react'
import type { Activity, Said, Status } from '../../server/events.ts'
import { ago, duration } from './ago.ts'

const QUIET_AFTER = 10 * 60_000

/**
 * When an agent went quiet: in a turn, with no tool call for 10 minutes and none running. It is the
 * time of its last call, or null when it isn't quiet.
 */
export function quietSince(
  status: Status | null,
  activity: Activity | undefined,
  now: number,
): string | null {
  const last = activity?.calls[0]
  if (status !== 'busy' || !last || activity.calls.some((c) => c.end === null)) return null
  const at = last.end ?? last.at
  return now - Date.parse(at) > QUIET_AFTER ? at : null
}

/** A tool of an MCP server is recorded as `mcp__server__tool`. On a node its own name is enough. */
const ownName = (tool: string) =>
  tool.startsWith('mcp__') ? tool.slice(tool.lastIndexOf('__') + 2) || tool : tool

/**
 * What an agent is doing: a tool's name and time, and nothing a tool was given. The name is a part of
 * its own, because it is the only one a node may cut.
 */
export function doing(
  activity: Activity | undefined,
  now: number,
): [before: string, tool: string, after: string] | null {
  const running = activity?.calls.find((c) => c.end === null)
  if (running) return ['Running ', ownName(running.name), ` for ${duration(running.at, now)}`]
  const last = activity?.calls[0]
  return last ? ['Last tool: ', ownName(last.name), `, ${ago(last.at, now)}`] : null
}

/** Today from midnight to midnight, in the five-minute parts something happened in. */
export const Strip = ({ parts }: { parts: number[] }) => (
  <svg className="strip" viewBox="0 0 288 6" preserveAspectRatio="none" role="img">
    <title>{`Active in ${parts.length} five-minute parts of today`}</title>
    {parts.map((p) => (
      <rect key={p} x={p} width={1} height={6} />
    ))}
  </svg>
)

type Props = { activity: Activity; now: number; talk: (other: string) => void }

export function ActivitySection({ activity, now, talk }: Props) {
  const { calls, lastHour, strip, exchanges, others } = activity
  return (
    <>
      <section>
        <h3>Activity</h3>
        <Strip parts={strip} />
        <p>
          {lastHour} {lastHour === 1 ? 'tool call' : 'tool calls'} in the last hour
        </p>
        <ul>
          {calls.map((c) => (
            <li key={c.at + c.name}>
              {c.name} · {c.end ? ago(c.at, now) : `running for ${duration(c.at, now)}`}
            </li>
          ))}
        </ul>
      </section>
      {(exchanges.length > 0 || others > 0) && (
        <section>
          <h3>Messages with other agents</h3>
          <ul>
            {exchanges.map((e) => (
              <li key={e.with}>
                <button type="button" data-opens={e.with} onClick={() => talk(e.with)}>
                  {e.out ? `To ${e.with}` : `From ${e.with}`}
                </button>{' '}
                {ago(e.at, now)} · {e.count} in all
                {e.failed && <span className="trouble"> · Could not be delivered</span>}
                <div>{e.firstLine}</div>
              </li>
            ))}
          </ul>
          {others > 0 && (
            <p>
              {others === 1
                ? "1 message with a session the roster doesn't name isn't shown."
                : `${others} messages with sessions the roster doesn't name aren't shown.`}
            </p>
          )}
        </section>
      )}
    </>
  )
}

export function Messages({ said, now }: { said: Said[]; now: number }) {
  return (
    <>
      <ul className="talk">
        {said.map((m) => (
          <li key={m.at + m.from}>
            <strong>{m.from}</strong> {ago(m.at, now)}
            {m.failed && <span className="trouble"> · Could not be delivered</span>}
            <div className="said">{m.text}</div>
          </li>
        ))}
      </ul>
      <p>
        These are messages one agent sent another. Nothing a person typed to an agent appears here or
        anywhere else.
      </p>
    </>
  )
}

/** The messages between two agents, asked for when it opens and again when a new one is counted. */
export function Conversation({ a, b, count, now }: { a: string; b: string; count: number; now: number }) {
  const [said, setSaid] = useState<Said[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let wanted = true
    fetch(`/conversation?${new URLSearchParams({ a, b })}`)
      .then((r) => (r.ok ? (r.json() as Promise<Said[]>) : Promise.reject(new Error())))
      .then(
        (messages) => {
          if (wanted) setSaid(messages)
        },
        () => {
          if (wanted) setFailed(true)
        },
      )
    return () => {
      wanted = false
    }
  }, [a, b, count])
  if (failed) return <p className="trouble">The conversation could not be read.</p>
  return said ? <Messages said={said} now={now} /> : <p>Reading…</p>
}

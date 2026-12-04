import { ask } from './signin.ts'
import { useEffect, useState, type ReactNode } from 'react'
import type { Activity, Said, Status } from '../../server/events.ts'
import { clock, dateOf, roughly, roughlyAgo, timeOf } from './ago.ts'
import { Heading } from './Heading.tsx'
import { Mark } from './Mark.tsx'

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
 * its own, because it is the only one a node may cut. The time is said as a row says it, so it never
 * takes the room the name needs.
 */
export function doing(
  activity: Activity | undefined,
  now: number,
): [before: string, tool: string, after: string] | null {
  const running = activity?.calls.find((c) => c.end === null)
  if (running) return ['Running ', ownName(running.name), ` for ${roughly(running.at, now)}`]
  const last = activity?.calls[0]
  return last ? ['Last tool: ', ownName(last.name), `, ${roughlyAgo(last.at, now)}`] : null
}

/** Who an idle agent last wrote to. It claims a message sent and none recorded after it, and no more. */
export function wrote(status: Status | null, activity: Activity | undefined, now: number): string | null {
  const last = activity?.lastWrote
  if (status !== 'idle' || !last) return null
  const date = dateOf(last.at, now)
  const when = `${date ? `on ${date} ` : ''}at ${timeOf(last.at)}`
  return `Last wrote to ${last.to} ${when}.${last.back ? '' : ' Nothing back since.'}`
}

const PART = 5 * 60_000
const PARTS = 288
/** Three parts with nothing in them are fifteen minutes. */
const BREAK = 3
const midnight = (now: number) => new Date(now).setHours(0, 0, 0, 0)
const partOf = (now: number) => Math.min(PARTS - 1, Math.floor((now - midnight(now)) / PART))

/** The strip of the day, for someone who can't read it by sight. */
export function dayWords(parts: number[], now: number): string {
  const first = parts[0]
  const last = parts.at(-1)
  if (first === undefined || last === undefined) return 'Nothing recorded today'
  const time = (part: number) => timeOf(new Date(midnight(now) + part * PART).toISOString())
  const breaks = parts.filter((p, i) => i > 0 && p - parts[i - 1]! > BREAK).length
  return [
    `Active today from ${time(first)} ${last >= partOf(now) - 1 ? 'until now' : `to ${time(last + 1)}`}`,
    breaks > 0 && `, with ${breaks} ${breaks === 1 ? 'break' : 'breaks'} of 15 minutes or more`,
  ]
    .filter(Boolean)
    .join('')
}

const LAMPS = 48
/** Five-minute parts in a lamp, which is half an hour. */
const IN_LAMP = PARTS / LAMPS

/**
 * Today from midnight to midnight, a lamp for each half hour: lit when something happened, a tall one at
 * now, and the hours to come left open. `said` is true where the words stand beside it.
 */
export function Strip({ parts, now, said = false }: { parts: number[]; now: number; said?: boolean }) {
  const here = Math.floor(partOf(now) / IN_LAMP)
  const lit = new Set(parts.map((p) => Math.floor(p / IN_LAMP)))
  const name = said ? { 'aria-hidden': true } : { role: 'img', 'aria-label': dayWords(parts, now) }
  const kind = (i: number) => (i === here ? 'now' : i > here ? 'later' : lit.has(i) ? 'on' : undefined)
  return (
    <span className="fr-strip" {...name}>
      {Array.from({ length: LAMPS }, (_, i) => (
        <i key={i} className={kind(i)} />
      ))}
    </span>
  )
}

type Props = {
  activity: Activity
  now: number
  talk: (other: string) => void
  /** The calls by turn, once the panel has asked for them. Until then they are the last few. */
  turns?: ReactNode
}

export function ActivitySection({ activity, now, talk, turns }: Props) {
  const { calls, lastHour, strip, exchanges, others } = activity
  return (
    <>
      <section>
        <Heading count={`${lastHour} ${lastHour === 1 ? 'tool call' : 'tool calls'} in the last hour`}>Activity</Heading>
        <div>
          <Strip parts={strip} now={now} said />
          <div className="fr-hours" aria-hidden="true">
            {['00', '06', '12', '18', '24'].map((hour) => (
              <span key={hour}>{hour}</span>
            ))}
          </div>
        </div>
        <p className="quiet">{dayWords(strip, now)}</p>
        {turns ?? (
          <ul className="fr-rows" aria-label="Tool calls">
            {calls.map((c) => (
              <li key={c.at + c.name} className="fr-between fr-mono">
                <span className="whole">{c.name}</span>{' '}
                <span className="fr-dim">{c.end ? roughlyAgo(c.at, now) : `running for ${roughly(c.at, now)}`}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {(exchanges.length > 0 || others > 0) && (
        <section>
          <Heading count={`${exchanges.length} ${exchanges.length === 1 ? 'agent' : 'agents'}`}>Messages</Heading>
          <ul className="fr-rows" aria-label="Messages">
            {exchanges.map((e) => (
              <li key={e.with} className="fr-row">
                <div>
                  <button type="button" className="fr-row-title" data-opens={e.with} onClick={() => talk(e.with)}>
                    {/* "From" would say that it arrived. */}
                    {e.out ? `To ${e.with}` : e.failed ? `${e.with} wrote` : `From ${e.with}`}
                  </button>{' '}
                  <span className="fr-mono fr-dim">{roughlyAgo(e.at, now)}</span>
                  {e.failed && <span className="fr-w-bad"> · Could not be delivered</span>}
                  <span className="fr-mono fr-dim"> · {e.count} in all</span>
                  <div className="fr-words">{e.firstLine}</div>
                </div>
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

/** The other agent's on the left, and the panel's own agent's on the right. */
export function Messages({ own, said, now }: { own: string; said: Said[]; now: number }) {
  return (
    <>
      <ul className="talk" aria-label="The conversation">
        {said.map((m) => (
          <li key={m.at + m.from} className={m.from === own ? 'own' : 'other'}>
            <strong>{m.from}</strong> <time dateTime={m.at}>{clock(m.at, now)}</time>
            {m.failed && <span className="fr-w-bad"> · Could not be delivered</span>}
            <div className="said">{m.text}</div>
          </li>
        ))}
      </ul>
      <p className="quiet">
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
    ask(`/conversation?${new URLSearchParams({ a, b })}`)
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
  if (failed) return <p className="fr-w-bad">
        <Mark of="trouble" /> The conversation could not be read.
      </p>
  return said ? <Messages own={a} said={said} now={now} /> : <p>Reading…</p>
}

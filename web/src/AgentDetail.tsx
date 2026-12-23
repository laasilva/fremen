import { ask } from './signin.ts'
import { useEffect, useState, type ReactNode } from 'react'
import type { Activity, AgentDetail, Known, OpenIssue, Reason, Status, Stopped, Turn } from '../../server/events.ts'
import { doing, wrote } from './Activity.tsx'
import { clock, duration, roughly, roughlyAgo } from './ago.ts'
import { Heading } from './Heading.tsx'
import { keyOf } from './kinds.ts'
import { Part, type Rows } from './PendingKinds.tsx'
import { shortName } from './standing.ts'
import { stateWords } from './State.tsx'
import { StopBlock, StopSays } from './StoppedFacts.tsx'

/**
 * What the panel asks for when it opens, and again when the agent did something or a minute has passed.
 * The agent's own words come only here, and not in what the canvas is sent.
 */
export function useDetail(name: string | null, status: Status | null, activity: Activity | undefined, now: number) {
  const [got, setGot] = useState<{ name: string; detail: AgentDetail } | null>(null)
  const did = JSON.stringify([status, activity?.calls, activity?.exchanges, Math.floor(now / 60_000)])
  useEffect(() => {
    if (name === null) return
    let wanted = true
    ask(`/agent?${new URLSearchParams({ name })}`)
      .then((r) => (r.ok ? (r.json() as Promise<AgentDetail>) : null))
      .then((detail) => {
        if (wanted && detail) setGot({ name, detail })
      })
      // The panel keeps what it had. The bar says when the hub doesn't answer.
      .catch(() => {})
    return () => {
      wanted = false
    }
  }, [name, did])
  return got?.name === name ? got!.detail : null
}

/**
 * The issue a branch names by its number, in the repository whose name is in the folder. With several
 * that fit it is none of them.
 */
export function issueOfBranch(branch: string | null, folder: string | null, issues: OpenIssue[]): OpenIssue | null {
  const number = /(?:^|[/_-])0*(\d+)(?=$|[/_-])/.exec(branch ?? '')?.[1]
  if (!number || !folder) return null
  const names = folder.toLowerCase().split('/')
  const fits = issues.filter((i) => {
    const repository = i.repository.split('/')[1]!.toLowerCase()
    return i.number === Number(number) && names.some((n) => n === repository || n.startsWith(`${repository}-`))
  })
  return fits.length === 1 ? fits[0]! : null
}

const place = (folder: string | null, branch: string | null, join: string) =>
  [folder ?? 'Outside the workspace folders', branch].filter(Boolean).join(join)
const model = (s: AgentDetail['sessions'][number], join: string) =>
  s.model ? [s.model, s.effort && `effort ${s.effort}`].filter(Boolean).join(join) : 'Model not recorded yet'

/** Where it works, on what, and since when. */
export function About({ detail: { sessions }, issues, now }: { detail: AgentDetail; issues: OpenIssue[]; now: number }) {
  const [first] = sessions
  if (!first) return null
  const issue = issueOfBranch(first.branch, first.folder, issues)
  const started = sessions.flatMap((s) => s.startedAt ?? []).toSorted()[0]
  const since = started && `${sessions.length > 1 ? 'the first since' : 'since'} ${clock(started, now)}`
  return (
    <dl className="fr-facts">
      <dt>Working in</dt>
      <dd>
        {place(first.folder, first.branch, ', on branch ')}
        {issue && (
          <small>
            {issue.title} · {shortName(issue)}
          </small>
        )}
      </dd>
      <dt>Model</dt>
      <dd>{model(first, ', ')}</dd>
      <dt>Sessions</dt>
      <dd>{[`${sessions.length} open`, since].filter(Boolean).join(', ')}</dd>
    </dl>
  )
}

const calls = (n: number) => `${n} ${n === 1 ? 'tool call' : 'tool calls'}`
const ran = (t: Turn) => `ran ${duration(t.startedAt, Date.parse(t.endedAt!))}`

/** A turn in one line: the one that runs, or the last one. */
export function turnLine(t: Turn, now: number): string {
  const parts = t.endedAt
    ? ['The last turn', `ended ${clock(t.endedAt, now)}`, ran(t), calls(t.count)]
    : ['This turn', `since ${clock(t.startedAt, now)}`, calls(t.count), t.mostly.length > 0 && `mostly ${t.mostly.join(' and ')}`]
  return parts.filter(Boolean).join(' · ')
}

/** The one call that a stop is on. */
const isStop = (stopped: Stopped, c: Turn['calls'][number]) => c.name === stopped.tool && c.at === stopped.call

type NowProps = { name: string; status: Status; detail: AgentDetail | null; activity: Activity | undefined; now: number }

/** What it is doing this minute. A closed agent has none. */
export function NowSection({ name, status, detail, activity, now }: NowProps) {
  if (status === 'closed' || status === 'unknown') return null
  const turn = detail?.turns[0]
  // What runs is from all of its sessions, and the words from the busiest. They go together only for one call.
  const runs = activity?.calls.find((c) => c.end === null)
  const running = turn?.calls.find((c) => c.end === null && c.at === runs?.at && c.name === runs.name)
  const idle = wrote(status, activity, now)
  const does = idle || activity?.stopped ? null : doing(activity, now)
  const stopped = activity?.stopped
  const wanted = stopped?.on === 'permission' ? turn?.calls.find((c) => isStop(stopped, c)) : undefined
  if (!detail?.reply && !idle && !does && !turn && !stopped) return null
  return (
    <section>
      <Heading>Now</Heading>
      {stopped && (
        <>
          <StopBlock stopped={stopped} now={now} />
          <StopSays stopped={stopped} own={!!wanted?.words} now={now} />
          {wanted?.words && (
            <div className="fr-own">
              <span className="fr-label">{name} says of the command</span>
              <q>{wanted.words}</q>
            </div>
          )}
          <p>Answer in its session.</p>
        </>
      )}
      {detail?.reply && (
        <div className="fr-own">
          <span className="fr-label">Its last reply, first line</span>
          <q>{detail.reply}</q>
        </div>
      )}
      {idle && <p>{idle}</p>}
      {does && (
        <p>
          {does[0]}
          <span className="fr-mono">{does[1]}</span>
          {does[2]}.{running?.words && <q className="own-words">{running.words}</q>}
        </p>
      )}
      {turn && <p className="fr-mono fr-dim">{turnLine(turn, now)}</p>}
    </section>
  )
}

/** Two are facts, and the two that start with "Says" are the message's own claim, which nothing checks. */
const TAG: Record<Exclude<Reason, 'nothing back'>, string> = {
  'not delivered': 'Could not be delivered',
  'a decision waits': 'Says a decision waits',
  'waits for the owner': 'Says it waits for you',
}
const SEVEN = 7

/** Conversations the rules pick a message of. Never amber: nothing here is the owner's turn. */
export function WorthKnowing({ known, rows, talk }: { known: Known[]; rows: Rows; talk: Talk }) {
  if (known.length === 0) return null
  const { now } = rows
  const draw = (k: Known) => {
    const opens = `known:${k.with}`
    const recent = now - Date.parse(k.at) < 3_600_000
    return (
      <li key={opens} className="fr-row">
        <div>
          {k.reasons.map((r) => (
            <span key={r} className={`fr-tag${r === 'not delivered' ? ' bad' : ''}`}>
              {r === 'nothing back' ? `Nothing back for ${roughly(k.silentSince ?? k.at, now)}` : TAG[r]}
            </span>
          ))}{' '}
          <span className="together">
            <button type="button" className="fr-row-title" data-opens={opens} onClick={() => talk(k.with, opens)}>
              With {k.with}
            </button>
            <span className="fr-mono fr-dim"> · {recent ? roughlyAgo(k.at, now) : clock(k.at, now)}</span>
          </span>
          <div className="fr-words">{k.firstLine}</div>
          {k.more > 0 && <span className="fr-row-facts">and {k.more} more in this conversation</span>}
        </div>
      </li>
    )
  }
  const earlier = known.slice(SEVEN)
  return (
    <section>
      <Heading count={known.length}>Worth knowing</Heading>
      <p className="quiet">
        Conversations from the last two days where a message could not be delivered, got nothing back in
        four hours, or says in its first sentence that a decision or something else waits for you. Picked by
        these rules, not by reading them.
      </p>
      <ul className="fr-rows" aria-label="Worth knowing">{known.slice(0, SEVEN).map(draw)}</ul>
      {earlier.length > 0 && (
        <Part rows={rows} name="Earlier" count={earlier.length} at={keyOf('known', 'Earlier')} closed>
          <ul className="fr-rows" aria-label="Worth knowing, earlier">{earlier.map(draw)}</ul>
        </Part>
      )}
    </section>
  )
}

/** Opens the conversation with another agent, from the button named `opens`. */
export type Talk = (other: string, opens?: string) => void

const OPEN_CALLS = 4

/** The tool calls by turn: the last four of the latest, and the rest closed. The call a stop is on has no answer, not a run. */
export function Turns({ turns: [latest, before], rows, stopped = null }: { turns: Turn[]; rows: Rows; stopped?: Stopped | null }) {
  if (!latest) return null
  const { now } = rows
  const waits = (c: Turn['calls'][number]) => !!stopped && isStop(stopped, c)
  const list = (some: Turn['calls'], name: string) => (
    <ul className="fr-rows calls" aria-label={`Tool calls, ${name}`}>
      {some.map((c) => (
        <li key={c.id} className="fr-call">
          <span className="fr-mono whole">{c.name}</span>
          <span className="fr-mono fr-dim">{c.end ? roughlyAgo(c.at, now) : waits(c) ? `no answer for ${roughly(c.at, now)}` : `running ${roughly(c.at, now)}`}</span>
          {c.words && <q>{c.words}</q>}
        </li>
      ))}
    </ul>
  )
  const cut = (t: Turn): ReactNode =>
    t.count > t.calls.length && <p className="quiet">The last {t.calls.length} are listed.</p>
  const runs = latest.endedAt === null
  const earlier = latest.count - OPEN_CALLS
  return (
    <>
      <Part rows={rows} name={runs ? 'This turn' : 'The last turn'} count={latest.count} at="" closed={false}>
        {list(latest.calls.slice(0, OPEN_CALLS), 'the latest')}
      </Part>
      {earlier > 0 && (
        <Part
          rows={rows}
          name={`Earlier in ${runs ? 'this' : 'that'} turn`}
          count={earlier}
          at={keyOf('turn', 'earlier')}
          closed
        >
          {list(latest.calls.slice(OPEN_CALLS), 'earlier in the turn')}
          {cut(latest)}
        </Part>
      )}
      {before && (
        <>
          <Part rows={rows} name="The turn before" count={before.count} at={keyOf('turn', 'before')} closed>
            {list(before.calls, 'the turn before')}
            {cut(before)}
          </Part>
          {before.endedAt && (
            <p className="fr-mono fr-dim calls">
              Ended {clock(before.endedAt, now)} · {ran(before)}
            </p>
          )}
        </>
      )}
    </>
  )
}

/** One row for each open session. */
export function SessionRows({ detail: { sessions }, now }: { detail: AgentDetail; now: number }) {
  if (sessions.length === 0) return null
  return (
    <section>
      <Heading count={sessions.length}>Sessions</Heading>
      <ul className="fr-rows" aria-label="Sessions">
        {sessions.map((s) => (
          <li key={s.id} className="fr-row">
            <div>
              <span className="fr-row-title">{stateWords({ status: s.status, since: s.since, now })}</span>
              <span className="fr-row-facts">
                {[s.startedAt && `Started ${clock(s.startedAt, now)}`, model(s, ' · ')].filter(Boolean).join(' · ')}
              </span>
              <span className="fr-row-note">{place(s.folder, s.branch, ' · ')}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

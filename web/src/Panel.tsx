import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Activity, AgentDetail, Need, OpenIssue, OpenPull, SessionInfo, Spendings, TreeNode } from '../../server/events.ts'
import { ActivitySection, Conversation } from './Activity.tsx'
import { About, NowSection, SessionRows, Turns, WorthKnowing, type Talk } from './AgentDetail.tsx'
import { ago } from './ago.ts'
import { Heading } from './Heading.tsx'
import { groupParts, itemOf, shortFolder } from './holding.ts'
import { IssueFacts } from './IssueFacts.tsx'
import { faceOf, openedOn, toggled, type pendingOn } from './kinds.ts'
import { Mark, Out } from './Mark.tsx'
import { IssuesSection, PullsSection, type Rows } from './PendingKinds.tsx'
import { SpendingSection } from './Spending.tsx'
import { checks, shortName, standing } from './standing.ts'
import { State } from './State.tsx'
import type { View } from './steps.ts'

/** Its facts in lines: where it stands, its checks and age, and its trouble on a line of its own. */
export function PullText({ pull, now, whose = null }: { pull: OpenPull; now: number; whose?: string | null }) {
  const failed = pull.checks.state === 'failed'
  return (
    <>
      <span className="fr-row-facts">
        {whose && `${whose} · `}
        {shortName(pull)} · {standing(pull)}
      </span>
      <span className="fr-row-facts">
        {!failed && `${checks(pull, now)} · `}
        opened {ago(pull.openedAt, now)}
        {pull.conflicts === null && ' · Conflicts not known yet'}
      </span>
      {failed && <Trouble>{checks(pull, now)}</Trouble>}
      {pull.conflicts && <Trouble>Conflicts</Trouble>}
    </>
  )
}

const Trouble = ({ children }: { children: string }) => (
  <span className="fr-row-trouble">
    <Mark of="trouble" />
    {children}
  </span>
)

/** One pull request's facts, each from GitHub or from a fixed line. */
export function PullFacts({ pull, now }: { pull: OpenPull; now: number }) {
  return (
    <>
      <h3 className="fr-item-title">{pull.title}</h3>
      <div>
        <PullText pull={pull} now={now} />
        {pull.read && (
          <span className="fr-row-facts">
            Read by {pull.read.by} {ago(pull.read.at, now)}
            {pull.read.commit && `, at ${pull.read.commit}`}
          </span>
        )}
        <span className="fr-row-facts">{pull.agent ? `Agent: ${pull.agent}` : 'Author not named'}</span>
        {pull.needsFirst.length > 0 && (
          <span className="fr-row-facts">Needs {pull.needsFirst.join(', ')} first</span>
        )}
      </div>
      <a className="fr-key" href={pull.url} target="_blank" rel="noreferrer">
        Open on GitHub
      </a>
    </>
  )
}

const SessionText = ({ session, now }: { session: SessionInfo; now: number }) => (
  <>
    <span className="fr-state">
      <State status={session.status} since={session.since} now={now} />
    </span>
    <span title={session.folder ?? undefined}>
      {session.folder ? `Unnamed session · ${shortFolder(session.folder)}` : 'Session'}
    </span>
  </>
)

/** A group's agents and sessions. What else its node counts has its own heading below. */
const headOf = (node: TreeNode) =>
  groupParts({ ...node, holds: { sessions: [], pulls: [], merged: [], issues: [] } })
    .map((p) => p.text)
    .join(' · ')

type Props = {
  node: TreeNode
  /** The project it is under. */
  project: string | null
  /** Everything pending on it, and what of it merged today. */
  held: ReturnType<typeof pendingOn>
  needs: Need[]
  /** The agents of the roster, by name. */
  roster: Set<string>
  /** When the issues were read, if that is longer ago than the pull requests. */
  issuesReadAt: string | null
  activity: Activity | undefined
  /** An agent's own panel only, once the hub has answered. */
  detail: AgentDetail | null
  /** Every open issue the hub knows, for the one a branch names. */
  issues: OpenIssue[]
  spending: Spendings | null
  /** The item to show, when "Needs you" opened the panel. */
  item: string | null
  now: number
  /** What it shows in place of its lists. */
  inside: View['inside']
  open: (inside: View['inside']) => void
  /** One step out, as Escape and the browser's back button do. */
  back: () => void
  next: (() => void) | null
}

/** What an agent, a project or a group holds. It shows and links, and changes nothing. */
export function Panel(props: Props) {
  const { node, held, needs, roster, issuesReadAt, activity, detail, spending, item, now, inside, open, back, next } = props
  const { sessions } = node.holds
  const { pulls, merged, issues } = held
  /** The states opened in place, by node, so that each panel keeps its own. */
  const [opened, setOpened] = useState<Set<string>>(new Set())
  const facts = inside?.what === 'facts' ? inside.id : null
  const talk = inside?.what === 'talk' ? inside.id : null
  const heading = useRef<HTMLHeadingElement>(null)
  const shown = useRef<HTMLLIElement>(null)
  const panel = useRef<HTMLElement>(null)
  /** Where the panel was, and which button opened what it shows now. */
  const left = useRef<{ node: string; scroll: number; opens: string } | null>(null)
  const leave = (opens: string) => {
    left.current = { node: node.id, scroll: panel.current?.scrollTop ?? 0, opens }
  }
  // Back from a conversation or a pull request's facts, to the same place and the same button. After a
  // reload, or when that button has gone, to the top of the panel.
  useLayoutEffect(() => {
    if (!panel.current) return
    if (facts || talk) {
      panel.current.scrollTop = 0
      panel.current.querySelector('button')?.focus()
      return
    }
    const place = left.current?.node === node.id ? left.current : null
    left.current = null
    const buttons = panel.current.querySelectorAll<HTMLElement>('[data-opens]')
    const button = place && [...buttons].find((b) => b.dataset.opens === place.opens)
    if (button) panel.current.scrollTop = place.scroll
    const target = button ?? heading.current
    target?.focus({ preventScroll: true })
  }, [facts, talk])
  useEffect(() => {
    left.current = null
    heading.current?.focus()
  }, [node.id, item])
  const pull = pulls.find((p) => itemOf('pull', p) === facts)
  const issue = issues.find((i) => i.id === facts)
  // Braces, because Chrome returns a promise here and React would call it as a clean-up.
  useEffect(() => {
    shown.current?.scrollIntoView({ block: 'center' })
  }, [item])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') back()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [back])
  if (pull)
    return (
      <aside ref={panel} className="fr-panel" aria-label={pull.title}>
        <button type="button" className="fr-key" onClick={back}>
          Back to {node.name}
        </button>
        <PullFacts pull={pull} now={now} />
      </aside>
    )
  if (issue)
    return (
      <aside ref={panel} className="fr-panel" aria-label={faceOf(issue).title}>
        <button type="button" className="fr-key" onClick={back}>
          Back to {node.name}
        </button>
        <IssueFacts issue={issue} now={now} />
      </aside>
    )
  if (talk)
    return (
      <aside ref={panel} className="fr-panel" aria-label={`${node.name} and ${talk}`}>
        <button type="button" className="fr-key" onClick={back}>
          Back to {node.name}
        </button>
        <h2 className="fr-title">
          {node.name} and {talk}
        </h2>
        <Conversation
          a={node.name}
          b={talk}
          count={activity?.exchanges.find((e) => e.with === talk)?.count ?? 0}
          now={now}
        />
      </aside>
    )
  const rows: Rows = {
    now,
    whose: node.type !== 'agent',
    item,
    shown,
    open: (id) => {
      leave(id)
      open({ what: 'facts', id })
    },
    opened: openedOn(node.id, opened),
    toggle: (key) => setOpened((before) => toggled(before, node.id, key)),
  }
  const talkTo: Talk = (other, opens = other) => {
    leave(opens)
    open({ what: 'talk', id: other })
  }
  return (
    <aside ref={panel} className="fr-panel" aria-label={node.name}>
      <div className="fr-between">
        <h2 ref={heading} tabIndex={-1} className="fr-title">
          {node.name}
        </h2>
        <button type="button" className="fr-key" onClick={back}>
          Close
        </button>
      </div>
      {node.type === 'agent' && node.status && (
        <p className="who">
          <State status={node.status} since={node.since} activity={activity} now={now} />
          <span className="fr-dim">{[node.role, props.project].map((w) => w && ` · ${w}`)}</span>
        </p>
      )}
      {detail && <About detail={detail} issues={props.issues} now={now} />}
      {node.type === 'agent' && node.status && (
        <NowSection status={node.status} detail={detail} activity={activity} now={now} />
      )}
      {detail && <WorthKnowing known={detail.known} rows={rows} talk={talkTo} />}
      {node.type === 'agent' && pulls.length + merged.length === 0 && (
        <p className="fr-dim">No pull requests open or merged today</p>
      )}
      {node.type !== 'agent' && node.children.length > 0 && <p>{headOf(node)}</p>}
      {next && (
        <button type="button" className="fr-key" onClick={next}>
          Next thing for you
        </button>
      )}
      <PullsSection pulls={pulls} needs={needs} roster={roster} rows={rows} />
      <IssuesSection issues={issues} roster={roster} rows={rows} readAt={issuesReadAt} />
      {merged.length > 0 && (
        <section>
          <Heading count={merged.length}>Merged today</Heading>
          <ul className="fr-rows" aria-label="Merged today">
            {merged.map((p) => (
              <li key={p.url} className="fr-row">
                <div>
                  <span className="fr-row-title">{p.title}</span>
                  <span className="fr-row-facts">
                    {rows.whose && `${p.agent ?? 'No author named'} · `}
                    {shortName(p)} · {ago(p.mergedAt, now)}
                  </span>
                </div>
                <Out url={p.url} title={p.title} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {activity && (
        <ActivitySection
          activity={activity}
          now={now}
          talk={talkTo}
          turns={detail && detail.turns.length > 0 ? <Turns turns={detail.turns} rows={rows} /> : undefined}
        />
      )}
      {spending && <SpendingSection node={node} spending={spending} now={now} />}
      {detail && <SessionRows detail={detail} now={now} />}
      {!detail && (node.type === 'session' || sessions.length > 1) && (
        <section>
          <Heading count={sessions.length}>Sessions</Heading>
          <ul className="fr-rows" aria-label="Sessions">
            {sessions.map((s) => (
              <li key={s.id} className="session">
                <SessionText session={s} now={now} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  )
}

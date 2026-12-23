import { useState } from 'react'
import type { Activity, AgentDetail, Need, OpenIssue, OpenPull, SessionInfo, Spendings, TreeNode } from '../../server/events.ts'
import { ActivitySection, Conversation } from './Activity.tsx'
import { About, NowSection, SessionRows, Turns, WorthKnowing, type Talk } from './AgentDetail.tsx'
import { roughly, roughlyAgo } from './ago.ts'
import { Heading } from './Heading.tsx'
import { MainsSection } from './Mains.tsx'
import { groupParts, itemOf, shortFolder } from './holding.ts'
import { IssueFacts } from './IssueFacts.tsx'
import { faceOf, openedOn, toggled, type pendingOn } from './kinds.ts'
import { Mark, Out } from './Mark.tsx'
import { IssuesSection, PullsSection, type Rows } from './PendingKinds.tsx'
import { PullFacts } from './PullFacts.tsx'
import { SpendingSection } from './Spending.tsx'
import { checks, shortName, standing } from './standing.ts'
import { State } from './State.tsx'
import type { View } from './steps.ts'
import { UnreleasedSection } from './Unreleased.tsx'
import { usePanel } from './usePanel.ts'

/** Its facts in lines: where it stands, its checks and age, and its trouble on a line of its own. */
export function PullText({ pull, now, whose = null }: { pull: OpenPull; now: number; whose?: string | null }) {
  const failed = pull.checks.state === 'failed'
  const old = !pull.draft && pull.checks.state === 'passed' && pull.tested?.old ? `, before ${pull.tested.base} moved` : ''
  return (
    <>
      <span className="fr-row-facts">
        {whose && `${whose} · `}
        {shortName(pull)} · {standing(pull)}
      </span>
      <span className="fr-row-facts">
        {!failed && `${checks(pull, now, roughly)}${old} · `}
        opened {roughlyAgo(pull.openedAt, now)}
        {pull.conflicts === null && ' · Conflicts not known yet'}
      </span>
      {failed && <Trouble>{checks(pull, now, roughly)}</Trouble>}
      {pull.conflicts && <Trouble>Conflicts</Trouble>}
    </>
  )
}

export const Trouble = ({ children }: { children: string }) => (
  <span className="fr-row-trouble">
    <Mark of="trouble" />
    {children}
  </span>
)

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
  now: number
  /** What it shows in place of its lists. */
  inside: View['inside']
  open: (inside: View['inside']) => void
  /** One step out, as Escape and the browser's back button do. */
  back: () => void
}

/** What an agent, a project or a group holds. It shows and links, and changes nothing. */
export function Panel(props: Props) {
  const { node, held, needs, roster, issuesReadAt, activity, detail, spending, now, inside, open, back } = props
  const { sessions } = node.holds
  const { pulls, merged, issues } = held
  /** The states opened in place, by node, so that each panel keeps its own. */
  const [opened, setOpened] = useState<Set<string>>(new Set())
  const facts = inside?.what === 'facts' ? inside.id : null
  const talk = inside?.what === 'talk' ? inside.id : null
  const { panel, heading, leave } = usePanel(node.id, facts ?? talk, back)
  const pull = pulls.find((p) => itemOf('pull', p) === facts)
  const issue = issues.find((i) => i.id === facts)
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
        <NowSection name={node.name} status={node.status} detail={detail} activity={activity} now={now} />
      )}
      {detail && <WorthKnowing known={detail.known} rows={rows} talk={talkTo} />}
      {node.type === 'agent' && pulls.length + merged.length === 0 && (
        <p className="fr-dim">No pull requests open or merged today</p>
      )}
      {node.type !== 'agent' && node.children.length > 0 && <p>{headOf(node)}</p>}
      {node.holds.mains && <MainsSection mains={node.holds.mains} now={now} />}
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
                    {shortName(p)} · {roughlyAgo(p.mergedAt, now)}
                  </span>
                </div>
                <Out url={p.url} title={p.title} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {node.holds.unreleased && <UnreleasedSection unreleased={node.holds.unreleased} rows={rows} />}
      {activity && (
        <ActivitySection
          activity={activity}
          now={now}
          talk={talkTo}
          turns={detail && detail.turns.length > 0 ? <Turns turns={detail.turns} rows={rows} stopped={activity.stopped ?? null} /> : undefined}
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

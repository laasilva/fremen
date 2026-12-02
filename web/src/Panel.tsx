import { useEffect, useLayoutEffect, useRef } from 'react'
import type { Activity, Need, OpenPull, OwnerIssue, SessionInfo, Spendings, TreeNode } from '../../server/events.ts'
import { ActivitySection, Conversation, doing, wrote } from './Activity.tsx'
import { ago } from './ago.ts'
import { Words } from './Canvas.tsx'
import { Heading } from './Heading.tsx'
import { inPanelOrder, itemOf, needsIn, noAuthor, partsOf, shortFolder } from './holding.ts'
import { ForYou, Mark, Out } from './Mark.tsx'
import { SpendingSection } from './Spending.tsx'
import { checks, shortName, standing } from './standing.ts'
import { State } from './State.tsx'
import type { View } from './steps.ts'

/** Its facts in lines: where it stands, its checks and age, and its trouble on a line of its own. */
export function PullText({ pull, now }: { pull: OpenPull; now: number }) {
  const failed = pull.checks.state === 'failed'
  return (
    <>
      <span className="fr-row-facts">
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

function IssueText({ issue, now }: { issue: OwnerIssue; now: number }) {
  return (
    <div>
      <span className="fr-row-title">{issue.title}</span>
      <span className="fr-row-facts">
        {shortName(issue)} · {issue.decides ? 'A decision' : 'Only you can do'} · {ago(issue.openedAt, now)}
      </span>
      {issue.holdsUp.length > 0 && (
        <span className="fr-row-facts">
          Holds up {issue.holdsUp.map((h) => h.split('/').at(-1)).join(', ')}
        </span>
      )}
      {issue.recommendations.map((line) => (
        <div key={line}>{line}</div>
      ))}
    </div>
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

const inTrouble = (p: OpenPull) => p.checks.state === 'failed' || p.conflicts === true

type Props = {
  node: TreeNode
  needs: Need[]
  activity: Activity | undefined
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
export function Panel({ node, needs, activity, spending, item, now, inside, open, back, next }: Props) {
  const { sessions, pulls, merged, issues } = node.holds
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
  const waits = new Set(needs.map((n) => n.item))
  const at = (id: string, trouble = false) => ({
    ref: id === item ? shown : undefined,
    'aria-current': id === item || undefined,
    className: `fr-row${waits.has(id) ? ' you' : trouble ? ' bad' : ''}`,
  })
  const line =
    wrote(node.status, activity, now) ?? (node.status === 'closed' ? null : doing(activity, now)?.join('').concat('.'))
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
          {node.role && <span className="fr-dim"> · {node.role}</span>}
        </p>
      )}
      {node.type === 'agent' && line && <p>{line}</p>}
      <div className="fr-words">
        {node.summary?.state === 'none' ? (
          <span className="fr-dim">No pull requests open or merged today</span>
        ) : (
          <Words parts={partsOf(node, needsIn(node, needs))} />
        )}
      </div>
      {next && (
        <button type="button" className="fr-key" onClick={next}>
          Next thing for you
        </button>
      )}
      {issues.length > 0 && (
        <section>
          <Heading count={issues.length}>Decisions and things only you can do</Heading>
          <ul className="fr-rows">
            {issues.map((i) => (
              <li key={i.url} {...at(itemOf('issue', i))}>
                <IssueText issue={i} now={now} />
                <Out url={i.url} title={i.title} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {pulls.length > 0 && (
        <section>
          <Heading count={pulls.length}>
            {node.type === 'agent' ? 'Open pull requests' : `Pull requests ${noAuthor(node)}`}
          </Heading>
          <ul className="fr-rows">
            {inPanelOrder(pulls, needs).map((p) => (
              <li key={p.url} {...at(itemOf('pull', p), inTrouble(p))}>
                <div>
                  {waits.has(itemOf('pull', p)) && <ForYou text="for you" />}{' '}
                  <button
                    type="button"
                    className="fr-row-title"
                    data-opens={itemOf('pull', p)}
                    onClick={() => {
                      leave(itemOf('pull', p))
                      open({ what: 'facts', id: itemOf('pull', p) })
                    }}
                  >
                    {p.title}
                  </button>
                  <PullText pull={p} now={now} />
                  {node.type !== 'agent' && (
                    <span className="fr-row-facts">
                      {p.agent ? `${p.agent}, not in the roster` : 'Author not named'}
                    </span>
                  )}
                </div>
                <Out url={p.url} title={p.title} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {merged.length > 0 && (
        <section>
          <Heading count={merged.length}>Merged today</Heading>
          <ul className="fr-rows">
            {merged.map((p) => (
              <li key={p.url} className="fr-row">
                <div>
                  <span className="fr-row-title">{p.title}</span>
                  <span className="fr-row-facts">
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
          talk={(other) => {
            leave(other)
            open({ what: 'talk', id: other })
          }}
        />
      )}
      {spending && <SpendingSection node={node} spending={spending} now={now} />}
      {(node.type === 'session' || sessions.length > 1) && (
        <section>
          <Heading count={sessions.length}>Sessions</Heading>
          <ul className="fr-rows">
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

import { useEffect, useLayoutEffect, useRef } from 'react'
import type { Activity, Need, OpenPull, OwnerIssue, SessionInfo, Spendings, Status, TreeNode } from '../../server/events.ts'
import { ActivitySection, Conversation, doing, quietSince, wrote } from './Activity.tsx'
import { ago, duration } from './ago.ts'
import { WORD, Words } from './Canvas.tsx'
import { inPanelOrder, itemOf, needsIn, noAuthor, partsOf, shortFolder } from './holding.ts'
import { SpendingSection } from './Spending.tsx'
import { checks, shortName, standing } from './standing.ts'
import type { View } from './steps.ts'

const Link = ({ url }: { url: string }) => (
  <a href={url} target="_blank" rel="noreferrer">
    Open on GitHub
  </a>
)

export function PullText({ pull, now }: { pull: OpenPull; now: number }) {
  const failed = pull.checks.state === 'failed'
  return (
    <>
      <div>
        {shortName(pull)} · {standing(pull)}
      </div>
      <div>
        {!failed && `${checks(pull, now)} · `}
        opened {ago(pull.openedAt, now)}
        {pull.conflicts === null && ' · Conflicts not known yet'}
      </div>
      {failed && <div className="trouble">{checks(pull, now)}</div>}
      {pull.conflicts && <div className="trouble">Conflicts</div>}
    </>
  )
}

/** One pull request's facts, each from GitHub or from a fixed line. */
export function PullFacts({ pull, now }: { pull: OpenPull; now: number }) {
  return (
    <>
      <h3>{pull.title}</h3>
      <PullText pull={pull} now={now} />
      {pull.read && (
        <div>
          Read by {pull.read.by} {ago(pull.read.at, now)}
          {pull.read.commit && `, at ${pull.read.commit}`}
        </div>
      )}
      <div>{pull.agent ? `Agent: ${pull.agent}` : 'Author not named'}</div>
      {pull.needsFirst.length > 0 && <div>Needs {pull.needsFirst.join(', ')} first</div>}
      <Link url={pull.url} />
    </>
  )
}

function IssueText({ issue, now }: { issue: OwnerIssue; now: number }) {
  return (
    <>
      <a href={issue.url} target="_blank" rel="noreferrer">
        {issue.title}
      </a>
      <div>
        {shortName(issue)} · {issue.decides ? 'A decision' : 'Only you can do'} ·{' '}
        {ago(issue.openedAt, now)}
      </div>
      {issue.holdsUp.length > 0 && (
        <div>Holds up {issue.holdsUp.map((h) => h.split('/').at(-1)).join(', ')}</div>
      )}
      {issue.recommendations.map((line) => (
        <div key={line}>{line}</div>
      ))}
    </>
  )
}

function SessionText({ session, now }: { session: SessionInfo; now: number }) {
  return (
    <>
      <span title={session.folder ?? undefined}>
        {session.folder ? `Unnamed session · ${shortFolder(session.folder)}` : 'Session'}
      </span>{' '}
      · {WORD[session.status]}
      {session.since && ` for ${duration(session.since, now)}`}
    </>
  )
}

/** Its state and since when, then what it is doing or who it last wrote to. */
function stateWords(node: TreeNode, status: Status, activity: Activity | undefined, now: number): string {
  const quiet = quietSince(status, activity, now)
  const since = quiet ?? node.since
  const line = wrote(status, activity, now) ?? doing(activity, now)?.join('').concat('.')
  const state = `${quiet ? 'Quiet' : WORD[status]}${since ? ` for ${duration(since, now)}` : ''}.`
  return [state, line].filter(Boolean).join(' ')
}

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
      <aside ref={panel} className="panel" aria-label={pull.title}>
        <button type="button" onClick={back}>
          Back to {node.name}
        </button>
        <PullFacts pull={pull} now={now} />
      </aside>
    )
  if (talk)
    return (
      <aside ref={panel} className="panel" aria-label={`${node.name} and ${talk}`}>
        <button type="button" onClick={back}>
          Back to {node.name}
        </button>
        <h2>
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
  const at = (id: string) => ({
    ref: id === item ? shown : undefined,
    'aria-current': id === item || undefined,
    className: waits.has(id) ? 'needs-you' : undefined,
  })
  return (
    <aside ref={panel} className="panel" aria-label={node.name}>
      <button type="button" onClick={back}>
        Close
      </button>
      <h2 ref={heading} tabIndex={-1}>
        {node.name}
      </h2>
      <p>{node.role ?? ''}</p>
      {node.type === 'agent' && node.status && <p>{stateWords(node, node.status, activity, now)}</p>}
      <p>
        {node.summary?.state === 'none' ? (
          'No pull requests open or merged today'
        ) : (
          <Words parts={partsOf(node, needsIn(node, needs))} />
        )}
      </p>
      {next && (
        <button type="button" onClick={next}>
          Next thing for you
        </button>
      )}
      {issues.length > 0 && (
        <section>
          <h3>Decisions and things only you can do</h3>
          <ul>
            {issues.map((i) => (
              <li key={i.url} {...at(itemOf('issue', i))}>
                <IssueText issue={i} now={now} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {pulls.length > 0 && (
        <section>
          <h3>{node.type === 'agent' ? 'Open pull requests' : `Pull requests ${noAuthor(node)}`}</h3>
          <ul>
            {inPanelOrder(pulls, needs).map((p) => (
              <li key={p.url} {...at(itemOf('pull', p))}>
                {waits.has(itemOf('pull', p)) && <span className="for-you">◆ for you</span>}{' '}
                <button
                  type="button"
                  data-opens={itemOf('pull', p)}
                  onClick={() => {
                    leave(itemOf('pull', p))
                    open({ what: 'facts', id: itemOf('pull', p) })
                  }}
                >
                  {p.title}
                </button>
                <PullText pull={p} now={now} />
                <Link url={p.url} />
                {node.type !== 'agent' && (
                  <div>{p.agent ? `${p.agent}, not in the roster` : 'Author not named'}</div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {merged.length > 0 && (
        <section>
          <h3>Merged today</h3>
          <ul>
            {merged.map((p) => (
              <li key={p.url}>
                <a href={p.url} target="_blank" rel="noreferrer">
                  {p.title}
                </a>{' '}
                {shortName(p)} · {ago(p.mergedAt, now)}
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
          <h3>Sessions</h3>
          <ul>
            {sessions.map((s) => (
              <li key={s.id}>
                <SessionText session={s} now={now} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  )
}

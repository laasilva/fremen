import type { ReactNode, Ref } from 'react'
import type { Need, OpenPull } from '../../server/events.ts'
import { ago } from './ago.ts'
import { Words } from './Canvas.tsx'
import { Heading } from './Heading.tsx'
import { itemOf, summaryParts } from './holding.ts'
import {
  byMilestone,
  faceOf,
  inTrouble,
  isTaken,
  issueKind,
  issueParts,
  issueState,
  keyOf,
  pullKind,
  pullState,
  type AnyIssue,
  type Kind,
} from './kinds.ts'
import { ForYou, Mark, Out } from './Mark.tsx'
import { PullText } from './Panel.tsx'
import { shortName } from './standing.ts'

const last = (name: string) => name.split('/').at(-1)

/** What every row of the panel needs from it. */
export type Rows = {
  now: number
  /** In an agent's panel every row is that agent's, so none says whose it is. */
  whose: boolean
  /** The item "Needs you" opened the panel at. */
  item: string | null
  shown: Ref<HTMLLIElement>
  open: (id: string) => void
  /** The states and milestones that were opened in place. */
  opened: Set<string>
  toggle: (key: string) => void
}

type RowProps = {
  rows: Rows
  id: string
  title: string
  url: string
  look: '' | ' you' | ' bad'
  children: ReactNode
}

/** A title that opens its facts in the panel, its facts in a line or two, and an arrow to GitHub. */
function Row({ rows, id, title, url, look, children }: RowProps) {
  const here = id === rows.item
  return (
    <li ref={here ? rows.shown : undefined} aria-current={here || undefined} className={`fr-row${look}`}>
      <div>
        {look === ' you' && <ForYou text="for you" />}{' '}
        <button type="button" className="fr-row-title" data-opens={id} onClick={() => rows.open(id)}>
          {title}
        </button>
        {children}
      </div>
      <Out url={url} title={title} />
    </li>
  )
}

/** A state inside a kind, with its count. Closed by rule, it opens in place. */
export function Part(props: { rows: Rows; name: string; count: number; at: string; closed: boolean; children: ReactNode }) {
  const { rows, name, count, at, closed, children } = props
  const words = (
    <>
      <span>{name}</span> <b>{count}</b>
    </>
  )
  if (!closed)
    return (
      <>
        <h4 className="fr-sub">{words}</h4>
        {children}
      </>
    )
  const open = rows.opened.has(at)
  return (
    <>
      <button type="button" className="fr-sub" aria-expanded={open} onClick={() => rows.toggle(at)}>
        <Mark of="caret" />
        {words}
      </button>
      {open && children}
    </>
  )
}

type Draw<T> = (row: T) => ReactNode

const KIND = { pulls: 'Pull requests', issues: 'Issues' }

function KindRows<S extends string, T>(props: {
  kind: Kind<S, T>
  name: 'pulls' | 'issues'
  rows: Rows
  draw: Draw<T>
  /** A state that isn't a plain list of rows. */
  apart?: { state: S; inside: (rows: T[]) => ReactNode }
}) {
  const { kind, name, rows, draw, apart } = props
  if ('list' in kind) return <ul className="fr-rows" aria-label={KIND[name]}>{kind.list.map(draw)}</ul>
  return kind.parts.map((p) => (
    <Part key={p.state} rows={rows} name={p.state} count={p.rows.length} at={keyOf(name, p.state)} closed={p.closed}>
      {apart?.state === p.state ? apart.inside(p.rows) : <ul className="fr-rows" aria-label={`${KIND[name]}, ${p.state}`}>{p.rows.map(draw)}</ul>}
    </Part>
  ))
}

const named = (agent: string, roster: Set<string>) =>
  roster.has(agent) ? agent : `${agent}, not in the roster`
const whoWrote = ({ agent }: OpenPull, roster: Set<string>) =>
  agent === null ? 'No author named' : named(agent, roster)

type PullsProps = { pulls: OpenPull[]; needs: Need[]; roster: Set<string>; rows: Rows }

export function PullsSection({ pulls, needs, roster, rows }: PullsProps) {
  if (pulls.length === 0) return null
  const waits = new Set(needs.map((n) => n.item))
  const forYou = pulls.filter((p) => pullState(p, waits) === 'For you').length
  const trouble = pulls.filter(inTrouble).length
  const parts = summaryParts({ state: 'pending', open: pulls.length, trouble, merged: 0 }, forYou)
  const draw = (p: OpenPull) => {
    const state = pullState(p, waits)
    return (
      <Row
        key={p.url}
        rows={rows}
        id={itemOf('pull', p)}
        title={p.title}
        url={p.url}
        look={state === 'For you' ? ' you' : state === 'In trouble' ? ' bad' : ''}
      >
        <PullText pull={p} now={rows.now} whose={rows.whose ? whoWrote(p, roster) : null} />
      </Row>
    )
  }
  return (
    <section>
      <Heading count={`${pulls.length} open`}>Pull requests</Heading>
      <div className="fr-words">
        <Words parts={parts} />
      </div>
      <KindRows kind={pullKind(pulls, needs)} name="pulls" rows={rows} draw={draw} />
    </section>
  )
}

/** Who has it, or how it stands when nobody does. */
function standing(issue: AnyIssue, whose: boolean, roster: Set<string>): string {
  if (issue.owner) {
    const { decides, agent } = issue.owner
    return `${decides ? 'A decision' : 'Only you can do'}${whose && agent ? ` · ${named(agent, roster)}` : ''}`
  }
  if (!isTaken(issue.issue)) return 'Not started'
  if (!whose) return 'In progress'
  const { agent } = issue.issue!
  return agent ? named(agent, roster) : 'No agent named'
}

type IssuesProps = {
  issues: AnyIssue[]
  roster: Set<string>
  rows: Rows
  /** Null unless the issues are older than the pull requests beside them. */
  readAt: string | null
}

export function IssuesSection({ issues, roster, rows, readAt }: IssuesProps) {
  if (issues.length === 0) return null
  const draw =
    (inNotStarted: boolean): Draw<AnyIssue> =>
    (i) => {
      const face = faceOf(i)
      const blockers = i.issue?.blockedBy.filter((b) => b.open) ?? []
      const notes = i.owner
        ? [
            i.owner.holdsUp.length > 0 && `Holds up ${i.owner.holdsUp.map(last).join(', ')}`,
            ...i.owner.recommendations,
          ].filter((n) => n !== false)
        : []
      if (issueState(i) === 'Blocked' || (i.owner && blockers.length > 0))
        notes.push(`Blocked by ${blockers.map((b) => last(b.name)).join(', ')}`)
      return (
        <Row key={i.id} rows={rows} id={i.id} title={face.title} url={face.url} look={i.owner ? ' you' : ''}>
          <span className="fr-row-facts">
            {[shortName(face), !inNotStarted && standing(i, rows.whose, roster), ago(face.openedAt, rows.now)]
              .filter(Boolean)
              .join(' · ')}
          </span>
          {notes.length > 0 && <span className="fr-row-note">{notes.join(' · ')}</span>}
        </Row>
      )
    }
  return (
    <section>
      <Heading count={`${issues.length} open`}>Issues</Heading>
      <div className="fr-words">
        <Words parts={issueParts(issues)} />
      </div>
      {readAt && <p className="fr-mono fr-dim">Issues read {ago(readAt, rows.now)}</p>}
      <KindRows
        kind={issueKind(issues)}
        name="issues"
        rows={rows}
        draw={draw(false)}
        apart={{
          state: 'Not started',
          inside: (all) =>
            byMilestone(all).map((m) => (
              <Part key={m.title} rows={rows} name={m.title} count={m.rows.length} at={keyOf('milestone', m.title)} closed>
                <ul className="fr-rows" aria-label={`Issues not started, ${m.title}`}>{m.rows.map(draw(true))}</ul>
              </Part>
            )),
        }}
      />
    </section>
  )
}

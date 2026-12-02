import type { ReactNode } from 'react'
import type { OpenIssue } from '../../server/events.ts'
import { ago } from './ago.ts'
import { faceOf, isBlocked, isTaken, type AnyIssue } from './kinds.ts'
import { shortName } from './standing.ts'

const last = (name: string) => name.split('/').at(-1)
const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine']

/** Who has it, and how the hub knows. Never a guess. */
function heldBy(issue: OpenIssue, now: number): [who: string, from: string] {
  const { holder, assignees, closedBy } = issue
  if (holder && 'pull' in holder)
    return [holder.agent, `From pull request ${last(holder.pull)}, which closes it.`]
  if (holder)
    return [holder.agent, `From a comment of ${ago(holder.claimedAt, now)}: "Agent: ${holder.agent}", then "Claimed."`]
  if (closedBy.length > 0)
    return ['Agent not named', `Pull request ${last(closedBy[0]!)} closes it and names no agent. No comment claims it.`]
  if (assignees.length > 0)
    return ['Agent not named', 'Assigned on GitHub. No pull request closes it and no comment claims it.']
  return ['Nobody', 'Not assigned on GitHub.']
}

/** The first that fits: it waits for the owner, or how far it is. What blocks it is said with either. */
function stateOf({ owner, issue }: AnyIssue): [words: string, from: string] {
  const open = issue?.blockedBy.filter((b) => b.open).length ?? 0
  const blocked = open > 0 && `${COUNT[open] ?? open} open ${open === 1 ? 'issue blocks' : 'issues block'} it.`
  if (owner || !issue)
    return [
      `Waits for you: ${owner?.decides ? 'a decision' : 'only you can do'}`,
      ['It has your label.', blocked].filter(Boolean).join(' '),
    ]
  const taken =
    issue.assignees.length > 0
      ? 'Assigned on GitHub.'
      : issue.closedBy.length > 0
        ? 'An open pull request closes it.'
        : issue.holder
          ? 'A comment claims it.'
          : 'Not assigned on GitHub.'
  return [
    `${isTaken(issue) ? 'In progress' : 'Not started'}${isBlocked(issue) ? ', and blocked' : ''}`,
    [taken, blocked].filter(Boolean).join(' '),
  ]
}

/** One sentence on why it is, or is not, the owner's turn. */
export function whyForYou({ owner, issue }: AnyIssue): string {
  if (owner?.decides) return 'It is for you: it has your label and a "Decide first" section.'
  if (owner) return 'It is for you: it has your label, and asks for something only you can do.'
  const hers = issue?.blockedBy.filter((b) => b.open && b.forOwner) ?? []
  if (hers.length === 0) return "It is not for you: it doesn't have your label."
  const names = hers.map((b) => last(b.name)).join(', ')
  return `It is not for you. What blocks it is: ${names} ${hers.length === 1 ? 'waits' : 'wait'} for you.`
}

const Fact = ({ name, children, from }: { name: string; children: ReactNode; from?: string | undefined }) => (
  <>
    <dt>{name}</dt>
    <dd>
      {children}
      {from && <small>{from}</small>}
    </dd>
  </>
)

/** What is recorded of one issue, and under each line where it comes from. */
export function IssueFacts({ issue: both, now }: { issue: AnyIssue; now: number }) {
  const { owner, issue } = both
  const face = faceOf(both)
  const state = stateOf(both)
  const held = issue && heldBy(issue, now)
  const holdsUp = owner ? owner.holdsUp : (issue?.holdsUp ?? [])
  return (
    <>
      <h3 className="fr-item-title">{face.title}</h3>
      <p className="fr-mono fr-dim">{shortName(face)} · an issue</p>
      <dl className="fr-facts">
        <Fact name="State" from={state[1]}>
          {state[0]}
        </Fact>
        {issue && held ? (
          <>
            <Fact name="Held by" from={held[1]}>
              {held[0]}
            </Fact>
            <Fact name="Blocked by">
              {issue.blockedBy.length === 0 && 'Nothing'}
              {issue.blockedBy.map((b) => (
                <div key={b.name}>
                  {last(b.name)}, {b.open ? 'open' : 'closed'}
                  <small>
                    {b.title}
                    {b.forOwner && ' · Waits for you'}
                  </small>
                </div>
              ))}
            </Fact>
          </>
        ) : (
          <Fact name="Held by" from="Only what is for you is read this often. The rest comes with the next reading of the issues.">
            Not read yet
          </Fact>
        )}
        <Fact name="Holds up">{holdsUp.length > 0 ? holdsUp.map(last).join(', ') : 'Nothing'}</Fact>
        {issue && (
          <>
            <Fact name="Milestone">{issue.milestone?.title ?? 'None'}</Fact>
            <Fact name="Labels">{issue.labels.join(', ') || 'None'}</Fact>
          </>
        )}
        <Fact name="Opened">{ago(face.openedAt, now)}</Fact>
        {owner?.recommendations.map((line) => (
          <Fact key={line} name="It says">
            {line}
          </Fact>
        ))}
      </dl>
      <a className="fr-key" href={face.url} target="_blank" rel="noreferrer">
        Open on GitHub
      </a>
      <p>{whyForYou(both)}</p>
    </>
  )
}

import type { Spendings, Spent, TreeNode } from '../../server/events.ts'
import { Heading } from './Heading.tsx'

const NOTHING: Spent = { input: 0, output: 0, cost: 0 }

/** Adds up. Without a price for one of them there is no sum in money, only in tokens. */
export const total = (spent: Spent[]): Spent =>
  spent.reduce(
    (a, b) => ({
      input: a.input + b.input,
      output: a.output + b.output,
      cost: a.cost === null || b.cost === null ? null : a.cost + b.cost,
    }),
    NOTHING,
  )

export const tokens = (n: number) =>
  n >= 999_500 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : `${n}`

/** A figure in money always says it is an estimate. */
export const money = (cost: number) => `est. $${cost.toFixed(2)}`

export const figure = ({ input, output, cost }: Spent) =>
  `${cost === null ? '' : `${money(cost)} · `}${tokens(input + output)} tokens`

const agentsIn = (node: TreeNode): TreeNode[] =>
  node.type === 'agent' ? [node] : node.children.flatMap(agentsIn)

/** Today's, for an agent, or for a group's agents together. */
export function today(node: TreeNode, { agents }: Spendings): Spent | null {
  const known = agentsIn(node).flatMap((a) => agents[a.name]?.week.at(-1) ?? [])
  return known.length > 0 ? total(known) : null
}

/** What a node says of today: nothing for an unknown session, or for a closed agent that used nothing. */
export function spentOn(node: TreeNode, spending: Spendings): Spent | null {
  if (node.type === 'session') return null
  const spent = today(node, spending)
  return node.status === 'closed' && spent && sum(spent) === 0 ? null : spent
}

export const everyone = ({ agents }: Spendings): Spent =>
  total(Object.values(agents).flatMap((a) => a.week.at(-1) ?? []))

const sum = (s: Spent) => s.input + s.output

/** How an estimate was made, under every one in a panel. */
function Basis({ spending }: { spending: Spendings }) {
  const { pricesFrom, unpriced } = spending
  return (
    <p className="quiet">
      {pricesFrom
        ? `An estimate: tokens counted in the transcripts this hub has followed, at list prices of ${pricesFrom}. A plan with a flat fee is not billed this way.`
        : 'Tokens counted in the transcripts this hub has followed. The configuration has no prices, so there is no estimate in money.'}
      {pricesFrom && unpriced.length > 0 && ` No price for ${unpriced.join(', ')}, so no sum in money includes it.`}
    </p>
  )
}

function Bar({ name, part, text }: { name: string; part: number; text: string }) {
  return (
    <li>
      <div className="fr-between">
        <span>{name}</span>
        <span className="fr-mono fr-dim">{text}</span>
      </div>
      <div className="meter">
        <i style={{ width: `${Math.round(part * 100)}%` }} />
      </div>
    </li>
  )
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** An agent's: today, a bar for each of the last seven days, and the week in one sentence. */
function AgentSpending({ node, spending, now }: Props) {
  const own = spending.agents[node.name]
  // A week of zeros says nothing.
  if (!own || sum(total(own.week)) === 0) return null
  const last = own.week.at(-1)!
  const most = Math.max(...own.week.map(sum), 1)
  return (
    <section>
      <Heading>Spending</Heading>
      <div className="fr-between spending">
        <div>
          <div className="fr-big">{last.cost === null ? tokens(sum(last)) : money(last.cost)}</div>
          <div className="fr-mono fr-dim">today · {tokens(sum(last))} tokens</div>
        </div>
        <div className="fr-week" role="img" aria-label={`Tokens on each of the last seven days, today last: ${own.week.map((d) => tokens(sum(d))).join(', ')}`}>
          {own.week.map((d, i) => {
            const day = DAYS[new Date(now - (6 - i) * 86_400_000).getDay()]!
            return (
              <div key={day} className={i === 6 ? 'today' : undefined} title={`${day}: ${figure(d)}`}>
                <i style={{ height: `${Math.round((sum(d) / most) * 100)}%` }} />
                <span>{day[0]}</span>
              </div>
            )
          })}
        </div>
      </div>
      <p>
        Today: {tokens(last.input)} in, {tokens(last.output)} out
      </p>
      <p>The last seven days: {figure(total(own.week))}.</p>
      {own.context !== null && own.context > 0 && <p>Context now: {tokens(own.context)} tokens</p>}
      <Basis spending={spending} />
    </section>
  )
}

/** A project's or a group's: today's figure, its week, and one bar for each agent. */
function GroupSpending({ node, spending }: Props) {
  const agents = agentsIn(node)
  const last = today(node, spending)
  const week = total(agents.flatMap((a) => spending.agents[a.name]?.week ?? []))
  if (!last || sum(week) === 0) return null
  return (
    <section>
      <Heading>Spending today</Heading>
      <p className="fr-mono">{figure(last)}</p>
      <ul className="fr-rows" aria-label="Spending today, by agent">
        {agents.map((a) => {
          const own = spending.agents[a.name]?.week.at(-1) ?? NOTHING
          return (
            <Bar key={a.name} name={a.name} part={sum(own) / Math.max(sum(last), 1)} text={figure(own)} />
          )
        })}
      </ul>
      <p>The last seven days: {figure(week)}.</p>
      <Basis spending={spending} />
    </section>
  )
}

type Props = { node: TreeNode; spending: Spendings; now: number }

export const SpendingSection = (props: Props) =>
  props.node.type === 'agent' ? <AgentSpending {...props} /> : <GroupSpending {...props} />

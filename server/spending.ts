import type { Prices } from './config.ts'
import type { Spent, Spendings } from './events.ts'
import { weekTo, type Digest } from './transcripts/digest.ts'
import type { Tokens } from './transcripts/line.ts'

const NOTHING: Spent = { input: 0, output: 0, cost: 0 }

const plus = (a: Spent, b: Spent): Spent => ({
  input: a.input + b.input,
  output: a.output + b.output,
  cost: a.cost === null || b.cost === null ? null : a.cost + b.cost,
})

/**
 * What tokens would cost at the configured list prices, per million. It is always an estimate. Null
 * when there are tokens and no price for their model: a partial sum would look like a whole one.
 */
export function priced([input, write5m, write1h, read, output]: Tokens, model: string, prices: Prices | null): Spent {
  const p = prices?.models[model]
  return {
    input: input + write5m + write1h + read,
    output,
    cost: p
      ? (input * p.input + write5m * p.write5m + write1h * p.write1h + read * p.read + output * p.output) / 1e6
      : null,
  }
}

type Used = { owner: string | null; usage: Digest['usage'] }

/** Tokens and their estimate for each agent of the roster, for today and each of the last seven days. */
export function spendings(
  names: Set<string>,
  used: Used[],
  contexts: Map<string, number>,
  prices: Prices | null,
  now = new Date(),
): Spendings {
  const days = weekTo(now)
  const agents: Spendings['agents'] = {}
  for (const name of names) {
    const own = used.filter((u) => u.owner === name)
    if (own.length === 0) continue
    const week = days.map((day) =>
      own
        .flatMap((u) => Object.entries(u.usage[day] ?? {}))
        .map(([model, tokens]) => priced(tokens, model, prices))
        .reduce(plus, NOTHING),
    )
    agents[name] = { week, context: contexts.get(name) ?? null }
  }
  const unpriced = new Set(
    used
      .filter((u) => u.owner !== null && names.has(u.owner))
      .flatMap((u) => days.flatMap((day) => Object.keys(u.usage[day] ?? {})))
      .filter((model) => !prices?.models[model]),
  )
  return { agents, pricesFrom: prices?.date ?? null, unpriced: [...unpriced].toSorted() }
}

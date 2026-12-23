import type { Activity, Status } from '../../server/events.ts'
import { quietSince } from './Activity.tsx'
import { roughly } from './ago.ts'

const WORD: Record<Status, string> = {
  busy: 'Working',
  idle: 'Idle',
  open: 'Open',
  closed: 'Closed',
  elsewhere: 'Open, in another folder',
  unknown: 'Not read yet',
}
/** The shape says it; the colour only helps. Before the first reading nobody has a lamp. */
const LAMP: Record<Status, string | null> = {
  busy: 'work',
  idle: 'idle',
  open: 'idle',
  closed: 'closed',
  elsewhere: 'idle',
  unknown: null,
}

export const Lamp = ({ of }: { of: string }) => <i className={`fr-lamp ${of}`} aria-hidden="true" />

type Props = { status: Status; since: string | null; activity?: Activity | undefined; now: number }

/** A state in words, and since when: "Working · 22 min", or "Working · 1 h" past an hour, as a row says it. */
export function stateWords({ status, since, activity, now }: Props): string {
  const quiet = quietSince(status, activity, now)
  const from = quiet ?? since
  return `${quiet ? 'Quiet' : WORD[status]}${from ? ` · ${roughly(from, now)}` : ''}`
}

export function State(props: Props) {
  const lamp = quietSince(props.status, props.activity, props.now) ? 'quiet' : LAMP[props.status]
  return (
    <>
      {lamp && <Lamp of={lamp} />}
      <span>{stateWords(props)}</span>
    </>
  )
}

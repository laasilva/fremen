import type { ClosedReader } from '../../server/events.ts'
import { duration, roughly } from './ago.ts'
import { Heading } from './Heading.tsx'
import { Fact } from './IssueFacts.tsx'
import { Out } from './Mark.tsx'

export const titleOf = ({ name }: ClosedReader) => `Open ${name}'s session`

export const closedFor = ({ since }: ClosedReader, now: number) => (since ? `closed ${roughly(since, now)}` : 'closed')

export const waiting = ({ drafts: { length } }: ClosedReader) =>
  `${length} ${length === 1 ? 'draft waits' : 'drafts wait'} for a read`

/** A repository is named once: "2 drafts wait for a read: lantern-site#20, #22". */
export function waits(reader: ClosedReader): string {
  const { drafts } = reader
  const parts = drafts.map((d) => d.name.split('#') as [string, string])
  const names = [...new Set(parts.map(([repository]) => repository))].map(
    (r) => `${r.split('/').at(-1)}${parts.flatMap(([of, number]) => (of === r ? `#${number}` : [])).join(', ')}`,
  )
  return `${waiting(reader)}: ${names.join(', ')}`
}

/** What is recorded of a closed reader: no open session, and drafts with no line about their last commit. */
export function ReaderFacts({ reader, now }: { reader: ClosedReader; now: number }) {
  const { name, of, drafts } = reader
  return (
    <>
      <h3 className="fr-item-title">{titleOf(reader)}</h3>
      <p className="fr-mono fr-dim">{name} · a reader</p>
      <dl className="fr-facts">
        <Fact name="State" from="No session of this name is open on this machine.">
          {reader.since ? `Closed for ${duration(reader.since, now)}` : 'Closed'}
        </Fact>
        <Fact name="Reads" from={'From "readers" in the hub\'s configuration. No other reader of theirs is open.'}>
          {of.map((a) => `${a}'s`).join(' and ')} work
        </Fact>
      </dl>
      <section>
        <Heading count={drafts.length}>Wait for a read</Heading>
        <ul className="fr-rows" aria-label="Wait for a read">
          {drafts.map((d) => (
            <li key={d.name} className="fr-row">
              <div>
                <span className="fr-row-title">{d.title}</span>
                <span className="fr-row-facts">
                  {d.name.split('/').at(-1)} · a draft · no Read line at its last commit for {duration(d.since, now)}
                </span>
              </div>
              <Out url={d.url} title={d.title} />
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

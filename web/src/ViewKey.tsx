import type { ReactNode } from 'react'
import type { Notices } from './notices.ts'
import { LOOK, POSITIONS, type Options } from './options.ts'

const NAME: { [O in keyof Options]: [name: string, positions: Record<Options[O], string>] } = {
  direction: ['Direction', { down: 'Down', right: 'Right' }],
  shows: ['A node shows', { full: 'Full', compact: 'Compact' }],
  lines: ['Scan lines', { on: 'On', off: 'Off' }],
  light: ['Light', { night: 'Night', day: 'Daylight', computer: 'As the computer' }],
  notices: ['Notices', { off: 'Off', on: 'On' }],
}

const ALL: { [O in keyof Options]: readonly Options[O][] } = POSITIONS

const WHY = {
  refused: "Your browser doesn't let this page show notices. Its settings for this page change that.",
  unanswered: 'The browser has given no answer. "On" asks it.',
  cannot: "This browser can't show notices for this page.",
}

type SwitchProps<O extends keyof Options> = {
  option: O
  stands: Options[O]
  choose: (change: Partial<Options>) => void
  children?: ReactNode
}

function Switch<O extends keyof Options>({ option, stands, choose, children }: SwitchProps<O>) {
  const [name, positions] = NAME[option]
  return (
    <div role="group" aria-label={name} className="option">
      <span className="fr-label">{name}</span>
      <span className="fr-switch">
        {ALL[option].map((position) => (
          <button
            key={position}
            type="button"
            className="fr-key"
            aria-pressed={stands === position}
            onClick={() => choose({ [option]: position })}
          >
            {positions[position]}
          </button>
        ))}
      </span>
      {children}
    </div>
  )
}

type Props = { options: Options; notices: Notices; choose: (change: Partial<Options>) => void }

/** The options of the view, each a switch, with the way back. "Notices" says what is so, not what was asked. */
export const ViewKey = ({ options, notices, choose }: Props) => (
  <details className="drop" name="bar">
    <summary className="fr-key">View</summary>
    <div className="dropped">
      {(Object.keys(LOOK) as (keyof typeof LOOK)[]).map((option) => (
        <Switch key={option} option={option} stands={options[option]} choose={choose} />
      ))}
      <button type="button" className="fr-key" onClick={() => choose(LOOK)}>
        Reset view
      </button>
      <hr />
      <Switch option="notices" stands={notices.on ? 'on' : 'off'} choose={choose}>
        <span role="status">{notices.why && WHY[notices.why]}</span>
      </Switch>
    </div>
  </details>
)

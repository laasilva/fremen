import type { Notices } from './notices.ts'
import { LOOK, POSITIONS, type Options } from './options.ts'

const NAME: { [O in keyof Options]: [name: string, positions: Record<Options[O], string>] } = {
  direction: ['Direction', { down: 'Down', right: 'Right' }],
  shows: ['A node shows', { full: 'Full', compact: 'Compact' }],
  lines: ['Scan lines', { on: 'On', off: 'Off' }],
  light: ['Light', { night: 'Night', day: 'Daylight', computer: 'As the computer' }],
  notices: ['Notices', { off: 'Off', on: 'On' }],
}

type Props = { options: Options; notices: Notices; choose: (change: Partial<Options>) => void }

/** The options of the view, each a switch, and the way back. "Notices" says what is so, not what was asked. */
export const ViewKey = ({ options, notices, choose }: Props) => (
  <details className="drop" name="bar">
    <summary className="fr-key">View</summary>
    <div className="dropped">
      {(Object.keys(POSITIONS) as (keyof Options)[]).map((option) => {
        const [name, positions] = NAME[option]
        const stands = option === 'notices' ? (notices.on ? 'on' : 'off') : options[option]
        return (
          <div key={option} role="group" aria-label={name} className="option">
            <span className="fr-label">{name}</span>
            <span className="fr-switch">
              {POSITIONS[option].map((position) => (
                <button
                  key={position}
                  type="button"
                  className="fr-key"
                  aria-pressed={stands === position}
                  onClick={() => choose({ [option]: position })}
                >
                  {(positions as Record<string, string>)[position]}
                </button>
              ))}
            </span>
            {option === 'notices' && (
              <span role="status">
                {notices.refused &&
                  "Your browser doesn't let this page show notices. Its settings for this page change that."}
              </span>
            )}
          </div>
        )
      })}
      <button type="button" className="fr-key" onClick={() => choose(LOOK)}>
        Reset view
      </button>
    </div>
  </details>
)

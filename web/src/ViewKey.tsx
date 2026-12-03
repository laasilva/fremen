import { FIRST, POSITIONS, type Options } from './options.ts'

const NAME: { [O in keyof Options]: [name: string, positions: Record<Options[O], string>] } = {
  direction: ['Direction', { down: 'Down', right: 'Right' }],
  shows: ['A node shows', { full: 'Full', compact: 'Compact' }],
  lines: ['Scan lines', { on: 'On', off: 'Off' }],
  light: ['Light', { night: 'Night', day: 'Daylight', computer: 'As the computer' }],
}

type Props = { options: Options; choose: (change: Partial<Options>) => void }

/** The four options of the view, each a switch, and the way back. */
export const ViewKey = ({ options, choose }: Props) => (
  <details className="drop" name="bar">
    <summary className="fr-key">View</summary>
    <div className="dropped">
      {(Object.keys(POSITIONS) as (keyof Options)[]).map((option) => {
        const [name, positions] = NAME[option]
        return (
          <div key={option} role="group" aria-label={name} className="option">
            <span className="fr-label">{name}</span>
            <span className="fr-switch">
              {POSITIONS[option].map((position) => (
                <button
                  key={position}
                  type="button"
                  className="fr-key"
                  aria-pressed={options[option] === position}
                  onClick={() => choose({ [option]: position })}
                >
                  {(positions as Record<string, string>)[position]}
                </button>
              ))}
            </span>
          </div>
        )
      })}
      <button type="button" className="fr-key" onClick={() => choose(FIRST)}>
        Reset view
      </button>
    </div>
  </details>
)

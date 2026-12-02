/**
 * The designer's tokens as the page's CSS: `design/system/project/tokens.json` is the one source of every
 * colour, face and size. Run by the build, so that a value changed there changes on the page.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

type Named<T> = { name: string; value: T }
export type Tokens = {
  color: { themes: { id: string }[]; tokens: Named<Record<string, string>>[] }
  type: {
    families: Record<string, string>
    groups: {
      family: string
      styles: {
        name: string
        fontSize: string
        lineHeight: string
        fontWeight: number
        letterSpacing?: string
      }[]
    }[]
  }
  spacing: { tokens: Named<string>[] }
  radius: { tokens: Named<string>[] }
}

export const SOURCE = join(import.meta.dirname, '../design/system/project/tokens.json')
export const TARGET = join(import.meta.dirname, 'src/tokens.css')

export const readTokens = () => JSON.parse(readFileSync(SOURCE, 'utf8')) as Tokens

export function cssOf({ color, type, spacing, radius }: Tokens): string {
  const block = (selector: string, values: [name: string, value: string][]) =>
    `${selector} {\n${values.map(([name, value]) => `  --${name}: ${value};\n`).join('')}}\n`
  return [
    '/* Generated from design/system/project/tokens.json by web/tokens.ts. Change the token, not this. */\n',
    ...color.themes.map(({ id }, i) =>
      block(
        // The first light is the one before the page has read the computer's.
        `${i === 0 ? ':root, ' : ''}[data-theme="${id}"]`,
        color.tokens.map((t) => [t.name, t.value[id]!]),
      ),
    ),
    block(':root', [
      ...[...spacing.tokens, ...radius.tokens].map((t): [string, string] => [t.name, t.value]),
      ...Object.entries(type.families).map(([name, face]): [string, string] => [`font-${name}`, face]),
      ...type.groups.flatMap(({ family, styles }) =>
        styles.flatMap((s): [string, string][] => [
          [`type-${s.name}`, `${s.fontWeight} ${s.fontSize}/${s.lineHeight} var(--font-${family})`],
          [`track-${s.name}`, s.letterSpacing ?? 'normal'],
        ]),
      ),
    ]),
  ].join('')
}

if (process.argv[1] === import.meta.filename) writeFileSync(TARGET, cssOf(readTokens()))

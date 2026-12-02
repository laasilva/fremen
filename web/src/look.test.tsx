import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { build } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Summary, TreeNode } from '../../server/events.ts'
import { readPage } from '../../server/files.ts'
import { Hub } from '../../server/hub.ts'
import { start, type Running } from '../../server/server.ts'
import { cssOf, readTokens, TARGET } from '../tokens.ts'
import { nodeClass, NodeText, readout } from './Canvas.tsx'
import { layout, NODE, traceOf } from './layout.ts'

const here = import.meta.dirname
const system = join(here, '../../design/system/project')
const read = (path: string) => readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const tokens = readTokens()
const own = read(join(here, 'style.css'))
const parts = read(join(system, 'components/bundle.css'))

describe('the values', () => {
  it('are those of tokens.json', () => {
    expect(readFileSync(TARGET, 'utf8'), 'Run: node web/tokens.ts').toBe(cssOf(tokens))
  })

  // The parts' file writes a font out in full, so a changed type token must change there too.
  it.each(tokens.type.groups.flatMap((g) => g.styles.map((s) => ({ ...s, family: g.family }))))(
    'give $name the type that the parts have',
    ({ fontWeight, fontSize, lineHeight, family }) => {
      const face = `font: ${fontWeight} ${fontSize}/${lineHeight} var(--font-${family})`
      // The strong and the small are written as a weight or a size on the body's.
      const inherited = family === 'text' && (parts.includes(`font-weight: ${fontWeight}`) || parts.includes(`font-size: ${fontSize}; line-height: ${lineHeight}`))
      expect(parts.includes(face) || inherited).toBe(true)
    },
  )

  /** What is typed by hand where a token exists. */
  function typed(css: string): string[] {
    const sizes = [...tokens.spacing.tokens.map((t) => t.value), ...tokens.type.groups.flatMap((g) => g.styles.flatMap((s) => [s.fontSize, s.lineHeight]))]
    // Below the first step of the scale there is no token, so 1px, 2px, 3px and such are drawing.
    return [...css.matchAll(/([\w-]+):\s*([^;{}]+);/g)].flatMap(([line, name, value]) => {
      const bare = value!.replace(/var\(--[\w-]+\)/g, '')
      const colour = /#[\da-f]{3,8}\b|\b(rgba?|hsla?|oklch|oklab|light-dark|color-mix)\(|\b(black|white|red|amber|orange|green|teal|blue|gr[ae]y|Canvas|CanvasText|GrayText)\b/i
      const face = /^font(-size|-weight)?$/.test(name!) && !/^\s*(inherit)?\s*$/.test(bare)
      const family = name === 'font-family' && bare.trim() !== ''
      const size = (bare.match(/\b\d+(\.\d+)?px\b/g) ?? []).some((px) => sizes.includes(px))
      return colour.test(bare) || face || family || size || /^(opacity|filter)$/.test(name!) && bare.trim() !== '0' ? [line] : []
    })
  }

  it('are never typed by hand in the page\'s own styles', () => {
    expect(typed(own)).toEqual([])
    for (const bad of ['color: #fff;', 'color: rgb(1, 2, 3);', 'background: white;', 'font: 13px sans-serif;', 'font-family: Michroma;', 'font-size: 11px;', 'padding: 1px 16px;', 'opacity: 0.5;'])
      expect(typed(`a { ${bad} }`), bad).toHaveLength(1)
    for (const file of readdirSync(here).filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.')))
      expect(read(join(here, file)), file).not.toMatch(/#[\da-f]{6}\b|\brgba?\(|font(Size|Family)/i)
  })
})

/** WCAG 2.2. */
function contrast(a: string, b: string): number {
  const light = (hex: string) => {
    const [r, g, blue] = [1, 3, 5].map((i) => {
      const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * blue!
  }
  const [high, low] = [light(a), light(b)].toSorted((x, y) => y - x)
  return (high! + 0.05) / (low! + 0.05)
}

/** The colours as the page gets them, in one light. */
const coloursIn = (theme: string) => {
  const css = readFileSync(TARGET, 'utf8')
  const block = css.slice(css.indexOf(`[data-theme="${theme}"]`)).split('}')[0]!
  return Object.fromEntries([...block.matchAll(/--([\w-]+): (#[\da-f]{6})/g)].map((m) => [m[1], m[2]!]))
}

describe.each(tokens.color.themes.map((t) => t.id))('the contrast in the %s light', (theme) => {
  const colours = coloursIn(theme)

  it('holds for every pair the designer measured', () => {
    const pairs = [...readFileSync(join(system, 'contrast.md'), 'utf8').matchAll(/^\| `([\w-]+)` on `([\w-]+)` \| ([\d.]+) /gm)]
    expect(pairs.length).toBeGreaterThan(20)
    for (const [, front, ground, floor] of pairs)
      expect(contrast(colours[front!]!, colours[ground!]!), `${front} on ${ground}`).toBeGreaterThanOrEqual(Number(floor) - 0.05)
  })

  it('is strongest on the strip that says a demo is invented', () => {
    const rule = own.match(theme === 'day' ? /\[data-theme='day'\] \.demo \{\s*color: var\(--([\w-]+)\)/ : /\n\.demo \{[^}]*\n\s*color: var\(--([\w-]+)\)/)
    const strip = contrast(colours.ink!, colours[rule![1]!]!)
    for (const ground of ['glass', 'panel', 'raised', 'bad-wash', 'pend-wash', 'ok-wash'])
      expect(strip, ground).toBeGreaterThanOrEqual(contrast(colours.ink!, colours[ground]!))
    expect(strip).toBeGreaterThan(contrast(colours['pend-ink']!, colours['pend-fill']!))
  })
})

it('moves nothing when the computer is set to reduce motion', () => {
  const motion = /(?<![\w-])(animation|transition|scroll-behavior)(-[\w]+)*:/
  /** What is left when the blocks for computers that allow motion are taken out. */
  const always = (css: string) => css.replace(/@media \(prefers-reduced-motion: no-preference\) \{(?:[^{}]*\{[^{}]*\})*\s*\}/g, '')
  expect(parts).toMatch(motion)
  expect(always(parts)).not.toMatch(motion)
  expect(always(own)).not.toMatch(motion)
  // The one move the page itself makes, to a thing that needs the owner.
  const durations = [...read(join(here, 'Canvas.tsx')).matchAll(/duration: ([^,}\n]+)/g)].map((m) => m[1]!.trim())
  expect(durations).toEqual(['still() ? 0 : 300'])
})

describe('the built page', () => {
  const out = mkdtempSync(join(tmpdir(), 'fremen-look-'))
  let running: Running
  const page = () => readPage(out)
  beforeAll(async () => {
    await build({ root: join(here, '..'), logLevel: 'silent', build: { outDir: out, emptyOutDir: true } })
    running = await start({ port: 0, hub: new Hub({
      port: 4747,
      workspaceFolders: [],
      repositories: [],
      githubEverySeconds: 120,
      prices: null,
      roster: [{ name: 'Ada', role: 'Planner', project: null, plans: true }],
    }), page: page() })
  }, 60_000)
  afterAll(async () => {
    await running.close()
    rmSync(out, { recursive: true })
  })
  const text = (end: string) => [...page()].filter(([path]) => path.endsWith(end)).map(([, f]) => f.body.toString()).join('\n')

  it('asks no other host for anything', async () => {
    const css = text('.css')
    const asked = [...css.matchAll(/url\(\s*["']?([^"')]+)/g)].map((m) => m[1]!)
    expect(asked.length).toBeGreaterThan(7)
    for (const url of asked) expect(url).toMatch(/^(\/assets\/|data:)/)
    expect(css).not.toMatch(/@import/)
    for (const [, url] of text('.html').matchAll(/(?:src|href)="([^"]+)"/g)) expect(url).toMatch(/^\/assets\//)
    // Whatever a script tried, the browser would refuse it.
    const { headers } = await fetch(`http://127.0.0.1:${running.port}/`)
    expect(headers.get('content-security-policy')).toMatch(/^default-src 'self';(?!.*(https?:|\*|-src))/)
  })

  it('gets the three faces from the hub', async () => {
    const faces = [...text('.css').matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => m[1]!)
    for (const stack of Object.values(tokens.type.families)) {
      const name = stack.split(',')[0]!.replaceAll('"', '')
      const files = faces.filter((f) => new RegExp(`font-family:\\s*["']?${name}`).test(f)).map((f) => f.match(/url\(["']?([^"')]+)/)![1]!)
      expect(files.length, name).toBeGreaterThan(0)
      for (const file of files) {
        const answer = await fetch(`http://127.0.0.1:${running.port}${file}`)
        expect([answer.status, answer.headers.get('content-type')]).toEqual([200, 'font/ttf'])
        expect((await answer.arrayBuffer()).byteLength).toBeGreaterThan(10_000)
      }
    }
  })
})

it('keeps each face\'s licence beside its files', () => {
  const fonts = join(here, '../fonts')
  const folders = readdirSync(fonts)
  expect(folders).toHaveLength(3)
  for (const folder of folders) {
    expect(existsSync(join(fonts, folder, 'OFL.txt')), folder).toBe(true)
    expect(readFileSync(join(fonts, folder, 'OFL.txt'), 'utf8')).toContain('SIL OPEN FONT LICENSE')
  }
})

describe('a node', () => {
  const node = (change: Partial<TreeNode> = {}): TreeNode => ({
    id: 'Ada', type: 'agent', name: 'Ada', role: 'Coder', status: 'idle', since: null, summary: null,
    holds: { sessions: [], pulls: [], merged: [], issues: [] }, children: [], ...change,
  })
  const summary = (state: Summary['state']): Summary => ({ state, open: 0, trouble: 0, merged: 0 })

  it('takes its frame from where its pull requests stand, and a closed one is dashed', () => {
    expect(nodeClass(node({ summary: summary('trouble') }), false)).toBe('fr-node static bad')
    expect(nodeClass(node({ summary: summary('pending'), status: 'closed' }), true)).toBe('fr-node static pend closed selected')
    expect(nodeClass(node({ type: 'project', status: null }), false)).toBe('fr-node static fr-group')
  })

  it('is one line when it is closed with nothing open or merged today', () => {
    const closed = node({ status: 'closed', summary: summary('none') })
    expect(nodeClass(closed, false)).toBe('fr-fold static')
    expect(renderToStaticMarkup(<NodeText node={closed} needs={0} now={0} />)).toContain('Ada · Coder · Closed')
  })

  it('stands under the one above it however high that is', () => {
    const [a, b] = [node({ id: 'a' }), node({ id: 'b' })]
    const tree = node({ id: 'p', children: [node({ id: 'g', type: 'project', children: [a, b] })] })
    const at = (heights: Map<string, number>) => new Map(layout(tree, [], heights).nodes.map((n) => [n.id, n.position.y]))
    const high = at(new Map([['a', 400]]))
    expect(high.get('b')! - high.get('a')!).toBeGreaterThan(400)
    expect(high.get('a')).toBe(at(new Map()).get('a'))
    expect(NODE.width).toBe(244)
  })
})

it('cuts every corner of a trace at 45 degrees, and marks where it meets the bar', () => {
  expect(traceOf('side', { sourceX: 10, sourceY: 50, targetX: 22, targetY: 120 })).toEqual({ path: 'M10 50V112l8 8H22', pad: null })
  expect(traceOf('top', { sourceX: 400, sourceY: 100, targetX: 100, targetY: 150 })).toEqual({ path: 'M400 100V132H108l-8 8V150', pad: [400, 132] })
  expect(traceOf('top', { sourceX: 400, sourceY: 100, targetX: 600, targetY: 150 }).path).toBe('M400 100V132H592l8 8V150')
  expect(traceOf('top', { sourceX: 400, sourceY: 100, targetX: 400, targetY: 150 }).path).toBe('M400 100V150')
})

it('reads out the real zoom and how far the view has moved', () => {
  expect(readout({ x: 0, y: 0, zoom: 1 }, 9)).toBe('ZM 100 · NS +0000 · EW +0000 · 9 on screen')
  expect(readout({ x: 120, y: -60, zoom: 0.5 }, 1)).toBe('ZM 50 · NS +0120 · EW -0240 · 1 on screen')
})

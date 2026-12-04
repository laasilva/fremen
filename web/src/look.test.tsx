import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { build } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Activities, Need, Summary, TreeNode } from '../../server/events.ts'
import { readPage } from '../../server/files.ts'
import { Hub } from '../../server/hub.ts'
import { Codes } from '../../server/signin/codes.ts'
import { start, type Running } from '../../server/server.ts'
import { cssOf, readTokens, TARGET } from '../tokens.ts'
import { isWorking, nodeClass, NodeText, readout, Trace } from './Canvas.tsx'
import { holderOf, needsIn } from './holding.ts'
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

  /** Where the parts' file writes each type style. It writes them out, so a changed token must change there too. */
  const WRITTEN: Record<string, string> = {
    wordmark: '.fr-wordmark', title: '.fr-title', name: '.fr-name', body: '.fr', strong: '.fr-you', 'item-title': '.fr-item-title', small: '.fr-state',
    figure: '.fr-mono', 'figure-big': '.fr-big', label: '.fr-label', key: '.fr-key',
  }
  /** What a rule says of its type, on top of the body's. */
  function typeOf(selector: string) {
    const rule = (name: string) => parts.split('\n').find((l) => l.startsWith(`${name} {`))?.split('{')[1] ?? ''
    const type: Record<string, string> = { letterSpacing: 'normal' }
    for (const [, name, value] of (rule('.fr') + rule(selector)).matchAll(/([\w-]+):\s*([^;{}]+)/g)) {
      const font = name === 'font' && value!.match(/^(\d+) (\w+)\/(\w+) var\(--font-(\w+)\)/)
      if (font) Object.assign(type, { fontWeight: font[1], fontSize: font[2], lineHeight: font[3], family: font[4] })
      if (name === 'font-weight') type.fontWeight = value!.trim()
      if (name === 'font-size') type.fontSize = value!.trim()
      if (name === 'line-height') type.lineHeight = value!.trim()
      if (name === 'letter-spacing') type.letterSpacing = value!.trim()
    }
    return type
  }

  it.each(tokens.type.groups.flatMap((g) => g.styles.map((s) => ({ ...s, family: g.family }))))(
    'give $name the type that the parts have',
    ({ name, fontWeight, fontSize, lineHeight, letterSpacing = 'normal', family }) =>
      expect(typeOf(WRITTEN[name]!)).toEqual({ fontWeight: `${fontWeight}`, fontSize, lineHeight, letterSpacing, family }),
  )

  const sizes = [
    ...tokens.spacing.tokens.map((t) => t.value),
    ...tokens.type.groups.flatMap((g) => g.styles.flatMap((s) => [s.fontSize, s.lineHeight])),
  ]
  /** What may stand where a colour can, beside a token. */
  const PLAIN = /^(transparent|currentColor|inherit|none|solid|dashed|0|\d+px|!important)$/

  /** What is typed by hand where a token exists. Below the first step of the scale a size is drawing. */
  function typed(css: string): string[] {
    return [...css.matchAll(/(?<=[{;]\s*)([\w-]+)\s*:\s*([^;{}]+)/g)].flatMap(([line, name, value]) => {
      const words = value!.replace(/var\(--[\w-]+\)/g, '').split(/[\s,]+/).filter(Boolean)
      const hasColour = /^(color|background|fill|stroke|border|outline|box-shadow|text-shadow|accent-color|caret-color)(-(color|top|right|bottom|left|image))*$|-color$/.test(name!)
      // A colour written as one is caught anywhere, such as in a value of the page's own.
      const colour = /#[\da-f]{3,8}\b|\b(rgb|hsl|hwb|lab|lch|oklch|oklab)a?\(|\b(light-dark|color-mix|color)\(/i.test(value!) || (hasColour && words.some((w) => !PLAIN.test(w)))
      const face = /^(font(-family|-size|-weight)?|line-height|letter-spacing)$/.test(name!) && words.some((w) => w !== 'inherit')
      const size = words.some((w) => [...w.matchAll(/(\d*\.?\d+)(px|r?em|pt|ch)\b/g)].some(([all, , unit]) => unit !== 'px' || sizes.includes(all)))
      const dimmed = /^(opacity|filter)$/.test(name!) && words.some((w) => w !== '0')
      return colour || face || size || dimmed ? [line] : []
    })
  }
  /** The same in a component: a style may only give a measured width or height. */
  const typedIn = (code: string) => [
    ...(code.match(/#[\da-f]{3,8}(?=['"`;\s])|\b(rgb|hsl|oklch|oklab)a?\(|\b(fill|stroke|color|bgColor|maskColor|nodeColor)=["{]/gi) ?? []),
    ...[...code.matchAll(/style=\{\{([^{}]*)\}\}/g)].flatMap((m) => [...m[1]!.matchAll(/(\w+):/g)].map((k) => k[1]!)).filter((k) => !/^(width|height)$/.test(k)),
  ]

  it('are never typed by hand in the page\'s own styles', () => {
    expect(typed(own)).toEqual([])
    for (const bad of ['--c: #fff;', '--c: rgb(1, 2, 3)', 'color: #fff;', 'color: #fff', 'color: yellow;', 'color: rgb(1, 2, 3);', 'background: white;', 'border: 1px solid red;', 'font: 13px sans-serif;', 'font-family: Michroma;', 'font-size: 11px;', 'letter-spacing: 1px;', 'padding: 1px 16px;', 'padding: 1rem;', 'margin: 0 1em', 'opacity: 0.5;', 'stroke: teal'])
      expect(typed(`a { ${bad} }`), bad).toHaveLength(1)
    for (const good of ['color: var(--ink);', 'border: 1px solid var(--edge)', 'background: none;', 'top: calc(100% + var(--space-3));'])
      expect(typed(`a { ${good} }`), good).toEqual([])
  })

  it('are never typed by hand in a component', () => {
    for (const file of readdirSync(here).filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.')))
      expect(typedIn(read(join(here, file))), file).toEqual([])
    for (const bad of ["style={{ color: '#fff' }}", "style={{ background: 'red' }}", 'fill="red"', "const c = '#a3180f'"])
      expect(typedIn(bad).length, bad).toBeGreaterThan(0)
  })
})

it('names every list, for who hears the page', () => {
  const files = readdirSync(here).filter((f) => f.endsWith('.tsx') && !f.includes('.test.'))
  const lists = files.flatMap((f) => [...read(join(here, f)).matchAll(/<(?:ul|ol)\b(?:[^>{]|\{[^}]*\})*>/g)].map((m) => `${f}: ${m[0]}`))
  expect(lists.length).toBeGreaterThan(12)
  expect(lists.filter((l) => !l.includes('aria-label='))).toEqual([])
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

const MOTION = /(?<![\w-])(animation|transition|scroll-behavior)(-[\w]+)*:/

describe('motion', () => {
  /** What is left when the blocks for one setting are taken out. */
  const without = (css: string, setting: string) =>
    css.replace(new RegExp(`@media \\(prefers-reduced-motion: ${setting}\\) \\{(?:[^{}]*\\{[^{}]*\\})*\\s*\\}`, 'g'), '')

  it('is only the two things the designer named, and only where motion is wanted', () => {
    expect([...parts.matchAll(/animation: ([\w-]+)/g)].map((m) => m[1])).toEqual(['fr-flow', 'fr-breathe'])
    expect(without(parts, 'no-preference')).not.toMatch(MOTION)
    expect(without(own, 'reduce')).not.toMatch(MOTION)
  })

  it('is asked for by no component but for the one move to a thing that needs the owner', () => {
    const sources = readdirSync(here).filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.'))
    const asks = (code: string) => code.match(/\banimated\b|\bbehavior\b|\.animate\(|\bduration: [^,}\n]+|startViewTransition/g) ?? []
    expect(sources.flatMap((f) => asks(read(join(here, f))))).toEqual(['duration: still() ? 0 : 300 '])
    for (const bad of ['{ animated: true }', "scrollIntoView({ behavior: 'smooth' })"]) expect(asks(bad)).toHaveLength(1)
  })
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
      owner: [],
      roster: [{ name: 'Ada', role: 'Planner', project: null, plans: true }],
    }), page: page(), signIn: { sessions: null, codes: new Codes() } })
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

  // The canvas library has animations of its own, outside any question of motion.
  it('switches every animation off, the library\'s too, when motion is to be reduced', () => {
    const css = text('.css')
    const rule = css.match(/@media \(prefers-reduced-motion:\s*reduce\)\s*\{([^{}]*)\{([^{}]*)\}/)
    expect(rule?.[1]).toMatch(/\*.*:before.*:after/s)
    for (const off of ['animation:none!important', 'transition:none!important', 'scroll-behavior:auto!important'])
      expect(rule![2]!.replace(/\s/g, '')).toContain(off)
    const important = css.match(/(animation|transition)[\w-]*:[^;}]*!important/g) ?? []
    expect(important).toHaveLength(2)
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

// The library writes `pointer-events: none` on a node that can't be dragged or selected, and the button inherits it.
it('lets the mouse reach a node', () => {
  expect(own).toMatch(/\.react-flow__node > button \{\s*pointer-events: auto;/)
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

  it('keeps its node when it is closed and drafts wait for its read, and says how many', () => {
    const draft = { name: 'example-org/lantern-site#20', title: 'T', url: 'u', since: '2030-01-01T10:00:00Z' }
    const reader = (n: number) =>
      node({
        status: 'closed',
        summary: summary('none'),
        holds: { sessions: [], pulls: [], merged: [], issues: [], toRead: Array.from({ length: n }, () => draft) },
      })
    const words = (n: number, needs: number) =>
      renderToStaticMarkup(<NodeText node={reader(n)} needs={needs} now={0} />).replace(/<[^>]+>/g, '')
    expect(nodeClass(reader(2), false)).toBe('fr-node static closed')
    // The canvas finds it by the item, and counts it.
    expect(holderOf(reader(2), 'reader:Ada')?.id).toBe('Ada')
    expect(needsIn(reader(2), [{ item: 'reader:Ada' } as Need])).toBe(1)
    expect(holderOf(node({ status: 'closed' }), 'reader:Ada')).toBeNull()
    expect(words(2, 1)).toMatch(/◆ 2 drafts wait for a read here$/)
    expect(words(2, 1)).not.toContain('for you')
    // Its own pull request for the owner is counted beside it.
    expect(words(1, 2)).toMatch(/◆ 1 for you · ◆ 1 draft waits for a read here$/)
  })

  it('is one line when it is closed with nothing open or merged today', () => {
    const closed = node({ status: 'closed', summary: summary('none') })
    expect(nodeClass(closed, false)).toBe('fr-fold static')
    expect(renderToStaticMarkup(<NodeText node={closed} needs={0} now={0} />)).toMatch(/Ada · Coder · Closed$/)
    const since = new Date(Date.parse('2030-01-01T10:00:00Z')).toISOString()
    const days = renderToStaticMarkup(<NodeText node={{ ...closed, since }} needs={0} now={Date.parse(since) + 3 * 86_400_000} />)
    expect(days).toMatch(/Ada · Coder · Closed · 3 days$/)
  })

  it('has the same frame when it is selected, folded or not', () => {
    const frame = (css: string, selector: string) => css.match(new RegExp(`\\${selector}\\.selected \\{([^}]*)\\}`))?.[1]!.replace(/[\s;]+/g, ' ').trim()
    expect(nodeClass(node({ status: 'closed', summary: summary('none') }), true)).toBe('fr-fold static selected')
    expect(frame(parts, '.fr-fold')).toBe(frame(parts, '.fr-node'))
    expect(frame(parts, '.fr-fold')).toContain('outline')
  })

  it('shows the keyboard on it when it is selected too', () => {
    // A selected one has an outline of its own, from two classes. A plain :focus-visible weighs less.
    for (const part of ['fr-node', 'fr-fold']) {
      const css = parts.slice(parts.indexOf(`.${part}.selected`)) + own
      expect(css, part).toMatch(new RegExp(`\\.${part}:focus-visible[^{]*\\{\\s*outline: 2px solid var\\(--ink\\)`))
    }
  })

  it('stands under the one above it however high that is', () => {
    const [a, b] = [node({ id: 'a' }), node({ id: 'b' })]
    const tree = node({ id: 'p', children: [node({ id: 'g', type: 'project', children: [a, b] })] })
    const at = (heights: Map<string, number>) => new Map(layout(tree, [], heights).nodes.map((n) => [n.id, n.position.y]))
    const high = at(new Map([['a', 400]]))
    expect(high.get('b')! - high.get('a')!).toBeGreaterThan(400)
    expect(high.get('a')).toBe(at(new Map()).get('a'))
    expect(NODE.width).toBe(244)
    // A tall planner moves the groups, and the tallest group moves every group's agents.
    expect(at(new Map([['p', 500]])).get('g')).toBeGreaterThan(500)
    const tall = at(new Map([['p', 100], ['g', 600]]))
    expect(tall.get('a')! - tall.get('g')!).toBeGreaterThan(600)
    const other = node({ id: 'o', type: 'project', children: [node({ id: 'c' })] })
    const two = layout({ ...tree, children: [...tree.children, other] }, [], new Map([['g', 600]])).nodes
    expect(new Set(two.filter((n) => ['a', 'c'].includes(n.id)).map((n) => n.position.y)).size).toBe(1)
  })

  it('has dashes on its trace only while its agent is in a turn and not quiet', () => {
    const now = Date.parse('2030-01-01T12:00:00Z')
    const called = (minutes: number) => {
      const at = new Date(now - minutes * 60_000).toISOString()
      return { Ada: { calls: [{ name: 'Read', at, end: at }] } } as unknown as Activities
    }
    const busy = node({ status: 'busy' })
    expect(isWorking(busy, called(2), now)).toBe(true)
    expect(isWorking(busy, called(11), now)).toBe(false)
    for (const status of ['idle', 'open', 'closed', 'unknown'] as const) expect(isWorking(node({ status }), called(2), now)).toBe(false)
    expect(isWorking(node({ type: 'project', status: null }), {}, now)).toBe(false)
    const drawn = (to: TreeNode) => {
      const props = { data: { to }, targetHandleId: 'agent', sourceX: 0, sourceY: 0, targetX: 20, targetY: 50 }
      return renderToStaticMarkup(<svg><Trace {...(props as unknown as Parameters<typeof Trace>[0])} /></svg>)
    }
    expect(drawn(busy)).toContain('fr-flow')
    expect(drawn(node())).not.toContain('fr-flow')
  })
})

it('cuts every corner of a trace at 45 degrees, and marks where it meets the bar', () => {
  expect(traceOf('agent', { sourceX: 10, sourceY: 50, targetX: 22, targetY: 120 })).toEqual({ path: 'M10 50V112l8 8H22', pad: null })
  expect(traceOf('group', { sourceX: 400, sourceY: 100, targetX: 100, targetY: 150 })).toEqual({ path: 'M400 100V132H108l-8 8V150', pad: [400, 132] })
  expect(traceOf('group', { sourceX: 400, sourceY: 100, targetX: 600, targetY: 150 }).path).toBe('M400 100V132H592l8 8V150')
  expect(traceOf('group', { sourceX: 400, sourceY: 100, targetX: 400, targetY: 150 }).path).toBe('M400 100V150')
  // With less room than a corner it doesn't come back on itself.
  expect(traceOf('group', { sourceX: 400, sourceY: 100, targetX: 403, targetY: 150 }).path).toBe('M400 100V132H400l3 3V150')
})

it('turns the traces with the tree', () => {
  expect(traceOf('agent', { sourceX: 534, sourceY: 10, targetX: 682, targetY: 22 }, 'right')).toEqual({ path: 'M534 10H674l8 8V22', pad: null })
  expect(traceOf('group', { sourceX: 244, sourceY: 200, targetX: 288, targetY: 30 }, 'right')).toEqual({ path: 'M244 200H270V38l8 -8H288', pad: [270, 200] })
  expect(traceOf('group', { sourceX: 244, sourceY: 200, targetX: 288, targetY: 370 }, 'right').path).toBe('M244 200H270V362l8 8H288')
})

it('reads out the real zoom and how far the view has moved', () => {
  expect(readout({ x: 0, y: 0, zoom: 1 }, 9)).toBe('ZM 100 · NS +0000 · EW +0000 · 9 on screen')
  // What rounds to nothing has no minus.
  expect(readout({ x: 0.2, y: 0.4, zoom: 1 }, 9)).toBe('ZM 100 · NS +0000 · EW +0000 · 9 on screen')
  expect(readout({ x: 120, y: -60, zoom: 0.5 }, 1)).toBe('ZM 50 · NS +0120 · EW −0240 · 1 on screen')
})

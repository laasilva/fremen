/**
 * A pass over the whole page as a person meets it, with no package: a browser that is on this computer, real
 * mouse and key events, and the accessibility tree that browser computes.
 *
 *   ./fremen.sh demo --no-open
 *   node web/pass.mjs "http://127.0.0.1:4748/#open=$(node server/signin/cli.ts --demo=4748 open)" [the browser's program]
 *
 * The address carries a one-time code, as `./fremen.sh demo open` gives the browser, so the pass signs in
 * as a person does. The code works for a minute.
 *
 * It runs on a demo only, and says each thing it looked at. `npm test` has no browser and doesn't run it.
 * Chrome, Edge and other browsers on Chromium understand it. Firefox doesn't.
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const USUAL = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
]
const [url, program = USUAL.find((p) => existsSync(p))] = process.argv.slice(2)
if (!url || !program) {
  console.error('Usage: node web/pass.mjs <the address of a demo> [the program of a browser on Chromium]')
  process.exit(2)
}

const wait = (ms) => new Promise((done) => setTimeout(done, ms))
const profile = mkdtempSync(join(tmpdir(), 'fremen-pass-'))
const browser = spawn(program, ['--headless=new', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'])
let said = ''
browser.stderr.on('data', (d) => (said += d))
for (let i = 0; i < 80 && !/ws:\/\/\S+/.test(said); i++) await wait(250)
const port = /ws:\/\/127\.0\.0\.1:(\d+)/.exec(said)?.[1]
if (!port) {
  browser.kill()
  await wait(500)
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
  console.error('The browser did not start.')
  process.exit(2)
}
const target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page')
const socket = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((done) => (socket.onopen = done))
let asked = 0
const answers = new Map()
const errors = []
const refused = []
socket.onmessage = ({ data }) => {
  const m = JSON.parse(data)
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)
  // What the content policy refused shows on the browser's console, and as an issue of the page.
  if (m.method === 'Log.entryAdded' && /Content Security Policy/i.test(m.params.entry.text)) refused.push(m.params.entry.text)
  if (m.method === 'Audits.issueAdded' && m.params.issue.code === 'ContentSecurityPolicyIssue') refused.push(JSON.stringify(m.params.issue.details))
  answers.get(m.id)?.(m.result ?? m.error)
}
const send = (method, params = {}) =>
  new Promise((done) => {
    answers.set(++asked, done)
    socket.send(JSON.stringify({ id: asked, method, params }))
  })
const page = async (code) => {
  const { result, exceptionDetails } = await send('Runtime.evaluate', { expression: code, returnByValue: true, awaitPromise: true })
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
  return result.value
}

let failed = 0
let looked = 0
/** `got` is what is wrong, so an empty list, an empty text, false and undefined are right. */
function check(what, got) {
  looked++
  const wrong = Array.isArray(got) ? got.length > 0 : Boolean(got)
  if (wrong) failed++
  console.log(`${wrong ? 'WRONG' : 'right'}  ${what}${wrong ? `\n       ${[got].flat().slice(0, 12).join('\n       ')}` : ''}`)
}

const KEYS = { Tab: 9, Enter: 13, Escape: 27 }
async function press(key, shift = false) {
  const event = { key, code: key, windowsVirtualKeyCode: KEYS[key], modifiers: shift ? 8 : 0 }
  await send('Input.dispatchKeyEvent', { type: 'keyDown', ...event, ...(key === 'Enter' && { text: '\r' }) })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...event })
  await wait(40)
}
const mouse = (type, x, y, more = {}) =>
  send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !more.buttons ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1, ...more })
async function click(x, y) {
  await mouse('mouseMoved', x, y)
  await mouse('mousePressed', x, y, { buttons: 1 })
  await mouse('mouseReleased', x, y)
  await wait(700)
}

/** What the keyboard is on, and whether a person can see that. */
const FOCUSED = `(() => {
  const e = document.activeElement
  if (!e || e === document.body) return null
  // The title of a row is its key, and the frame is round the row.
  const r = e.getBoundingClientRect(), style = getComputedStyle(e, e.matches('button.fr-row-title') ? '::after' : undefined)
  const at = document.elementFromPoint(r.left + Math.min(r.width / 2, 40), r.top + r.height / 2)
  const name = (e.getAttribute('aria-label') ?? e.textContent).trim().replace(/\\s+/g, ' ').slice(0, 60)
  return {
    id: e.dataset.node ?? e.dataset.opens ?? null, tag: e.tagName, name,
    node: e.dataset.node ?? null, inPanel: e.closest('.fr-panel') !== null, expanded: e.getAttribute('aria-expanded') ?? (e.tagName === 'SUMMARY' ? String(e.parentElement.open) : null),
    hidden: !(e === at || e.contains(at)), outline: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2,
  }
})()`
const focused = () => page(FOCUSED)
/** Everything Tab reaches from the top of the page, or from where the keyboard is. */
async function walk(fromTop = true, most = 250) {
  if (fromTop) await page(`document.activeElement.blur(), getSelection().removeAllRanges(), document.body.setAttribute('tabindex', '-1'), document.body.focus(), document.body.removeAttribute('tabindex')`)
  const seen = []
  for (let i = 0; i < most; i++) {
    await press('Tab')
    const at = await focused()
    // After a reload the browser goes from the last thing to the first, with nothing between them.
    const same = (f) => JSON.stringify([f.tag, f.id, f.name])
    if (at === null || (!fromTop && !at.inPanel) || (seen.length > 0 && same(at) === same(seen[0]))) break
    seen.push(at)
  }
  return seen
}
const unseen = (seen) => seen.filter((f) => f.hidden || !f.outline).map((f) => `${f.name}${f.hidden ? ' is hidden' : ''}${f.outline ? '' : ' has no outline'}`)
const panel = () => page(`document.querySelector('.fr-panel')?.getAttribute('aria-label') ?? null`)
const nodes = () => page(`[...document.querySelectorAll('[data-node]')].map((n) => ({ id: n.dataset.node, name: n.querySelector('.fr-name')?.textContent ?? n.textContent.split(' · ')[0] }))`)
const boxOf = (id) => page(`(() => { const r = document.querySelector('[data-node="' + CSS.escape(${JSON.stringify(id)}) + '"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`)
const fit = async () => {
  await page(`[...document.querySelectorAll('.fr-coord .fr-key')].at(-1).click()`)
  await wait(400)
}
const focusNode = (id) => page(`document.querySelector('[data-node="' + CSS.escape(${JSON.stringify(id)}) + '"]').focus()`)
const size = (width, height = 1000) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
const media = (light, motion = 'no-preference') =>
  send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: light }, { name: 'prefers-reduced-motion', value: motion }] })

/** A part of the tree with no name, by the element it stands for. */
async function described(n) {
  const { node } = await send('DOM.describeNode', { backendNodeId: n.backendDOMNodeId })
  const attributes = node?.attributes ?? []
  return `${n.role.value}: ${node?.nodeName} ${attributes[attributes.indexOf('class') + 1] ?? ''}`
}

async function accessible(where) {
  const { nodes: all } = await send('Accessibility.getFullAXTree')
  const told = all.filter((n) => !n.ignored)
  const role = (n) => n.role?.value ?? ''
  const name = (n) => (n.name?.value ?? '').trim()
  const has = (n, p) => n.properties?.some((q) => q.name === p)
  const NAMED = /^(button|link|heading|list|image|img|complementary|group|DisclosureTriangle.*)$/
  // A group that is a closed or open list is named by its key.
  const nameless = told.filter((n) => NAMED.test(role(n)) && name(n) === '' && !(role(n) === 'group' && !has(n, 'labelledby')))
  check(`${where}: each key, link, heading, list and picture has a name`, await Promise.all(nameless.map(described)))
  check(`${where}: each list that opens says whether it is open`, told.filter((n) => /^DisclosureTriangle/.test(role(n)) && !has(n, 'expanded')).map(name))
  check(`${where}: nothing is an id of the page's own`, told.map(name).filter((n) => /\b(agent|project|session):|rf__/.test(n)))
  check(`${where}: nothing takes the keys a screen reader uses`, told.filter((n) => role(n) === 'application').map(name))
  return told.map((n) => ({ role: role(n), name: name(n), pressed: n.properties?.find((p) => p.name === 'pressed')?.value.value }))
}

try {
  await send('Runtime.enable')
  await send('Log.enable')
  await send('Audits.enable')
  await send('Page.enable')
  await send('Accessibility.enable')
  await size(1400)
  await media('dark')
  // A stand-in for the browser's notices. It says how often it was asked, gives no answer first, and then refuses.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    window.asked = 0
    window.Notification = { permission: 'default', requestPermission: async () => (Notification.permission = window.asked++ ? 'denied' : 'default') }
  ` })
  await send('Page.navigate', { url })
  for (let i = 0; i < 60 && !(await page(`document.querySelectorAll('[data-node]').length > 5 && document.querySelectorAll('.fr-strip').length > 2`)); i++) await wait(250)
  if (await page(`!!document.querySelector('.fr-signed-out')`)) throw new Error('The page is not signed in: give the pass an address with a fresh code.')
  if (!(await page(`/Invented data/.test(document.querySelector('.demo')?.textContent ?? '')`))) throw new Error('This is no demo. The pass runs on invented data only.')

  console.log('\nThe sign-in')
  check('the code left the address before anything else', await page(`location.hash + location.search`))
  check('the browser keeps a token for this hub', !(await page(`/^[A-Za-z0-9_-]{43}$/.test(localStorage.getItem('fremen.token') ?? '')`)))
  check('a request without it gets nothing of the hub', await page(`fetch('/agent?name=Tomas').then(async (r) => r.status === 401 && (await r.text()).startsWith('Run ./fremen.sh open') ? '' : r.status)`))
  await wait(1200)
  const all = await nodes()

  console.log('\nThe mouse: real events, at the place of the node')
  const missed = []
  for (const n of all) {
    await fit()
    const { x, y } = await boxOf(n.id)
    await click(x, y)
    const open = await panel()
    if (open !== n.name) missed.push(`${n.name} opened ${open}`)
    await press('Escape')
    await wait(250)
  }
  check('a click on each node opens its panel', missed)
  await fit()
  const moved = () => page(`document.querySelector('.react-flow__viewport').style.transform`)
  const before = await moved()
  const from = await boxOf(all[1].id)
  await mouse('mouseMoved', from.x, from.y)
  await mouse('mousePressed', from.x, from.y, { buttons: 1 })
  for (let i = 1; i <= 8; i++) await mouse('mouseMoved', from.x + i * 10, from.y + i * 5, { buttons: 1 })
  await mouse('mouseReleased', from.x + 80, from.y + 40)
  await wait(500)
  check('dragging from a node pans the canvas', before === (await moved()) && 'it did not move')
  check('dragging from a node opens nothing', await panel())
  await fit()

  console.log('\nThe keyboard alone')
  for (const light of ['dark', 'light']) {
    await media(light)
    await wait(200)
    const seen = await walk()
    check(`${light}: Tab reaches each node, in the order of the page`, JSON.stringify(seen.flatMap((f) => f.node ?? [])) !== JSON.stringify(all.map((n) => n.id)) && seen.flatMap((f) => f.node ?? []))
    check(`${light}: what the keyboard is on can be seen, and has its outline`, unseen(seen))
  }
  await media('dark')

  const lists = await page(`document.querySelectorAll('.fr-bar .drop').length`)
  for (let i = 0; i < lists; i++) {
    const key = `document.querySelectorAll('.fr-bar .drop > summary')[${i}]`
    const name = await page(`(${key}).textContent.trim().slice(0, 20)`)
    await page(`(${key}).focus()`)
    await press('Enter')
    const open = await focused()
    await press('Escape')
    const shut = await focused()
    check(`"${name}" opens with Enter and closes with Escape, and the keyboard stays on it`, !(open.expanded === 'true' && shut.expanded === 'false' && shut.tag === 'SUMMARY'))
    await page(`(${key}).parentElement.open = true, (${key}).focus()`)
    const isOpen = await page(`(${key}).parentElement.open`)
    // Tab, until it is on something that isn't in this list.
    for (let k = 0; k < 80; k++) {
      await press('Tab')
      if (!(await page(`(${key}).parentElement.contains(document.activeElement)`))) break
    }
    const left = await page(`!(${key}).parentElement.contains(document.activeElement)`)
    check(`"${name}" closes when the keyboard leaves it`, !(isOpen && left) ? 'it was never opened and left' : (await page(`(${key}).parentElement.open`)) && 'it stays open')
    await page(`(${key}).parentElement.open = false`)
  }

  // With a panel open the canvas is narrower, and "Fit" was for the whole of it.
  await fit()
  await focusNode(all[0].id)
  await press('Enter')
  await wait(500)
  const cut = `[...document.querySelectorAll('[data-node]')].filter((n) => { const r = n.getBoundingClientRect(), c = document.querySelector('.fr-canvas').getBoundingClientRect(); return r.left < c.left || r.right > c.right || r.top < c.top || r.bottom > c.bottom }).length`
  const outside = await page(cut)
  check('a panel cuts some nodes off, so that this looks at the right thing', outside === 0)
  /** Through every node with Tab, and then back with Shift and Tab. Which of them, if they fit, are not whole in view. */
  const notInView = async () => {
    const wrong = []
    await page(`document.querySelector('.fr-bar .drop.end > summary').focus()`)
    for (let i = 0; i < 2 * all.length - 1; i++) {
      await press('Tab', i >= all.length)
      // The library puts its box back a moment after the browser has scrolled it.
      await wait(80)
      const at = await page(`(() => {
        const e = document.activeElement, r = e.getBoundingClientRect(), c = document.querySelector('.fr-canvas').getBoundingClientRect()
        const past = [c.left - r.left, r.right - c.right, c.top - r.top, r.bottom - c.bottom].map(Math.round)
        // What is drawn over the canvas: the notices at the top, and the keys, the figures and the map at the bottom.
        const [notes, ...foot] = ['.notes', '.fr-coord', '.map'].map((s) => document.querySelector(s).getBoundingClientRect())
        const top = notes.height > 0 ? notes.bottom : c.top, bottom = Math.min(...foot.map((f) => f.top))
        const near = Math.round(Math.min(r.top - top, bottom - r.bottom))
        return {
          node: e.dataset.node ?? null, fits: r.width <= c.width - 32 && r.height <= c.height - 32, past, whole: past.every((p) => p <= 0),
          clear: r.height > bottom - top - 32 || near >= 15, near,
        }
      })()`)
      if (!at.node || (at.fits && !at.whole)) wrong.push(`${at.node ?? 'no node'}: past the left, right, top and bottom by ${at.past}`)
      else if (!at.clear) wrong.push(`${at.node}: ${at.near} from what is drawn over the canvas, where 16 is right`)
    }
    return wrong
  }
  check('Tab moves a node that is out of view into it', await notInView())
  await press('Escape')
  await wait(300)
  // Opened a second time, the page has a notice at the top, about what changed since.
  await send('Page.reload')
  for (let i = 0; i < 60 && !(await page(`document.querySelectorAll('[data-node]').length > 5 && document.querySelector('.notes').textContent !== ''`)); i++) await wait(250)
  await wait(1200)
  check('the page has a notice over the canvas, so that this looks at the right thing', !(await page(`document.querySelector('.notes').textContent !== ''`)))
  for (const times of [0, 2, 3, 4]) {
    await fit()
    for (let i = 0; i < times; i++) {
      const { x, y } = await page(`(() => { const r = document.querySelector('[aria-label="Zoom in"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`)
      await click(x, y)
    }
    check(`and at ${await page(`document.querySelector('.fr-coord .fr-label').textContent.split(' · ')[0]`)}, whichever edge cut it`, await notInView())
  }
  await fit()

  const lost = { open: [], back: [], keys: [], shut: [], inside: [], hidden: [] }
  for (const n of all) {
    await fit()
    await focusNode(n.id)
    await press('Enter')
    await wait(500)
    if ((await panel()) !== n.name) lost.open.push(n.name)
    const inPanel = await walk(false)
    lost.hidden.push(...unseen(inPanel).map((w) => `${n.name}: ${w}`))
    // Each list that is closed opens, shows its rows to Tab, and closes.
    const closed = inPanel.filter((f) => f.expanded === 'false' && f.tag === 'BUTTON')
    for (const c of closed) {
      const key = `[...document.querySelectorAll('.fr-panel button[aria-expanded]')].find((b) => b.textContent.trim().replace(/\\s+/g, ' ').slice(0, 60) === ${JSON.stringify(c.name)})`
      await page(`(${key}).focus()`)
      const rows = await page(`document.querySelector('.fr-panel').innerText.length`)
      await press('Enter')
      if ((await focused())?.expanded !== 'true' || (await page(`document.querySelector('.fr-panel').innerText.length`)) <= rows) lost.keys.push(`${n.name}: ${c.name}`)
      await press('Enter')
      if ((await focused())?.expanded !== 'false') lost.shut.push(`${n.name}: ${c.name}`)
    }
    // Each row opens what it is about, and Escape comes back to the same row.
    for (const r of inPanel.filter((f) => f.id && f.tag === 'BUTTON')) {
      await page(`document.querySelector('.fr-panel [data-opens="' + CSS.escape(${JSON.stringify(r.id)}) + '"]').focus()`)
      await press('Enter')
      await wait(200)
      const inside = await focused()
      if (!/^Back to /.test(inside?.name ?? '')) lost.inside.push(`${n.name}: ${r.name}: ${inside?.name}`)
      await press('Escape')
      await wait(200)
      const back = await focused()
      if (back?.id !== r.id) lost.back.push(`${n.name}: ${r.name}: ${back?.name ?? 'nowhere'}`)
    }
    await press('Escape')
    await wait(300)
    const back = await focused()
    if ((await panel()) !== null || back?.node !== n.id) lost.back.push(`${n.name}: the panel: ${back?.name ?? 'nowhere'}`)
  }
  check('Enter on each node opens its panel', lost.open)
  check('in each panel, what the keyboard is on can be seen, and has its outline', lost.hidden)
  check('each closed list in a panel opens with Enter', lost.keys)
  check('and closes with it', lost.shut)
  check('each row opens what it is about', lost.inside)
  check('Escape goes back to the row, and then to the node', lost.back)

  console.log('\n"For you"')
  await fit()
  const middle = (what) => page(`(() => { const r = document.querySelector(${JSON.stringify(what)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`)
  const key = await middle('[data-needs]')
  await click(key.x, key.y)
  check('a click on "Needs you" opens it', (await panel()) !== 'For you' && `it opened ${await panel()}`)
  await click(key.x, key.y)
  check('and another closes it', await panel())
  await page(`document.querySelector('[data-needs]').focus()`)
  await press('Enter')
  await wait(500)
  const listed = await walk(false)
  check('what the keyboard is on can be seen, and has its outline', unseen(listed))
  const rows = listed.filter((f) => f.id && f.tag === 'BUTTON')
  check('its key says how many rows it has', !(await page(`document.querySelector('[data-needs]').textContent.endsWith(' ${rows.length}')`)) && `it has ${rows.length}`)
  check('no words of it are cut', await page(`[...document.querySelectorAll('.fr-panel, .fr-panel *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && getComputedStyle(e).display !== 'inline').map((e) => e.className + ': ' + e.textContent.slice(0, 40))`))
  const strayed = []
  const ringed = () => page(`(() => {
    const e = document.querySelector('[data-node][aria-pressed=true]')
    if (!e) return null
    const r = e.getBoundingClientRect(), c = document.querySelector('.fr-canvas').getBoundingClientRect()
    return { id: e.dataset.node, whole: r.left >= c.left && r.right <= c.right && r.top >= c.top && r.bottom <= c.bottom }
  })()`)
  for (const [i, r] of rows.entries()) {
    await page(`document.querySelector('.fr-panel [data-opens="' + CSS.escape(${JSON.stringify(r.id)}) + '"]').focus()`)
    await press('Enter')
    await wait(500)
    const at = await focused()
    const place = await page(`document.querySelector('.steps [role=status]').textContent`)
    const ring = await ringed()
    if (at?.name !== '‹ For you' || place !== `${i + 1} of ${rows.length}` || !ring?.whole) strayed.push(`${r.name}: ${at?.name}, ${place}, ${JSON.stringify(ring)}`)
    await press('Escape')
    await wait(250)
    const back = await focused()
    if (back?.id !== r.id) strayed.push(`${r.name}: Escape went to ${back?.name ?? 'nowhere'}`)
  }
  check('each row opens its facts with its place and its node ringed in view, and Escape goes back to the row', strayed)
  await page(`document.querySelector('.fr-panel [data-opens]').focus()`)
  await press('Enter')
  await wait(300)
  await page(`document.querySelector('[aria-label=Next]').focus()`)
  const through = []
  for (let i = 0; i < rows.length; i++) {
    through.push(await panel())
    await press('Enter')
    await wait(400)
    if ((await focused())?.name !== 'Next') through.push('the keyboard left the key')
  }
  check('"›" goes through the list in its order and back to the first, and keeps the keyboard', JSON.stringify([...through, await panel()]) !== JSON.stringify([...rows.map((r) => r.name), rows[0].name]) && through)
  for (const b of [1, 2]) {
    await page(`document.querySelector('[aria-label=Previous]').click()`)
    await wait(300)
  }
  const last = await panel()
  await accessible('The facts of a thing for you')
  await press('Escape')
  await wait(250)
  const on = await focused()
  check('"‹ For you" goes back to the row of the thing that was open, not the one first opened', on?.name !== last || on.hidden ? `it went to ${on?.name}, from ${last}` : on.name === rows[0].name && 'that was the first')
  check('a press anywhere on a row opens it, and its arrow stays a link', await (async () => {
    const wrong = []
    const row = `.fr-panel [aria-label^="To merge"] .fr-row`
    const title = await page(`document.querySelector('${row} [data-opens]').textContent`)
    for (const line of ['.fr-row-facts', '.fr-row-state']) {
      await page(`document.querySelector('${row} ${line}').scrollIntoView({ block: 'center' })`)
      const at = await middle(`${row} ${line}`)
      await click(at.x, at.y)
      if ((await panel()) !== title) wrong.push(`${line} opened ${await panel()}`)
      await press('Escape')
      await wait(250)
    }
    if (!(await page(`(() => { const a = document.querySelector('${row} .fr-row-out'), r = a.getBoundingClientRect(); return a.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) })()`))) wrong.push('the arrow is under the row')
    return wrong
  })())
  check('"Stopped on you" is the first part, with Ines, and nothing in it goes to GitHub', await page(`(() => {
    const first = document.querySelector('.fr-panel ol.fr-rows')
    if (first?.getAttribute('aria-label') !== 'Stopped on you') return 'the first part is ' + first?.getAttribute('aria-label')
    if (!/^Ines asked a question/.test(first.textContent)) return first.textContent.slice(0, 60)
    return first.querySelector('a') && 'it has a link'
  })()`))
  check('a press on its row opens its facts, and no words of the question are on the page', await (async () => {
    const at = await middle(`.fr-panel [aria-label="Stopped on you"] .fr-row-facts`)
    await click(at.x, at.y)
    await wait(300)
    const text = await page(`document.body.textContent`)
    const wrong = []
    if (!text.includes('What it asked stays in its session')) wrong.push(`it opened ${await panel()}`)
    if (/Invented (question|choice)/.test(text)) wrong.push('the question is on the page')
    await press('Escape')
    await wait(250)
    return wrong
  })())
  check('Bram waits for a yes to Bash: in the list, in his panel with his own line, and never the command', await (async () => {
    const wrong = []
    const rows = await page(`document.querySelector('.fr-panel [aria-label="Stopped on you"]').textContent`)
    if (!/Bram wants to run Bash/.test(rows)) wrong.push(rows.slice(0, 120))
    const node = await page(`[...document.querySelectorAll('[data-node]')].find((e) => e.textContent.startsWith('Bram'))?.textContent ?? 'no node'`)
    if (!/Waiting · \d+ min.*Wants to run Bash.*Stopped on you · \d+ min/.test(node)) wrong.push(node.slice(0, 160))
    await page(`[...document.querySelectorAll('[data-node]')].find((e) => e.textContent.startsWith('Bram')).click()`)
    await wait(500)
    const text = await page(`document.querySelector('.fr-panel').textContent`)
    if (!/Bram says of the command.*Build the site to try it without a network/.test(text)) wrong.push(text.slice(0, 300))
    if (!/no answer for \d+ min/.test(text)) wrong.push('its call has no "no answer for"')
    if (/never-shown|invented-command/.test(await page(`document.documentElement.outerHTML`))) wrong.push('the command is on the page')
    await press('Escape')
    await wait(250)
    await click(...Object.values(await middle('[data-needs]')))
    await wait(400)
    return wrong
  })())
  check('Ines\'s node says "Stopped on you"', await page(`(() => {
    const n = [...document.querySelectorAll('[data-node]')].find((e) => e.textContent.startsWith('Ines'))
    return !n ? 'no node for Ines' : !n.textContent.includes('Stopped on you') && n.textContent.slice(0, 80)
  })()`))
  await accessible('The list of "For you"')
  await press('Escape')
  await wait(300)
  check('Escape closes it, and the keyboard is on "Needs you"', !(await page(`document.activeElement.matches('[data-needs]') && !document.querySelector('.fr-panel')`)))

  console.log("\nWhat a screen reader is told: the browser's accessibility tree, not a screen reader")
  await fit()
  await accessible('The canvas')
  await page(`document.querySelectorAll('.drop').forEach((d) => d.removeAttribute('name')), document.querySelectorAll('.drop').forEach((d) => (d.open = true))`)
  await wait(200)
  const open = await accessible('The lists of the bar, open')
  check('a pressed key is told as pressed', !open.some((n) => n.role === 'button' && n.pressed === 'true'))
  await page(`document.querySelectorAll('.drop').forEach((d) => (d.open = false)), document.querySelectorAll('.drop').forEach((d) => d.setAttribute('name', 'bar'))`)
  for (const n of all) {
    await focusNode(n.id)
    await press('Enter')
    await wait(500)
    await page(`document.querySelectorAll('.fr-panel button[aria-expanded=false]').forEach((b) => b.click())`)
    await wait(200)
    await accessible(`The panel of ${n.name}`)
    await page(`document.querySelectorAll('.fr-panel button[aria-expanded=true]').forEach((b) => b.click())`)
    await press('Escape')
    await wait(200)
  }

  console.log('\nNarrow and wide')
  const option = async (name) => {
    await page(`[...document.querySelectorAll('.fr-switch button, .dropped > .fr-key')].find((b) => b.textContent === ${JSON.stringify(name)}).click()`)
    await wait(900)
  }
  for (const direction of ['Down', 'Right']) {
    await option(direction)
    for (const width of [1000, 1240, 1600, 2560]) {
      await size(width)
      await wait(300)
      await fit()
      check(`${direction}, ${width} wide: nothing is cut or over another, and the page doesn't scroll sideways`, await page(`(() => {
        const wrong = []
        if (document.documentElement.scrollWidth > innerWidth) wrong.push('the page scrolls sideways')
        for (const e of document.querySelectorAll('.fr-bar summary, .fr-bar .fr-key, .fr-bar h1')) {
          if (!e.checkVisibility() || e.closest('.dropped')) continue
          const r = e.getBoundingClientRect()
          if (r.left < 0 || r.right > innerWidth) wrong.push(e.textContent + ' is cut')
        }
        const boxes = [...document.querySelectorAll('[data-node]')].map((e) => [e, e.getBoundingClientRect()])
        for (const [a, p] of boxes) {
          for (const [b, q] of boxes)
            if (a !== b && p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) wrong.push(a.dataset.node + ' over ' + b.dataset.node)
          // The brackets stand outside the frame, so it is the words that are looked at.
          for (const words of a.querySelectorAll('span, strong, div')) {
            const r = words.getBoundingClientRect()
            if (r.width > 0 && (r.right > p.right + 1 || r.bottom > p.bottom + 1)) wrong.push(a.dataset.node + ' cuts "' + words.textContent.slice(0, 30) + '"')
          }
        }
        return wrong
      })()`))
    }
  }
  await option('Reset view')

  console.log('\nNot released')
  {
  await size(1400)
  await fit()
  const lantern = all.find((n) => n.name === 'Lantern')
  const words = await page(`document.querySelector('[data-node="' + CSS.escape(${JSON.stringify(lantern.id)}) + '"]').textContent`)
  check('the project\'s node says it, in plain ink', !/4 merged, not released/.test(words) && words)
  check('and nothing of it is amber', await page(`[...document.querySelectorAll('[data-node] .fr-words > *')].filter((e) => /not released/.test(e.textContent) && (e.querySelector('.diamond') || /you|bad|pend/.test(e.className))).length`))
  const spot = await boxOf(lantern.id)
  await click(spot.x, spot.y)
  const key = `[...document.querySelectorAll('.fr-panel button.fr-sub')].find((b) => /since v2\\.3\\.0/.test(b.textContent))`
  const closed = await page(`${key}?.getAttribute('aria-expanded') ?? 'missing'`)
  await page(`${key}.scrollIntoView({ block: 'center' })`)
  const where = await page(`(() => { const r = ${key}.getBoundingClientRect(); return { x: r.left + 20, y: r.top + r.height / 2 } })()`)
  await click(where.x, where.y)
  const rows = await page(`[...document.querySelectorAll('[aria-label="Not released, lantern-site"] .fr-row-title')].map((e) => e.textContent)`)
  const line = await page(`${key}.parentElement.textContent.match(/v2\\.3\\.0 was released [^.]+\\./)?.[0] ?? null`)
  check('"lantern-site · since v2.3.0" opens with a real press to four rows, newest first, and says when', !(closed === 'false' && rows.length === 4 && rows[0] === 'Fonts load before the text shows' && line === 'v2.3.0 was released 4 days ago.') && [closed, ...rows, line])
  await press('Escape')
  await wait(300)

  }

  console.log('\nNotices, and the tab')
  const waiting = await page(`document.querySelector('[data-needs]').textContent.replace(/\\D/g, '')`)
  const title = await page('document.title')
  check(`the tab says how many: ${title}`, title !== `(${waiting}) Fremen` && `"Needs you" says ${waiting}`)
  check('the browser was not asked when the page opened', await page('window.asked'))
  await page(`document.querySelector('[aria-label="Notices"]').closest('details').open = true`)
  const at = await page(`(() => { const r = [...document.querySelectorAll('[aria-label="Notices"] button')].at(-1).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`)
  await click(at.x, at.y)
  const notices = () => page(`document.querySelector('[aria-label="Notices"]').textContent + ', ' + document.querySelector('[aria-label="Notices"] [aria-pressed="true"]').textContent + ', asked ' + window.asked`)
  const unanswered = await notices()
  check('a press on "On" asks once, and no answer is said', unanswered !== 'NoticesOffOnThe browser has given no answer. "On" asks it., Off, asked 1' && unanswered)
  await click(at.x, at.y)
  const denied = await notices()
  check('a second press asks again, and a refusal is said', denied !== "NoticesOffOnYour browser doesn't let this page show notices. Its settings for this page change that., Off, asked 2" && denied)
  await option('Reset view')
  const still = await notices()
  check('"Reset view" leaves them', still !== denied && still)
  await page(`document.querySelector('[aria-label="Notices"] button').click()`)
  await wait(300)
  const off = await notices()
  check('"Off" takes the sentence away', off !== 'NoticesOffOn, Off, asked 2' && off)
  await page(`document.querySelector('[aria-label="Notices"]').closest('details').open = false`)

  console.log('\n"Reduce motion" set')
  await size(1400)
  const running = `document.getAnimations().filter((a) => a.playState === 'running').map((a) => (a.animationName ?? a.transitionProperty) + ' on ' + (a.effect.target.className?.baseVal ?? a.effect.target.className))`
  const usual = await page(running)
  check('without it, something moves, so that this looks at the right thing', usual.length === 0)
  for (const light of ['dark', 'light']) {
    await media(light, 'reduce')
    await wait(300)
    const states = [await page(running)]
    await focusNode(all[0].id)
    await press('Enter')
    await wait(300)
    states.push(await page(running))
    await press('Escape')
    for (const name of ['Right', 'Compact', 'Reset view']) {
      await option(name)
      states.push(await page(running))
    }
    check(`${light}: nothing moves, with the panel open and in each position of the view`, states.flat())
  }

  console.log('\nThe clock moved on 72 minutes, so that times pass an hour')
  await media('dark')
  await option('Reset view')
  const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    const realNow = Date.now, later = 72 * 60_000
    Date.now = () => realNow() + later
    const RealDate = Date
    globalThis.Date = class extends RealDate { constructor(...a) { a.length ? super(...a) : super(realNow() + later) } static now() { return realNow() + later } }
  ` })
  await send('Page.reload')
  for (let i = 0; i < 60 && !(await page(`document.querySelectorAll('[data-node]').length > 5`)); i++) await wait(250)
  await wait(1200)
  await fit()
  const nodeWords = await page(`[...document.querySelectorAll('[data-node]')].map((n) => n.textContent)`)
  check('the page\'s clock is past an hour, so that this looks at the right thing', !nodeWords.some((w) => / · 1 h\b/.test(w)) && nodeWords)
  check('no node says hours and minutes together', nodeWords.filter((w) => /\d+ h \d+ min/.test(w)))
  // A tool's name is the one part a node may cut.
  const cutWords = `[...document.querySelectorAll('[data-node] *')].filter((e) => !e.matches('.tool') && e.children.length === 0 && e.scrollWidth > e.clientWidth + 1).map((e) => e.closest('[data-node]').dataset.node + ': ' + e.textContent)`
  check('no node cuts its words, but for a tool\'s name', await page(cutWords))
  await option('Compact')
  await fit()
  check('nor in a compact node', await page(cutWords))
  await option('Reset view')
  await fit()
  const heads = []
  for (const n of all.filter((n) => n.id.startsWith('agent:'))) {
    await focusNode(n.id)
    await press('Enter')
    await wait(400)
    heads.push(await page(`[document.querySelector('.fr-panel .who'), ...[...document.querySelectorAll('.fr-panel section')].filter((s) => s.querySelector('h3')?.textContent.startsWith('Now'))].filter(Boolean).map((e) => e.textContent).join(' ')`))
    await press('Escape')
    await wait(200)
  }
  check('each agent\'s panel has a head, so that this looks at the right thing', heads.filter((w) => !/ · /.test(w)))
  check('no panel\'s head or "Now" says hours and minutes together', heads.filter((w) => /\d+ h \d+ min/.test(w)))
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier })

  check('the page threw nothing', errors)
  check('the content policy refused nothing', refused)

  console.log('\nSigned out')
  await page(`localStorage.setItem('fremen.token', 'forgotten-or-never-given')`)
  await send('Page.reload')
  for (let i = 0; i < 40 && !(await page(`!!document.querySelector('.fr-signed-out')`)); i++) await wait(250)
  check('a token the hub does not take shows only how to open it', await page(`(() => {
    const words = document.body.innerText
    if (!document.querySelector('.fr-signed-out')) return 'the page did not say it'
    return /Tomas|Odile|Ines|Orchard|\\$\\d/.test(words) && words
  })()`))
  check('the token is gone from the browser', await page(`localStorage.getItem('fremen.token')`))
  for (const width of [1280, 390, 360, 320]) {
    await size(width, 700)
    await wait(200)
    check(`at ${width} wide, a space under the wordmark, room at the sides, and the command on one line`, await page(`(() => {
      const wrong = []
      const mark = document.querySelector('.fr-signed-out .fr-wordmark').getBoundingClientRect()
      const lines = [...document.querySelectorAll('.fr-signed-out p')].map((p) => p.getBoundingClientRect())
      if (lines[0].top - mark.bottom < 16) wrong.push('wordmark ' + mark.bottom + ', sentence ' + lines[0].top)
      for (const r of lines) {
        if (r.left < 16 || r.right > innerWidth - 16) wrong.push('a sentence from ' + r.left + ' to ' + r.right)
        if (r.width > 361) wrong.push('a sentence ' + r.width + ' wide')
      }
      const command = document.querySelector('.fr-signed-out code')
      if (command.getClientRects().length !== 1) wrong.push('the command breaks')
      if (getComputedStyle(command).color !== getComputedStyle(command.parentElement).color) wrong.push('the command has its own ink')
      return wrong
    })()`))
  }
  /** The words of each line of the page's two paragraphs, as the browser broke them. */
  const LINES = `[...document.querySelectorAll('.fr-signed-out p')].map((p) => {
    const lines = []
    const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT)
    while (walk.nextNode()) {
      for (const { 0: word, index } of walk.currentNode.data.matchAll(/\\S+/g)) {
        const range = document.createRange()
        range.setStart(walk.currentNode, index)
        range.setEnd(walk.currentNode, index + word.length)
        const r = range.getBoundingClientRect()
        const middle = (r.top + r.bottom) / 2
        const line = lines.at(-1)
        // The command's face sits a little higher or lower than the words beside it.
        if (line && Math.abs(line.middle - middle) < r.height / 2) line.words.push(word)
        else lines.push({ middle, words: [word] })
      }
    }
    return lines.map((l) => l.words.join(' '))
  })`
  // With no light chosen, this page takes the computer's as it loads.
  const signedOutIn = async (light) => {
    await media(light)
    await send('Page.reload')
    await wait(300)
    for (let i = 0; i < 40 && !(await page(`!!document.querySelector('.fr-signed-out')`)); i++) await wait(100)
    await page(`document.fonts.ready.then(() => true)`)
  }
  const QUIET = ['It opens this page signed in.', 'That opening works once, within a minute.']
  for (const [light, theme] of [['dark', 'night'], ['light', 'day']]) {
    await signedOutIn(light)
    check(`${light}: the page is in that light, so that this looks at the right thing`, (await page(`document.documentElement.dataset.theme`)) !== theme)
    for (const width of [1280, 390, 360, 320]) {
      await size(width, 700)
      await wait(200)
      const [first, quiet] = await page(LINES)
      console.log(`       ${light}, ${width}: ${[...first, ...quiet].join(' / ')}`)
      check(`${light}, ${width} wide: no line holds one word alone`, [...first, ...quiet].filter((l) => !l.includes(' ')))
      if (width >= 360) check(`${light}, ${width} wide: the quieter line is two, a sentence each`, quiet.join('|') !== QUIET.join('|') && quiet)
    }
  }
  await page(`document.querySelectorAll('.fr-signed-out, .fr-signed-out *').forEach((e) => (e.dataset.size = parseFloat(getComputedStyle(e).fontSize)));
    document.querySelectorAll('[data-size]').forEach((e) => { e.style.fontSize = 2 * e.dataset.size + 'px'; e.style.lineHeight = 1.4 })`)
  for (const width of [1280, 390, 360, 320]) {
    await size(width, 700)
    await wait(200)
    check(`${width} wide, the text at 200%: nothing is cut, and nothing scrolls sideways`, await page(`(() => {
      const wrong = []
      if (document.documentElement.scrollWidth > innerWidth) wrong.push('the page is ' + document.documentElement.scrollWidth + ' wide')
      for (const e of document.querySelectorAll('.fr-signed-out, .fr-signed-out *')) {
        const r = e.getBoundingClientRect()
        if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) wrong.push(e.tagName + ' ' + [r.left, r.right, r.top, r.bottom].map(Math.round))
        if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') wrong.push(e.tagName + ' cuts ' + e.scrollWidth + ' in ' + e.clientWidth)
      }
      return wrong
    })()`))
  }
} finally {
  await Promise.race([send('Browser.close'), wait(2000)])
  browser.kill()
  await wait(500)
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
}
console.log(`\n${looked} looked at, ${failed} wrong`)
process.exit(failed > 0 ? 1 : 0)

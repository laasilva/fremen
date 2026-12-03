import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { HubState, MergedPull, Need, Spent, TreeNode } from '../../server/events.ts'
import { useDetail } from './AgentDetail.tsx'
import { ago, roughlyAgo } from './ago.ts'
import { useBarLists } from './bar.ts'
import { Canvas } from './Canvas.tsx'
import { ForYou, NeedsKey } from './ForYou.tsx'
import { agentsLeft, allNodes, holderOf, itemOf, itemsOf } from './holding.ts'
import { pendingOn } from './kinds.ts'
import { Lamp } from './State.tsx'
import { Mark, Out } from './Mark.tsx'
import { useNotices } from './notices.ts'
import { useOptions } from './options.ts'
import { Panel } from './Panel.tsx'
import { SinceLine } from './Since.tsx'
import { everyone, figure } from './Spending.tsx'
import { shortName } from './standing.ts'
import { CANVAS, gone, useSteps } from './steps.ts'
import { useHub, useNow } from './useHub.ts'
import { ViewKey } from './ViewKey.tsx'
import { keepVisit, openPulls, readVisit, since } from './visit.ts'

export function App() {
  const { hub, tree, merged, needs: sent, pending, activity, spending, connected } = useHub()
  const needs = sent ?? []
  const now = useNow()
  const [options, choose] = useOptions()
  /** Never kept: a page that opens with agents hidden is how one in trouble goes unseen. */
  const [only, setOnly] = useState(false)
  const [view, steps] = useSteps()
  const [notices, askBrowser] = useNotices(options.notices, sent, hub?.sources ?? [], () =>
    steps.go({ ...CANVAS, forYou: true }),
  )
  useBarLists()
  useFocusBack(view.forYou ? KEY : view.node && `[data-node="${CSS.escape(view.node)}"]`)
  const [moveTo, setMoveTo] = useState<{ node: string } | null>(null)
  /** The thing whose facts are open in "For you". The canvas rings what holds it, and has it in view. */
  const item = view.forYou && view.inside?.what === 'facts' ? view.inside.id : null
  const selected = item === null ? view.node : ((tree && holderOf(tree, item)?.id) ?? null)
  const open = (id: string) => {
    const holder = tree && holderOf(tree, id)
    if (holder && holder.id !== selected) setMoveTo({ node: holder.id })
    steps.go({ ...CANVAS, forYou: true, inside: { what: 'facts', id } })
  }
  const node = (tree && allNodes(tree).find((n) => n.id === view.node)) ?? null
  const agent = node?.type === 'agent' ? node : null
  const detail = useDetail(agent?.name ?? null, agent?.status ?? null, agent ? activity[agent.name] : undefined, now)
  const held = tree && node && pending && pendingOn(node, tree, pending, merged)
  // Its facts have nothing to show then, so the panel is one step out, where "Close" closes it.
  const there = view.forYou
    ? tree && new Set([...needs.map((n) => n.item), ...allNodes(tree).flatMap(itemsOf)])
    : held && new Set([...held.pulls.map((p) => itemOf('pull', p)), ...held.issues.map((i) => i.id)])
  const stale = gone(view, there, hub?.sources ?? [])
  useEffect(() => {
    if (stale) steps.back()
  }, [stale, steps])
  const listed = view.forYou && view.inside === null
  return (
    <main className="fr" data-texture={options.lines}>
      {hub?.demo && <DemoStrip />}
      <div className="fr-screen">
        <TopBar
          hub={hub}
          merged={merged}
          connected={connected}
          now={now}
          spent={spending && everyone(spending)}
          view={
            <ViewKey
              options={options}
              notices={notices}
              choose={(change) => {
                choose(change)
                if (change.notices === 'on') askBrowser()
              }}
            />
          }
        >
          <NeedsKey
            count={needs.length}
            open={listed}
            press={() => (listed ? steps.back() : steps.go({ ...CANVAS, forYou: true }))}
          />
          <OnlyKey only={only} set={setOnly} />
        </TopBar>
        <div className="under">
          <div className={`fr-canvas${node || view.forYou ? '' : ' fr-wide'}`}>
            {tree && (
              <Canvas
                tree={tree}
                options={options}
                only={only}
                needs={needs}
                activity={activity}
                spending={spending}
                selected={selected}
                moveTo={moveTo}
                select={(id) => steps.go({ ...CANVAS, node: id })}
              />
            )}
            <div className="notes">
              {tree && only && <Left tree={tree} needs={needs} />}
              <Problems hub={hub} now={now} />
              <LastVisit hub={hub} tree={tree} merged={merged} now={now} />
            </div>
          </div>
          {tree && node && pending && held && (
            <Panel
              node={node}
              project={projectOf(tree, node)}
              held={held}
              roster={rosterOf(tree)}
              issuesReadAt={olderIssues(hub)}
              needs={needs}
              activity={node.type === 'agent' ? activity[node.name] : undefined}
              detail={detail}
              issues={pending.issues}
              spending={spending}
              inside={view.inside}
              now={now}
              open={(inside) => steps.go({ ...view, inside })}
              back={steps.back}
            />
          )}
          {tree && view.forYou && (
            <ForYou
              needs={needs}
              tree={tree}
              issues={pending?.issues ?? []}
              readAt={hub?.sources.find((s) => s.id === 'github')?.lastReadAt ?? null}
              now={now}
              item={item}
              open={open}
              back={steps.back}
            />
          )}
        </div>
      </div>
    </main>
  )
}

const KEY = '[data-needs]'

/** A panel that closes gives the keyboard back to what opened it, its node or the key, or it would be nowhere. */
function useFocusBack(opener: string | null): void {
  const before = useRef(opener)
  useEffect(() => {
    const closed = opener === null && before.current
    before.current = opener
    if (closed && document.activeElement === document.body)
      document.querySelector<HTMLElement>(closed)?.focus({ preventScroll: true })
  }, [opener])
}

/** The project an agent is drawn under, or null for one across all of them. */
export const projectOf = (tree: TreeNode, node: TreeNode): string | null =>
  allNodes(tree).find((n) => n.type === 'project' && n.children.some((c) => c.id === node.id))?.name ?? null

const rosterOf = (tree: TreeNode) =>
  new Set(allNodes(tree).flatMap((n) => (n.type === 'agent' ? n.name : [])))

/** The issues are read less often. Their age is said when it is more than the pull requests' beside them. */
export function olderIssues(hub: HubState | null): string | null {
  const at = (id: string) => hub?.sources.find((s) => s.id === id)?.lastReadAt ?? null
  const [issues, pulls] = [at('issues'), at('github')]
  return issues && pulls && Date.parse(pulls) - Date.parse(issues) > 60_000 ? issues : null
}

/** Compares with what this browser saw before this page opened, once GitHub has been read whole. */
function LastVisit({ hub, tree, merged, now }: Omit<Props, 'connected'> & { tree: TreeNode | null }) {
  const [last] = useState(() => readVisit(localStorage))
  const github = hub?.sources.find((s) => s.id === 'github')
  const whole = tree !== null && github?.lastReadAt != null && github.problem === null
  const open = useMemo(() => (tree ? openPulls(tree) : []), [tree])
  useEffect(() => {
    if (whole) keepVisit(localStorage, open, new Date().toISOString())
  }, [whole, open])
  return whole && last ? <SinceLine since={since(last, open, merged)} now={now} /> : null
}

/** It hides agents, so it says whether it is pressed, and `Left` says what it left out. */
export const OnlyKey = ({ only, set }: { only: boolean; set: (only: boolean) => void }) => (
  <button type="button" className="fr-key" aria-pressed={only} onClick={() => set(!only)}>
    Only what needs you
  </button>
)

export function Left({ tree, needs }: { tree: TreeNode; needs: Need[] }) {
  const [left, all] = agentsLeft(tree, needs)
  return (
    <p className="quiet">
      Showing {left} of {all} {all === 1 ? 'agent' : 'agents'}.
    </p>
  )
}

/** Always there in a demo, above everything, so a picture of it can't be taken for real work. */
export const DemoStrip = () => (
  <p className="demo" role="note">
    Invented data. Every agent, pull request, message and figure on this page is made up.
  </p>
)

type Props = { hub: HubState | null; merged: MergedPull[]; connected: boolean; now: number }

const reading = (s: HubState['sources'][number], now: number) =>
  `${s.name}, ${s.covers}: ${s.lastReadAt ? `read ${ago(s.lastReadAt, now)}` : 'not read yet'}`

/** What went wrong stands over the canvas, where it can't be folded away. */
const Problems = ({ hub, now }: Pick<Props, 'hub' | 'now'>) =>
  hub?.sources
    .filter((s) => s.problem)
    .map((s) => (
      <p key={s.id} className="fr-w-bad">
        <Mark of="trouble" /> {reading(s, now)} <strong>{s.problem}</strong>
      </p>
    ))

type BarProps = Props & { children?: ReactNode; spent?: Spent | null; view?: ReactNode }

/** The hub's name, what waits for the owner, today's figures, and how fresh each source is. */
export function TopBar({ hub, merged, connected, now, children, spent, view }: BarProps) {
  const live = connected ? 'Connected to the hub.' : 'Not connected. Is the hub running?'
  return (
    <header className="fr-bar">
      <div className="keys">
        <h1 className="fr-wordmark">Fremen</h1>
        {children}
        <details className="drop" name="bar">
          <summary className="fr-key">Merged today: {merged.length}</summary>
          <ul className="dropped fr-rows" aria-label="Merged today">
            {merged.map((p) => (
              <li key={p.url} className="fr-row">
                <div>
                  <span className="fr-row-title">{p.title}</span>
                  <span className="fr-row-facts">
                    {shortName(p)} · {p.agent ?? 'no agent named'} · {roughlyAgo(p.mergedAt, now)}
                  </span>
                </div>
                <Out url={p.url} title={p.title} />
              </li>
            ))}
          </ul>
        </details>
        {view}
      </div>
      <div className="state">
        <div className="fr-readout">
          {spent && (
            <span>
              Today, everyone: <b>{figure(spent)}</b>
            </span>
          )}
        </div>
        <details className="drop end" name="bar">
          {/* A name of its own: the part that is announced as it changes isn't counted in it. */}
          <summary
            className="fresh"
            aria-label={[live, hub && `Last update ${ago(hub.sentAt, now)}`].filter(Boolean).join(' ')}
          >
            {connected && <Lamp of="live" />}
            <span role="status" className={connected ? undefined : 'fr-w-bad'}>
              {live}
            </span>{' '}
            {hub && <span className="fr-mono">Last update {ago(hub.sentAt, now)}</span>}
          </summary>
          <ul className="dropped" aria-label="What the hub reads">
            {hub?.sources.map((s) => (
              <li key={s.id}>
                {reading(s, now)}
                {s.problem && <strong className="fr-w-bad"> {s.problem}</strong>}
              </li>
            ))}
          </ul>
        </details>
      </div>
    </header>
  )
}

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { HubState, MergedPull, TreeNode } from '../../server/events.ts'
import { ago } from './ago.ts'
import { Canvas } from './Canvas.tsx'
import { allNodes, holderOf } from './holding.ts'
import { NeedsList, SinceLine } from './Needs.tsx'
import { Panel } from './Panel.tsx'
import { everyone, figure } from './Spending.tsx'
import { shortName } from './standing.ts'
import { gone, useSteps } from './steps.ts'
import { useHub, useNow } from './useHub.ts'
import { keepVisit, openPulls, readVisit, since } from './visit.ts'

export function App() {
  const { hub, tree, merged, needs, activity, spending, connected } = useHub()
  const now = useNow()
  const [view, steps] = useSteps()
  const [moveTo, setMoveTo] = useState<{ node: string } | null>(null)
  const open = (item: string) => {
    const holder = tree && holderOf(tree, item)
    if (!holder) return
    steps.go({ node: holder.id, item, inside: null })
    setMoveTo({ node: holder.id })
  }
  const node = (tree && allNodes(tree).find((n) => n.id === view.node)) ?? null
  // Its facts have nothing to show then, so the panel is one step out, where "Close" closes it.
  const stale = gone(view, node)
  useEffect(() => {
    if (stale) steps.back()
  }, [stale, steps])
  const place = needs.findIndex((n) => n.item === view.item)
  const following = place >= 0 ? needs[place + 1] : undefined
  return (
    <main>
      {hub?.demo && <DemoStrip />}
      <TopBar hub={hub} merged={merged} connected={connected} now={now}>
        {spending && <p>Today, everyone: {figure(everyone(spending))}</p>}
        <NeedsList needs={needs} now={now} open={open} />
        <LastVisit hub={hub} tree={tree} merged={merged} now={now} />
      </TopBar>
      <div className="below">
        <div className="canvas">
          {tree && (
            <Canvas
              tree={tree}
              needs={needs}
              activity={activity}
              spending={spending}
              selected={view.node}
              moveTo={moveTo}
              select={(id) => steps.go({ node: id, item: null, inside: null })}
            />
          )}
        </div>
        {node && (
          <Panel
            node={node}
            needs={needs}
            activity={node.type === 'agent' ? activity[node.name] : undefined}
            spending={spending}
            item={view.item}
            inside={view.inside}
            now={now}
            open={(inside) => steps.go({ ...view, inside })}
            back={steps.back}
            next={following ? () => open(following.item) : null}
          />
        )}
      </div>
    </main>
  )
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

/** Always there in a demo, above everything, so a picture of it can't be taken for real work. */
export const DemoStrip = () => (
  <p className="demo" role="note">
    Invented data. Every agent, pull request, message and figure on this page is made up.
  </p>
)

type Props = { hub: HubState | null; merged: MergedPull[]; connected: boolean; now: number }

/** The hub's own state: whether it answers, and how fresh each source is. */
export function TopBar({ hub, merged, connected, now, children }: Props & { children?: ReactNode }) {
  return (
    <header>
      <h1>Fremen</h1>
      <p role="status">
        {connected ? 'Connected to the hub.' : 'Not connected. Is the hub running?'}
      </p>
      {hub && (
        <ul>
          <li>Last update {ago(hub.sentAt, now)}</li>
          {hub.sources.map((s) => (
            <li key={s.id}>
              {s.name}, {s.covers}: {s.lastReadAt ? `read ${ago(s.lastReadAt, now)}` : 'not read yet'}
              {s.problem && <strong> {s.problem}</strong>}
            </li>
          ))}
        </ul>
      )}
      {children}
      <details>
        <summary>Merged today: {merged.length}</summary>
        <ul>
          {merged.map((p) => (
            <li key={p.url}>
              <a href={p.url} target="_blank" rel="noreferrer">
                {shortName(p)} {p.title}
              </a>{' '}
              · {p.agent ?? 'no agent named'} · {ago(p.mergedAt, now)}
            </li>
          ))}
        </ul>
      </details>
    </header>
  )
}

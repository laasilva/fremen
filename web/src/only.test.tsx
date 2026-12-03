import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Need, OpenPull, OwnerIssue, Summary, TreeNode } from '../../server/events.ts'
import { Left, OnlyKey } from './App.tsx'
import { agentsLeft, holderOf } from './holding.ts'
import { layout } from './layout.ts'

const none = { sessions: [], pulls: [], merged: [], issues: [] }
const node = (id: string, change: Partial<TreeNode> = {}): TreeNode => ({
  id, type: 'agent', name: id, role: null, status: 'idle', since: null, summary: null, holds: none, children: [], ...change,
})
const with1 = (number: number) => ({ ...none, pulls: [{ repository: 'example-org/example-app', number } as OpenPull] })
const need = (number: number) => ({ item: `pull:example-org/example-app#${number}` }) as Need

/** Grace has something for the owner, Alan is in trouble with nothing for them, and a session isn't in the roster. */
const tree = node('Ada', {
  children: [
    node('Example', { type: 'project', children: [node('Grace', { holds: with1(1) }), node('Alan', { holds: with1(2), summary: { state: 'trouble', open: 1, trouble: 1, merged: 0 } satisfies Summary })] }),
    node('Other', { type: 'project', holds: with1(3), children: [node('Edsger')] }),
    node('Not in the roster', { type: 'group', children: [node('x', { type: 'session' })] }),
  ],
})

describe('"Only what needs you"', () => {
  it.each(['down', 'right'] as const)('leaves the planner, the groups and the agents with something for the owner, reading %s', (direction) => {
    const ids = (needs: Need[], only: boolean) => layout(tree, needs, new Map(), direction, only).nodes.map((n) => n.id).toSorted()
    expect(ids([need(1)], true)).toEqual(['Ada', 'Example', 'Grace', 'Not in the roster', 'Other'])
    // What a group holds itself is on its own node, and brings no agent back.
    expect(ids([need(3)], true)).toEqual(['Ada', 'Example', 'Not in the roster', 'Other'])
    expect(ids([need(1)], false)).toHaveLength(8)
    const { nodes, edges } = layout(tree, [need(1)], new Map(), direction, true)
    const there = new Set(nodes.map((n) => n.id))
    expect(edges.every((e) => there.has(e.source) && there.has(e.target))).toBe(true)
    // The group's words still count all of its agents.
    expect(nodes.find((n) => n.id === 'Example')!.data.node.children).toHaveLength(2)
  })

  it('keeps an agent whose one thing for the owner is an issue, and opens it there', () => {
    const asks = { repository: 'example-org/example-app', number: 4, agent: 'Edsger' } as OwnerIssue
    const other = node('Ada', { children: [node('Other', { type: 'project', children: [node('Edsger', { holds: { ...none, issues: [asks] } })] })] })
    const needs = [{ item: 'issue:example-org/example-app#4' } as Need]
    expect(layout(other, needs, new Map(), 'down', true).nodes.map((n) => [n.id, n.data.needs])).toEqual([['Ada', 0], ['Other', 0], ['Edsger', 1]])
    expect(holderOf(other, needs[0]!.item)!.id).toBe('Edsger')
  })

  it('says how many agents are shown of how many, the planner among them', () => {
    expect(agentsLeft(tree, [need(1)])).toEqual([2, 4])
    const text = (needs: Need[]) => renderToStaticMarkup(<Left tree={tree} needs={needs} />)
    expect(text([need(1), need(2)])).toBe('<p class="quiet">Showing 3 of 4 agents.</p>')
    expect(text([])).toContain('Showing 1 of 4 agents.')
  })

  it('is a key that says whether it is pressed', () => {
    const key = (only: boolean) => renderToStaticMarkup(<OnlyKey only={only} set={() => {}} />)
    expect(key(false)).toContain('aria-pressed="false"')
    expect(key(true)).toContain('aria-pressed="true"')
  })
})

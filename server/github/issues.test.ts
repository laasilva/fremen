import { describe, expect, it } from 'vitest'
import { claimOf, parseIssues } from './issues.ts'

// Every issue, comment and repository here is invented.
const APP = 'example-org/example-app'
const day = (n: number) => `2030-01-0${n}T10:00:00Z`
const says = (n: number, body: string) => ({ body, createdAt: day(n) })
const raw = (change: object = {}) => ({
  number: 7,
  title: 'Scale a recipe',
  url: `https://github.com/${APP}/issues/7`,
  createdAt: day(1),
  body: 'SECRET words',
  milestone: null,
  labels: { nodes: [] },
  assignees: { nodes: [] },
  blockedBy: { nodes: [] },
  comments: { nodes: [] },
  ...change,
})
const answer = (nodes: object[], totalCount = nodes.length) =>
  JSON.stringify({ data: { r0: { nameWithOwner: APP, issues: { totalCount, nodes } } } })
const one = (change: object) => parseIssues(answer([raw(change)]), [APP]).issues[0]!

describe('who claimed an issue', () => {
  it.each([
    [[says(1, 'Agent: Ada\nClaimed.')], 'Ada'],
    [[says(1, 'Agent: Ada\r\n\r\nI take this.\r\nClaimed.\r\nMore.')], 'Ada'],
    [[says(1, 'Agent: Ada\nClaimed.'), says(2, 'Agent: Ada\nReleased.'), says(3, 'Agent: Grace\nClaimed.')], 'Grace'],
    [[says(1, 'Agent: Ada\nClaimed.'), says(2, 'Agent: Ada\nReleased.')], null],
    // Only who has it can give it back.
    [[says(1, 'Agent: Ada\nClaimed.'), says(2, 'Agent: Grace\nReleased.')], 'Ada'],
    [[says(1, 'Agent: Ada\nClaimed.'), says(2, 'Agent: Grace\nClaimed.'), says(3, 'Agent: Ada\nReleased.')], 'Grace'],
    [[says(1, 'Agent: Ada\nClaimed.'), says(2, 'Agent: Grace\nClaimed.'), says(3, 'Agent: Grace\nReleased.')], null],
    // GitHub's order is not relied on.
    [[says(3, 'Agent: Grace\nClaimed.'), says(1, 'Agent: Ada\nClaimed.')], 'Grace'],
    [[says(1, 'Agent: Ada\nClaimed.'), says(2, 'Agent: Grace\nWhen is this done?')], 'Ada'],
    [[says(1, "Agent: Ada\nI've started this.")], null],
    [[says(1, 'Claimed.')], null],
    [[says(1, 'Agent: Ada\nIt is Claimed. I think.')], null],
    [[says(1, 'Agent: Ada\n> Claimed.')], null],
    [[], null],
  ])('%j: %s', (comments, agent) => expect(claimOf(comments)?.agent ?? null).toBe(agent))
})

describe('an open issue', () => {
  it('has what GitHub lists of it, and no text of a comment or of its own', () => {
    const issue = one({
      body: 'SECRET\n\n## Decide first\n\nRecommendation: 30 days.',
      milestone: { title: 'First', number: 2, dueOn: null },
      labels: { nodes: [{ name: 'needs: owner' }, { name: 'bug' }] },
      assignees: { nodes: [{ login: 'someone' }] },
      blockedBy: {
        nodes: [
          { number: 3, title: 'Before', state: 'OPEN', repository: { nameWithOwner: APP } },
          { number: 4, title: 'Done', state: 'CLOSED', repository: { nameWithOwner: APP } },
        ],
      },
      comments: { nodes: [says(1, 'Agent: Ada\nClaimed.\nSECRET words')] },
    })
    expect(issue).toEqual({
      repository: APP,
      number: 7,
      title: 'Scale a recipe',
      url: `https://github.com/${APP}/issues/7`,
      openedAt: day(1),
      labels: ['needs: owner', 'bug'],
      milestone: { title: 'First', number: 2, dueOn: null },
      assignees: ['someone'],
      forOwner: { decides: true, recommendations: ['Recommendation: 30 days.'] },
      blockedBy: [
        { name: `${APP}#3`, title: 'Before', open: true },
        { name: `${APP}#4`, title: 'Done', open: false },
      ],
      claim: { agent: 'Ada', claimedAt: day(1) },
    })
    expect(JSON.stringify(issue)).not.toContain('SECRET')
    expect(one({}).forOwner).toBeNull()
  })

  it('is not lost without a word when GitHub shows only some, or not the repository', () => {
    expect(parseIssues(answer([raw()], 130), [APP]).problem).toContain(`Only the oldest 1 open issues show for ${APP}`)
    expect(parseIssues(answer([raw()]), [APP]).problem).toBeNull()
    const none = parseIssues(JSON.stringify({ data: { r0: null } }), [APP])
    expect([none.issues, none.problem]).toEqual([[], `GitHub didn't show the issues of ${APP}.`])
    expect(() => parseIssues('<html>', [APP])).toThrow("wasn't the expected list of issues")
  })
})

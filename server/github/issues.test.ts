import { describe, expect, it } from 'vitest'
import { issuesQuery, parseIssues } from './issues.ts'

// Every issue, comment and repository here is invented.
const APP = 'example-org/example-app'
const day = (n: number) => `2030-01-0${n}T10:00:00Z`
const raw = (change: object = {}) => ({
  number: 7,
  title: 'Scale a recipe',
  url: `https://github.com/${APP}/issues/7`,
  createdAt: day(1),
  body: 'SECRET words',
  authorAssociation: 'OWNER',
  milestone: null,
  labels: { nodes: [] },
  assignees: { nodes: [] },
  blockedBy: { nodes: [] },
  ...change,
})
const answer = (nodes: object[], totalCount = nodes.length) =>
  JSON.stringify({ data: { r0: { nameWithOwner: APP, issues: { totalCount, nodes } } } })
const one = (change: object) => parseIssues(answer([raw(change)]), [APP]).issues[0]!

describe('an open issue', () => {
  it('has what GitHub lists of it, and no text of a comment or of its own', () => {
    const issue = one({
      body: 'Agent: Ada\n\nSECRET\n\n## Decide first\n\nRecommendation: 30 days.',
      milestone: { title: 'First', number: 2, dueOn: null },
      labels: { nodes: [{ name: 'needs: owner' }, { name: 'bug' }] },
      assignees: { nodes: [{ login: 'someone' }] },
      blockedBy: {
        nodes: [
          { number: 3, title: 'Before', state: 'OPEN', repository: { nameWithOwner: APP } },
          { number: 4, title: 'Done', state: 'CLOSED', repository: { nameWithOwner: APP } },
        ],
      },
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
      agent: 'Ada',
    })
    expect(JSON.stringify(issue)).not.toContain('SECRET')
    expect(one({}).forOwner).toBeNull()
  })

  it.each([
    ['Agent: Ada\n\nScale a recipe.', 'Ada'],
    ['\r\nAgent: Ada Lovelace \r\nMore.', 'Ada Lovelace'],
    ['Scale a recipe.\nAgent: Ada', null],
    ['Filed by Ada.', null],
    ['', null],
  ])('is the agent\'s whose name its first line says, and nobody else\'s: %j', (body, agent) =>
    expect(one({ body, assignees: { nodes: [{ login: 'someone' }] } }).agent).toBe(agent))

  it.each(['CONTRIBUTOR', 'FIRST_TIMER', 'FIRST_TIME_CONTRIBUTOR', 'MANNEQUIN', 'NONE', undefined])(
    'by an account the repository has not let in (%s) is listed, names no agent and asks nothing',
    (authorAssociation) => {
      const body = 'Agent: Ada\n\n## Decide first\n\nRecommendation: 30 days.'
      const labels = { nodes: [{ name: 'needs: owner' }] }
      expect(one({ body, labels, authorAssociation })).toMatchObject({
        number: 7,
        agent: null,
        forOwner: { decides: false, recommendations: [] },
      })
      expect(one({ body, labels, authorAssociation: 'COLLABORATOR' })).toMatchObject({
        agent: 'Ada',
        forOwner: { decides: true, recommendations: ['Recommendation: 30 days.'] },
      })
    },
  )

  it('is asked for with what its account is to the repository', () =>
    expect(issuesQuery([APP])).toContain('body authorAssociation'))

  it('is asked for without its comments', () => expect(issuesQuery([APP])).not.toContain('comments'))

  it('is not lost without a word when GitHub shows only some, or not the repository', () => {
    expect(parseIssues(answer([raw()], 130), [APP]).problem).toContain(`Only the oldest 1 open issues show for ${APP}`)
    expect(parseIssues(answer([raw()]), [APP]).problem).toBeNull()
    const none = parseIssues(JSON.stringify({ data: { r0: null } }), [APP])
    expect([none.issues, none.problem]).toEqual([[], `GitHub didn't show the issues of ${APP}.`])
    expect(() => parseIssues('<html>', [APP])).toThrow("wasn't the expected list of issues")
  })
})

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { dashboardIssueGroup, isIssueSelection, issueCountQuestion, issueStage, playbookIssueStage } from '../lib/dashboardIssueStatus'

test('workspace issue counts do not require an issue selection', () => {
  assert.deepEqual(issueCountQuestion('How many issues are in progress?'), { group:'progress', allLocations:false })
  assert.deepEqual(issueCountQuestion('How many issue investigations are in progress?'), { group:'progress', allLocations:false })
  assert.deepEqual(issueCountQuestion('How many investigations are currently in progress across all locations?'), { group:'progress', allLocations:true })
  assert.deepEqual(issueCountQuestion('How many issues are currently in progress across all locations?'), { group:'progress', allLocations:true })
  assert.deepEqual(issueCountQuestion('How many open issues do we have?'), { group:'open', allLocations:false })
  assert.deepEqual(issueCountQuestion('What is the resolved issue count?'), { group:'resolved', allLocations:false })
  assert.deepEqual(issueCountQuestion('Which issues need my approval?'), { group:'approval', allLocations:false })
  assert.equal(issueCountQuestion('How many issues were resolved in October?'), null)
  assert.equal(issueCountQuestion('How many issues at our downtown location were in progress yesterday?'), null)
  assert.equal(isIssueSelection('How many issues are in progress?'), false)
  assert.equal(isIssueSelection('Open an issue'), true)
})

test('dashboard and server place current and legacy issues in the same inbox groups', () => {
  const dashboard = readFileSync('workspace-ui/data.js','utf8')
  const groupFunction = dashboard.slice(dashboard.indexOf('function stageGroup'),dashboard.indexOf('let db='))
  const stages = ['plan','discover','draft','quotes','failed','blocked','rejected','inspect','booking','sent','ack','monitor','improved','verified']
  const groups = runInNewContext(groupFunction+'\n'+JSON.stringify(stages)+'.map(stageGroup)')
  assert.deepEqual(Array.from(groups),stages.map(dashboardIssueGroup))
  assert.equal(dashboardIssueGroup(issueStage('inspect',[{ action:'reject' }])), 'attention')
  assert.equal(dashboardIssueGroup(playbookIssueStage(null,null,{ appointment:{ reference:'confirmed' } })), 'progress')
  assert.equal(dashboardIssueGroup(playbookIssueStage(null,null,{ resolved:true })), 'resolved')
  assert.equal(dashboardIssueGroup(playbookIssueStage('category',{ at:'today' },{})), 'resolved')
})

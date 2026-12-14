// Goals are dated: a change applies from today and past days keep their goals.
const test = require('node:test')
const assert = require('node:assert/strict')
const { diary } = require('./harness.cjs')

test('changing goals keeps past days as they were and updates today', t => {
  const { w, el, set, click, data } = diary(t, { initial: { saved: [], goal: 130, low: 10, high: 15, log: [] } })
  const yesterday = w.eval('date(-1)')
  w.eval(`S.log.push({n:'Past',c:1200,p:110,s:1,d:'${yesterday}',m:'Lunch'});save()`)
  click('nav [data-page="3"]')
  set('#goal', 180); set('#low', 12); set('#high', 16)
  click('.applyGoals')
  assert.equal(data().goal, 180, 'latest goal mirrors to S.goal for perks')
  assert.equal(data().goalLog.length, 2)
  assert.equal(data().goalLog[0].goal, 130)
  w.eval(`day='${yesterday}';go(0)`)
  assert.match(el('.dashboard').textContent, /110 \/ 130g/)
  w.eval('day=date();go(0)')
  assert.match(el('.dashboard').textContent, /0 \/ 180g/)
  // Yesterday's CTP 10.9 was yellow under 10/15 and stays yellow; under 12/16 it would be green.
  click('nav [data-page="2"]')
  const row = [...w.document.querySelectorAll('.dayRow')].find(r => /Yesterday/.test(r.textContent))
  assert.match(row.querySelector('span:last-child span').getAttribute('style'), /ffd275/)
})

test('a second change on the same day replaces that day\'s goals', t => {
  const { w, set, click, data } = diary(t)
  for (const g of [150, 160]) { click('nav [data-page="3"]'); set('#goal', g); click('.applyGoals'); w.eval('go(0)') }
  assert.deepEqual(data().goalLog.map(g => g.goal), [130, 160])
})

test('goals reject negative or zero cutoffs', t => {
  const { w, el, set, click, data } = diary(t)
  click('nav [data-page="3"]')
  set('#low', -5)
  click('.applyGoals')
  assert.match(el('#low').validationMessage, /at least 0/)
  assert.equal(w.localStorage.ratio, undefined)
  set('#low', 0); click('.applyGoals')
  assert.match(el('#warning').textContent, /above zero/)
  set('#low', '9,5'); click('.applyGoals')
  assert.equal(data().low, 9.5, 'a decimal comma is accepted')
  void data
})

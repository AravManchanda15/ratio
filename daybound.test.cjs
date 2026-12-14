// Default meal by time of day and the late-night day boundary.
const test = require('node:test')
const assert = require('node:assert/strict')
const { diary } = require('./harness.cjs')
const at = (h, m = 0) => new Date(2026, 11, 13, h, m).getTime()

for (const [h, m] of [[7, 'Breakfast'], [12, 'Lunch'], [18, 'Dinner'], [22, 'Dinner'], [23, 'Snacks'], [1, 'Snacks']]) {
  test(`default meal at ${h}:00 is ${m}`, t => {
    const { click, el } = diary(t, { now: at(h) })
    click('nav .fab'); click('[data-tab=quick]'); click('.action.manual')
    assert.equal(el('#m').value, m)
  })
}

test('food logged at 1:30 am goes to the previous day by default, shown on the chip', t => {
  const { w, click, el, set, submit, data } = diary(t, { now: at(1, 30) })
  click('nav .fab')
  assert.match(el('dialog').textContent, /Logging to Yesterday · late night/)
  click('[data-tab=quick]'); click('.action.manual')
  assert.equal(el('#d').value, '2026-12-12')
  assert.equal(el('.dateControl span').textContent, 'Yesterday')
  set('#n', 'Toast'); set('#c', 100); set('#p', 3); submit()
  assert.equal(data().log[0].d, '2026-12-12')
  assert.equal(w.eval('day'), '2026-12-12', 'the diary shows where the entry went')
})

test('late-night rule can be turned off', t => {
  const { w, click, el } = diary(t, { now: at(1, 30), initial: { log: [], saved: [], lateNight: false } })
  click('nav .fab'); click('[data-tab=quick]'); click('.action.manual')
  assert.equal(el('#d').value, w.eval('date()'))
})

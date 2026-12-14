// Sheet behaviour: focus returns, Back closes, undo lasts, search retry stops the old worker.
const test = require('node:test')
const assert = require('node:assert/strict')
const { diary, manual } = require('./harness.cjs')

test('focus returns to the opener after a sheet closes, even after a re-render', t => {
  const h = diary(t)
  const { w, el } = h
  el('[aria-label="Add to Lunch"]').focus(); el('[aria-label="Add to Lunch"]').click()
  w.eval('D.close()')
  assert.equal(w.document.activeElement.getAttribute('aria-label'), 'Add to Lunch')
  el('[aria-label="Add to Lunch"]').focus(); el('[aria-label="Add to Lunch"]').click()
  el('[data-tab=quick]').click(); el('.action.manual').click()
  h.set('#n', 'X'); h.set('#c', 1); h.set('#p', 1); h.submit()
  assert.equal(w.document.activeElement.getAttribute('aria-label'), 'Add to Lunch')
})

test('Back closes an open sheet', t => {
  const { w, click } = diary(t)
  click('nav .fab')
  assert.ok(w.history.state?.sheet)
  w.dispatchEvent(new w.PopStateEvent('popstate', { state: null }))
  assert.equal(w.document.querySelector('dialog').open, false)
})

test('undo stays available for at least 8 seconds', t => {
  const h = diary(t)
  const waits = []
  const orig = h.w.setTimeout
  h.w.setTimeout = (f, ms) => { waits.push(ms); return orig(f, ms) }
  manual(h, 'A', 1, 1)
  assert.ok(Math.max(...waits) >= 8000)
  assert.match(h.el('aside').textContent, /Undo/)
})

test('search Retry terminates the previous worker', t => {
  const made = []
  const { w } = diary(t, { beforeParse(w) {
    w.fetch = () => new Promise(() => {})
    w.Worker = class { constructor() { this.dead = false; made.push(this) } postMessage() {} terminate() { this.dead = true } }
  } })
  w.eval("query='rice';go(1,true)")
  return new Promise(ok => setTimeout(() => {
    w.eval('foodQuery=null;lookupFoods()')
    setTimeout(() => { assert.equal(made.length, 2); assert.ok(made[0].dead); ok() }, 200)
  }, 200))
})

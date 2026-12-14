// Sandboxed hosts (claude.ai artifacts) block form submission without allow-forms and
// block alert/confirm/prompt. Every action must work through click handlers.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { diary } = require('./harness.cjs')

test('no native dialogs anywhere in the app code', () => {
  for (const f of fs.readdirSync(__dirname + '/dist').filter(f => f.endsWith('.js') && f !== 'effects.js')) {
    assert.doesNotMatch(fs.readFileSync(__dirname + '/dist/' + f, 'utf8'), /(^|[^\w.])(alert|confirm|prompt)\(/, f)
  }
})

test('logging, goals and Cut never rely on native form submission', t => {
  const { w, el, all, click, set, data } = diary(t, {
    beforeParse(w) { w.HTMLFormElement.prototype.requestSubmit = () => { throw Error('native submit') } }
  })
  w.document.addEventListener('submit', () => { throw Error('native submit event') })
  click('nav .fab'); click('[data-tab=quick]'); click('.action.manual')
  assert.equal(all('dialog button[type=submit], dialog footer button:not([type=button])').length, 0)
  set('#n', 'Eggs'); set('#c', '155'); set('#p', '13')
  el('#p').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  assert.equal(data().log[0].n, 'Eggs')
  click('.dayChip'); click('[aria-pressed][onclick="selectMode(1)"]')
  set('#burn', 2400); set('#gap', 500); click('#applyPlan')
  assert.equal(data().plans[w.eval('day')].burn, 2400)
})

test('servings above 50 need a second tap; zero is rejected', t => {
  const { el, click, set, submit, data } = diary(t)
  click('nav .fab'); click('[data-tab=quick]'); click('.action.manual')
  set('#n', 'Soda'); set('#c', 140); set('#p', 0); set('#s', 0)
  submit()
  assert.match(el('#s').validationMessage, /greater than zero/)
  set('#s', 99); submit()
  assert.match(el('#preview').textContent, /Tap again/)
  assert.equal(data().log.length, 0)
  submit()
  assert.equal(data().log[0].s, 99)
})

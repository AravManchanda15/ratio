// Contract math: add-ons once per entry, unit changes keep the amount, rounding is display-only.
const test = require('node:test')
const assert = require('node:assert/strict')
const { diary, foodRow } = require('./harness.cjs')

const kcal = el => +el('#nutrients strong').dataset.v
const option = (el, label) => [...el('#measure').options].find(o => o.textContent.startsWith(label)).value

test('a double portion counts once for 100 g estimates, whatever the servings', t => {
  const { w, el, set } = diary(t)
  w.edit({ n:'Chicken breast cooked', c:165, p:31, h:0, f:3.6, s:1, u:'100 g · Estimate', src:'Estimate' }) // Chicken breast cooked, 100 g · Estimate
  set('#s', 1); w.toggleDouble()
  const one = kcal(el)
  set('#s', 2)
  assert.equal(+(kcal(el) - one).toFixed(2), 165, 'second 100 g adds only the base, not another extra')
  assert.match(el('#extraInfo').textContent, /total/)
})

test('a double portion counts once for USDA household measures and for grams', t => {
  const { w, el, set } = diary(t)
  w.eval("query='chicken breast'")
  w.edit(w.usdaFood(foodRow(2705956)))
  set('#extra', 'seasoned')
  const measures = [...el('#measure').options].map(o => o.textContent)
  const household = measures.find(m => !['100 g', 'Grams', 'Ounces'].includes(m))
  set('#measure', option(el, household)); set('#s', 2)
  const twoPieces = kcal(el)
  const grams = 2 * +household.match(/\(([\d.]+) g\)/)[1]
  set('#measure', option(el, 'Grams'))
  assert.equal(+el('#s').value, grams)
  assert.ok(Math.abs(kcal(el) - twoPieces) < 0.05, kcal(el) + ' vs ' + twoPieces)
})

test('restaurant double protein still scales per bowl', t => {
  const { w, el, set } = diary(t)
  w.eval("query='sweetgreen crispy rice bowl'"); w.go(1, true)
  w.document.querySelector('.menuRow').click()
  w.toggleDouble(); set('#s', 1.5)
  assert.equal(kcal(el), 1185)
})

test('switching unit converts the amount and keeps calories', t => {
  const { w, el, set } = diary(t)
  w.eval("query='200 g chicken breast'")
  w.edit(w.usdaFood(foodRow(2705956)))
  const before = kcal(el)
  set('#measure', option(el, 'Ounces'))
  assert.equal(el('#s').value, '7.05')
  set('#measure', option(el, '100 g'))
  assert.equal(el('#s').value, '2')
  assert.ok(Math.abs(kcal(el) - before) < 0.5)
})

test('display rounds to whole kcal and grams and CTP to one decimal; storage stays exact', t => {
  const d = new Date(), iso = new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  const { el, w } = diary(t, { initial: { saved: [], log: [{ n: 'Weighed', c: 1.6512, p: 0.3104, h: null, f: null, s: 150.5, u: 'Grams', d: iso, m: 'Lunch' }] } })
  const row = el('.groups .row').textContent
  assert.match(row, /249 kcal · 47g P · 150\.5 g/)
  assert.match(row, /5\.3/)
  assert.doesNotMatch(el('.dashboard').textContent, /\d\.\d\d/)
  assert.equal(w.eval('S.log[0].c'), 1.6512)
})

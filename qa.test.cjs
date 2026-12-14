// QA regression tests for bugs found in the overnight review. Each test failed on the
// pre-fix dist/ and passes now. Run from the repo root:
//   node --test qa.test.cjs
// Same harness style as diary.test.cjs (jsdom, inlined scripts, isolated storage).
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const REPO = process.env.RATIO_REPO || __dirname
const { JSDOM } = require(path.join(REPO, 'node_modules/jsdom'))

const read = file => fs.readFileSync(path.join(REPO, 'dist', file), 'utf8')
const html = read('index.html').replace(/<script src="([\w.-]+\.js)"><\/script>/g,
  (_, file) => '<script>' + read(file) + '</script>')

// opts.initial: object or raw string for localStorage.ratio
// opts.now: fixed epoch ms for a controllable clock (returns setNow)
// opts.beforeParse: extra hook
function diary(t, opts = {}) {
  const errors = []
  let blob
  let now = opts.now
  const { window: w } = new JSDOM(html, {
    url: 'https://diary.invalid', runScripts: 'dangerously',
    beforeParse(w) {
      w.scrollTo = () => {}
      w.addEventListener('error', e => errors.push(e.message))
      w.HTMLDialogElement.prototype.showModal = function () { this.open = true }
      w.HTMLDialogElement.prototype.close = function () {
        this.open = false
        this.dispatchEvent(new w.Event('close'))
      }
      w.URL.createObjectURL = b => { blob = b; w.__lastBlob = b; return 'blob:diary' }
      w.HTMLAnchorElement.prototype.click = function () {}
      if (now != null) {
        const Real = w.Date
        class FakeDate extends Real {
          constructor(...a) { a.length ? super(...a) : super(now) }
          static now() { return now }
        }
        w.Date = FakeDate
      }
      if (opts.initial !== undefined) w.localStorage.ratio = typeof opts.initial === 'string' ? opts.initial : JSON.stringify(opts.initial)
      opts.beforeParse?.(w)
    }
  })
  t.after(() => { w.close(); assert.deepEqual(errors, []) })
  const el = s => { const node = w.document.querySelector(s); assert.ok(node, s); return node }
  const click = s => el(s).click()
  const set = (s, value) => {
    const node = el(s)
    node.value = String(value)
    node.dispatchEvent(new w.Event('input', { bubbles: true }))
    node.dispatchEvent(new w.Event('change', { bubbles: true }))
  }
  const submit = () => click('dialog footer .primary')
  const data = () => JSON.parse(w.localStorage.ratio || '{"log":[],"saved":[]}')
  const csvText = () => { w.csv(); const r = new w.FileReader(); return new Promise((ok, no) => { r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsText(blob) }) }
  return { w, el, click, set, data, submit, csvText, setNow: v => { now = v } }
}
const today = w => w.eval('date()')
const manual = ({ click, set, submit }, n, c, p, s = 1) => {
  click('nav .fab'); click('[data-tab=quick]'); click('.action.manual')
  set('#n', n); set('#c', c); set('#p', p); set('#s', s)
  submit()
}

// ---------------------------------------------------------------- data loss
test('QA-1 old or partial diary shape (no saved array) still loads instead of hiding the whole diary', t => {
  const d = new Date(); const iso = new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  const { w, el } = diary(t, { initial: { log: [{ n: 'Eggs', c: 155, p: 13, h: 1, f: 11, s: 1, u: 'serving', d: iso, m: 'Breakfast' }] } })
  assert.equal(w.document.querySelector('#statusMsg').textContent, '', 'no "could not read" banner')
  assert.match(el('.groups').textContent, /Eggs/)
})

test('QA-2 a failed save does not leave a phantom entry that looks logged', t => {
  const { w, el, click, set, submit } = diary(t, {
    beforeParse(w) {
      const orig = w.Storage.prototype.setItem
      w.Storage.prototype.setItem = function (k, v) {
        if (k === 'ratio' && w.__full) throw new w.DOMException('full', 'QuotaExceededError')
        return orig.call(this, k, v)
      }
    }
  })
  w.__full = true
  manual({ click, set, submit }, 'Phantom', 100, 10)
  // Either keep the sheet open with an error (like transfer/bookmark do) or roll back S.
  const shown = /Phantom/.test(el('.groups').textContent)
  assert.equal(shown && !w.document.querySelector('dialog').open, false,
    'entry rendered as logged although nothing was persisted')
})

test('QA-3 another tab writing does not permanently block this tab when it has no unsaved work', t => {
  const { w, click, set, submit, data } = diary(t)
  const other = { ...data(), log: [{ n: 'From other tab', c: 100, p: 10, h: 0, f: 0, s: 1, u: 'serving', d: today(w), m: 'Lunch' }] }
  const raw = JSON.stringify(other)
  w.localStorage.ratio = raw
  w.dispatchEvent(new w.StorageEvent('storage', { key: 'ratio', newValue: raw }))
  manual({ click, set, submit }, 'From this tab', 200, 20)
  assert.deepEqual(data().log.map(x => x.n), ['From other tab', 'From this tab'])
})

// ---------------------------------------------------------------- wrong numbers
test('QA-4 an add sheet left open across midnight shows the date it will log to, and the entry stays visible', t => {
  const late = new Date(2026, 11, 13, 23, 59).getTime()
  const { w, el, click, set, submit, data, setNow } = diary(t, { now: late })
  click('nav .fab'); click('[data-tab=quick]'); click('.action.manual')
  setNow(late + 120000) // 00:01 next day; e.g. iPhone app resumed next morning
  w.dispatchEvent(new w.Event('focus'))
  const field = el('#d').value, label = el('.dateControl span').textContent
  assert.ok(!(label === 'Today' && field !== w.eval('date()')), `label "${label}" but field ${field}`)
  set('#n', 'Breakfast eggs'); set('#c', 155); set('#p', 13)
  submit()
  const saved = data().log[0].d
  assert.equal(w.eval('day'), saved, 'diary jumped away from the day the entry was saved to')
})

test('QA-5 switching portion unit keeps the same amount (200 g -> ounces is ~7.05 oz, not 1 oz)', t => {
  const { w, el, set } = diary(t)
  const row = JSON.parse(read('foods.json')).find(r => r[6] === 2705956)
  w.eval("query='200 g chicken breast'")
  w.edit(w.usdaFood(row))
  assert.equal(el('#s').value, '200')
  const kcal = () => el('#nutrients strong').textContent
  const before = kcal()
  const ounces = [...el('#measure').options].find(o => o.textContent === 'Ounces').value
  set('#measure', ounces)
  assert.equal(kcal(), before, 'calories changed just by switching unit')
})

test('QA-6 one extra portion counts once whether the base is weighed in Grams or as 2 x 100 g', t => {
  const { w, el, set } = diary(t)
  const row = JSON.parse(read('foods.json')).find(r => r[6] === 2705956)
  w.eval("query='200 g chicken breast'")
  w.edit(w.usdaFood(row))
  set('#extra', 'seasoned')
  const grams = el('#nutrients strong').textContent
  const hundred = [...el('#measure').options].find(o => o.textContent === '100 g').value
  set('#measure', hundred); set('#s', 2)
  assert.equal(el('#nutrients strong').textContent, grams)
})

test('QA-7 entries from older or imported data with a missing servings value or unknown meal do not break the day', t => {
  const d = new Date(); const iso = new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  const { el } = diary(t, { initial: { saved: [], log: [
    { n: 'No servings', c: 100, p: 10, h: 1, f: 1, d: iso, m: 'Lunch' },
    { n: 'Lowercase meal', c: 300, p: 30, h: 3, f: 3, s: 1, d: iso, m: 'lunch' }] } })
  assert.doesNotMatch(el('.dashboard').textContent, /NaN/)
  assert.match(el('.groups').textContent, /Lowercase meal/, 'entry counted in totals but not listed, so it cannot be edited or deleted')
})

// ---------------------------------------------------------------- export
test('QA-8 CSV opens correctly in Excel: UTF-8 BOM so "·" and emoji survive', async t => {
  const { w, click, set, submit, csvText } = diary(t)
  manual({ click, set, submit }, 'Sweetgreen · Bowl 😀', 100, 10)
  w.csv()
  const bytes = await new Promise(ok => { const r = new w.FileReader(); r.onload = () => ok(new Uint8Array(r.result)); r.readAsArrayBuffer(w.__lastBlob) })
  assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf]) // readAsText would hide the BOM
})

test('QA-9 CSV neutralises tab and CR formula prefixes too', async t => {
  const { w, csvText } = diary(t, { initial: { saved: [], log: [{ n: '\t=HYPERLINK("http://x")', c: 1, p: 1, h: 0, f: 0, s: 1, u: 'serving', d: '2026-01-01', m: 'Lunch' }] } })
  const text = await csvText()
  assert.doesNotMatch(text, /"\t=/)
})

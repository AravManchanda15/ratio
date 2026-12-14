// Shared jsdom harness for the foundation and QA regression tests.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { JSDOM } = require('jsdom')

const read = file => fs.readFileSync(path.join(__dirname, 'dist', file), 'utf8')
const html = read('index.html').replace(/<script src="([\w.-]+\.js)"><\/script>/g,
  (_, file) => '<script>' + read(file) + '</script>')

// opts.initial: object or raw string for localStorage.ratio
// opts.now: fixed epoch ms for a controllable clock (setNow changes it)
// opts.beforeParse: extra hook
function diary(t, opts = {}) {
  const errors = []
  let blob, filename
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
      w.URL.revokeObjectURL = () => {}
      w.HTMLAnchorElement.prototype.click = function () { filename = this.download }
      for (const k of ['alert', 'confirm', 'prompt']) w[k] = () => { errors.push(k + ' called') }
      if (now != null) {
        const Real = w.Date
        class FakeDate extends Real {
          constructor(...a) { a.length ? super(...a) : super(now) }
          static now() { return now }
        }
        w.Date = FakeDate
      }
      if (!opts.onboard) w.localStorage['ratio.onboarded'] = '1'
      if (opts.initial !== undefined) w.localStorage.ratio = typeof opts.initial === 'string' ? opts.initial : JSON.stringify(opts.initial)
      opts.beforeParse?.(w)
    }
  })
  t.after(() => { w.close(); assert.deepEqual(errors, []) })
  const el = s => { const node = w.document.querySelector(s); assert.ok(node, s); return node }
  const all = s => [...w.document.querySelectorAll(s)]
  const click = s => el(s).click()
  const set = (s, value) => {
    const node = el(s)
    node.value = String(value)
    node.dispatchEvent(new w.Event('input', { bubbles: true }))
    node.dispatchEvent(new w.Event('change', { bubbles: true }))
  }
  const submit = () => click('dialog footer .primary')
  const data = () => JSON.parse(w.localStorage.ratio || '{"log":[],"saved":[]}')
  const blobText = () => new Promise((ok, no) => { const r = new w.FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsText(blob) })
  const csvText = () => { w.csv(); return blobText() }
  return { w, el, all, click, set, data, submit, csvText, blobText, filename: () => filename, setNow: v => { now = v } }
}
const today = w => w.eval('date()')
const manual = ({ click, set, submit }, n, c, p, s = 1) => {
  click('nav .fab'); click('[data-tab=quick]'); click('.action.manual')
  set('#n', n); set('#c', c); set('#p', p); set('#s', s)
  submit()
}
const foodRow = id => JSON.parse(read('foods.json')).find(r => r[6] === id)
module.exports = { diary, today, manual, read, foodRow }

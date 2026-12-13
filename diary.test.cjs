// Exercise diary actions in isolated local storage with a captured CSV download.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { JSDOM } = require('jsdom')

const read = file => fs.readFileSync(__dirname + '/dist/' + file, 'utf8')
const html = read('index.html').replace(/<script src="([\w.-]+\.js)"><\/script>/g,
  (_, file) => '<script>' + read(file) + '</script>')

function diary(t, initial) {
  const errors = []
  let blob, filename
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
      w.URL.createObjectURL = b => { blob = b; return 'blob:diary' }
      w.HTMLAnchorElement.prototype.click = function () { filename = this.download }
      if (initial) w.localStorage.ratio = JSON.stringify(initial)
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
  const download = async () => {
    w.csv()
    assert.equal(filename, 'ratio.csv')
    const reader = new w.FileReader()
    return new Promise((resolve, reject) => {
      reader.onload = () => resolve(reader.result)
      reader.onerror = () => reject(reader.error)
      reader.readAsText(blob)
    })
  }
  return { w, el, click, set, data, submit, download }
}

test('Lunch stays targeted, quick calories raise daily CTP, and CSV preserves unknowns', async t => {
  const { el, click, set, data, submit, download } = diary(t)
  click('[aria-label="Add to Lunch"]')
  click('.action')
  assert.equal(el('#m').value, 'Lunch')
  set('#n', 'Fish, "grilled"')
  set('#c', 100); set('#p', 10); set('#h', 0); set('#s', 1.5)
  submit()
  const score = () => el('.dashboard .minor strong').textContent
  assert.equal(score(), '10')
  click('.shortcuts button')
  set('#c', 75)
  assert.match(el('#preview').textContent, /15/)
  submit()
  assert.equal(score(), '15')
  const [food, quick] = data().log
  assert.equal(food.m, 'Lunch')
  assert.deepEqual([food.h, food.f], [0, null])
  assert.deepEqual([quick.c, quick.p, quick.h, quick.f], [75, 0, null, null])
  const csv = await download()
  assert.match(csv, /"Lunch","Fish, ""grilled""","1.5","serving","150","15","0","","10"/)
  assert.match(csv, /"75","0","","","no protein"/)
  const next = diary(t, data())
  assert.equal(next.el('.dashboard .minor strong').textContent, '15')
  assert.deepEqual(next.data(), data())
})

test('Checker uses default and customized goal boundaries without logging', t => {
  const { el, click, set, data } = diary(t)
  const open = () => click('nav button:last-child')
  const color = () => el('.calc b span').style.color
  open()
  set('#c', 100); set('#p', 0)
  assert.equal(el('.calc b').textContent, 'no protein')
  set('#p', 10)
  const green = color()
  set('#c', 100.01)
  const yellow = color()
  set('#c', 150)
  assert.equal(color(), yellow)
  set('#c', 150.01)
  const red = color()
  assert.equal(new Set([green, yellow, red]).size, 3)
  click('dialog footer .primary')
  click('#mast button')
  click('.setting summary')
  set('#goal', 155); set('#cal', 2400); set('#low', 12); set('#high', 18)
  click('.setting form button')
  assert.deepEqual([data().goal, data().cal, data().low, data().high], [155, 2400, 12, 18])
  open()
  set('#p', 10); set('#c', 120)
  assert.equal(color(), green)
  set('#c', 180)
  assert.equal(color(), yellow)
  set('#c', 181)
  assert.equal(color(), red)
  click('dialog footer .primary')
  assert.equal(data().log.length, 0)
})

test('Past-date library snapshots survive editing, deletion, undo and reload', t => {
  const { el, click, set, data, submit, w } = diary(t)
  const past = w.eval('date(-3)')
  set('.jump input', past)
  click('.shortcuts button:last-child')
  click('dialog footer .primary')
  set('#n', 'Yogurt'); set('#c', 140); set('#p', 20)
  submit()
  click('.shortcuts button:last-child')
  set('#libMeal', 'Dinner')
  click('dialog .row button.circle')
  assert.deepEqual([data().log[0].d, data().log[0].m], [past, 'Dinner'])
  click('.shortcuts button:last-child')
  click('dialog .row .name')
  set('#c', 300)
  submit()
  assert.deepEqual([data().log[0].c, data().saved[0].c], [140, 300])
  click('.groups .row .name')
  assert.equal(el('#correction').open, false)
  click('#correction summary')
  set('#c', 180); set('#s', 2)
  submit()
  assert.match(el('.groups .row').textContent, /360 kcal/)
  click('.groups .row .name')
  click('dialog .danger')
  assert.equal(data().log.length, 0)
  click('aside button')
  const after = diary(t, data())
  after.set('.jump input', past)
  assert.match(after.el('.groups .row').textContent, /360 kcal/)
  assert.equal(after.data().saved[0].c, 300)
})

test('Cut balance, independent targets, history and reload',t=>{
  const {w,el,click,set,data,submit}=diary(t)
  click('.dayModes button:nth-child(2)')
  set('#burn',2400);set('#gap',400);submit()
  assert.match(el('.balance').textContent,/—/)
  click('.shortcuts button');set('#c',1800);submit()
  assert.equal(el('.balance strong').textContent,'1800')
  assert.equal(el('.balance div+div strong').textContent,'600')
  assert.match(el('.goalLine').textContent,/200 kcal left/)
  const reload=diary(t,data())
  assert.equal(reload.el('.balance div+div strong').textContent,'600')
  click('.shortcuts button');set('#c',700);submit()
  assert.match(el('.balance').textContent,/surplus100/)
  w.shiftDay(-1)
  assert.equal(el('.dayModes [aria-pressed=true]').textContent,'Regular')
  click('.dayModes button:last-child');click('.goalLine button');set('#pack',170);submit()
  assert.match(el('.dashboard').textContent,/170g/)
  assert.equal(data().goal,130)
  w.shiftDay(1)
  assert.match(el('.balance').textContent,/surplus100/)
})
test('one-time local profile estimates full-day burn and accepts overrides',t=>{
  const {w,el,set,submit,data}=diary(t)
  w.location.hash='cut=30,70,180,m,2'
  w.startSetup()
  assert.equal(w.location.hash,'')
  const estimate=Math.round((180*4.5359237+70*2.54*6.25-150+5)*1.375)
  assert.equal(+el('#burn').value,estimate)
  set('#sex','f')
  assert.ok(+el('#burn').value<estimate)
  set('#burn',2100);set('#gap',2200);submit()
  assert.ok(el('dialog').open)
  set('#gap',250);submit()
  assert.equal(data().profile.sex,'f')
  assert.match(el('.balance').textContent,/1850 kcal/)
})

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
  click('[data-tab=quick]'); click('.action.manual')
  assert.equal(el('#m').value, 'Lunch')
  set('#n', 'Fish, "grilled"')
  set('#c', 100); set('#p', 10); set('#h', 0); set('#s', 1.5)
  submit()
  const score = () => el('.dashboard .ctpCell strong').textContent
  assert.equal(score(), '10')
  click('nav .fab'); click('[data-tab=quick]'); click('.action.quickCal')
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
  assert.equal(next.el('.dashboard .ctpCell strong').textContent, '15')
  assert.deepEqual(next.data(), data())
})

test('Checker uses default and customized goal boundaries without logging', t => {
  const { el, click, set, data } = diary(t)
  const open = () => { click('nav .fab'); click('[data-tab=quick]'); click('.action.checkFood') }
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
  click('nav [data-page="3"]')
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
  click('nav .fab'); click('[data-tab=saved]')
  click('.newFood')
  set('#n', 'Yogurt'); set('#c', 140); set('#p', 20)
  submit()
  click('nav .fab'); click('[data-tab=saved]')
  click('.destChip'); click('[data-meal=Dinner]')
  click('dialog .row button.circle')
  assert.deepEqual([data().log[0].d, data().log[0].m], [past, 'Dinner'])
  click('nav .fab'); click('[data-tab=saved]')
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
  click('.dayChip');click('.dayModes button:nth-child(2)')
  set('#burn',2400);set('#gap',400);submit()
  // Today shows what's left to the intake target and the deficit on pace, not burn minus a half day.
  assert.match(el('.dashboard').textContent,/Left to target2000/)
  assert.match(el('.goalLine').textContent,/On pace · 400 kcal deficit/)
  assert.match(el('.dashboard').textContent,/Protein left/,'protein progress shows on Cut days')
  click('nav .fab'); click('[data-tab=quick]'); click('.action.quickCal');set('#c',1800);submit()
  assert.match(el('.dashboard').textContent,/Left to target200/)
  assert.match(el('.dashboard').textContent,/1800 \/ 2000 kcal/)
  const reload=diary(t,data())
  assert.match(reload.el('.dashboard').textContent,/Left to target200/)
  click('nav .fab'); click('[data-tab=quick]'); click('.action.quickCal');set('#c',700);submit()
  assert.match(el('.dashboard').textContent,/Over target500/)
  assert.match(el('.goalLine').textContent,/Projected surplus 100 kcal/)
  w.shiftDay(-1)
  click('.dayChip');assert.equal(el('.dayModes [aria-pressed=true]').textContent,'Regular');w.eval('D.close()')
  click('.dayChip');click('.dayModes button:last-child');click('.goalLine button');set('#pack',170);submit()
  assert.match(el('.dashboard').textContent,/170g/)
  assert.equal(data().goal,130)
  w.shiftDay(1)
  assert.match(el('.goalLine').textContent,/surplus 100/)
  // A finished day shows its actual deficit.
  w.eval("S.plans[date(-2)]={type:1,burn:2400,gap:400};S.log.push({n:'Past',c:1900,p:100,s:1,d:date(-2),m:'Lunch'})")
  w.shiftDay(-2)
  assert.match(el('.goalLine').textContent,/Deficit 500 kcal/)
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
  assert.match(el('.dashboard').textContent,/0 \/ 1850 kcal/)
})

const bare=a=>a.map(({id,t,...x})=>x)
test('move whole day to yesterday, preserve goals, servings and unknowns, undo',t=>{
 const today=diary(t).w.eval("date")(), yesterday=diary(t).w.eval("date")(-1)
 const initial={saved:[],log:[{n:'A',c:250,p:18,h:null,f:null,s:2,d:today,m:'Lunch',extra:{id:'chicken'}},{n:'B',c:100,p:0,s:1,d:today,m:'Dinner'},{n:'C',c:40,p:2,s:1,d:yesterday,m:'Breakfast'}],plans:{[today]:{type:2,pack:170}}}
 const {click,el,data,set}=diary(t,initial)
 click('.batchOpen')
 assert.equal(el('#batchFrom').value,yesterday,'default copies from the last day with food into today')
 assert.equal(el('#batchTo').value,today)
 set('#batchFrom',today);click('#moveMode');click('[data-offset="-1"]')
 assert.match(el('#batchInfo').textContent,/600 kcal/)
 click('#applyBatch')
 assert.equal(data().log.length,3)
 assert.ok(data().log.every(x=>x.d===yesterday))
 assert.deepEqual(bare(data().log)[1],{...initial.log[0],d:yesterday})
 assert.deepEqual(data().plans,initial.plans)
 click('aside button')
 assert.deepEqual(bare(data().log),initial.log)
 assert.equal(el('.jump input').value,today)
})
test('select a meal, exclude one entry and copy across three dates, protect duplicates',t=>{
 const today=diary(t).w.eval("date")()
 const initial={saved:[],groups:false,log:['Lunch','Lunch','Dinner'].map((m,i)=>({d:today,m,n:'Food '+i,c:100,p:1,s:1}))}
 const {w,click,el,set,data}=diary(t,initial)
 click('.batchOpen');click('#allEntries');click('[data-group="1"]');click('[data-index="1"]')
 set('#batchMeal','Snacks');set('#batchDays',3);set('#batchTo',w.eval("date")(2));click('#applyBatch')
 assert.equal(data().log.length,6)
 assert.deepEqual(data().log.slice(3).map(x=>x.d),[2,3,4].map(i=>w.eval("date")(i)))
 assert.ok(data().log.slice(3).every(x=>x.m==='Snacks'&&x.n==='Food 0'))
 click('.batchOpen');set('#batchFrom',w.eval("date")(2));set('#batchTo',w.eval("date")(2));click('#moveMode')
 assert.ok(el('#applyBatch').disabled)
 click('#copyMode');click('#applyBatch')
 assert.match(el('#applyBatch').textContent,/anyway/)
 assert.equal(data().log.length,6)
 click('#applyBatch')
 assert.equal(data().log.length,7)
})
test('empty day imports from a chosen source and a stale tab merges instead of overwriting',t=>{
 const {w,click,set,el,data}=diary(t)
 click('nav .fab'); click('[data-tab=quick]'); click('.action.quickCal');set('#c',450);click('dialog footer .primary')
 set('.jump input',w.eval("date")(3));click('.batchOpen')
 assert.equal(el('#batchFrom').value,w.eval("date")())
 click('#applyBatch')
 assert.equal(data().log.length,2)
 click('.batchOpen');click('#moveMode')
 click('[data-offset="-1"]')
 w.localStorage.ratio=JSON.stringify({...data(),goal:180})
 click('#applyBatch')
 assert.equal(data().goal,180)
 assert.equal(data().log.length,2)
 assert.equal(data().log.filter(x=>x.d===w.eval("date")(-1)).length,1)
})

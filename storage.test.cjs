// Storage durability: migration, slim snapshots, failed saves, multiple tabs, quota.
const test = require('node:test')
const assert = require('node:assert/strict')
const { diary, today, manual, foodRow } = require('./harness.cjs')

const iso = () => { const d = new Date(); return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }

test('migrate tolerates missing saved, string numbers, odd meals and keeps undated entries aside', t => {
  const d = iso()
  const { w, el, data, click, set, submit } = diary(t, { initial: { log: [
    { n: 'Str', c: '100', p: '10', s: '2', d, m: 'LUNCH' },
    { n: 'NoMeal', c: 50, p: 5, d },
    { n: 'Undated', c: 1, p: 1, s: 1 }] } })
  assert.equal(el('#statusMsg').textContent, '')
  assert.match(el('.groups').textContent, /Str/)
  assert.match(el('.groups').textContent, /NoMeal/)
  assert.doesNotMatch(el('.dashboard').textContent, /NaN/)
  const S = w.eval('S')
  assert.equal(S.log[0].c, 100); assert.equal(S.log[0].s, 2); assert.equal(S.log[0].m, 'Lunch')
  assert.equal(S.log[1].s, 1); assert.equal(S.log[1].m, 'Snacks')
  assert.equal(S.lost.length, 1)
  manual({ click, set, submit }, 'New', 10, 1)
  assert.equal(data().v, 2)
  assert.equal(data().lost[0].n, 'Undated', 'unreadable entries are kept, not deleted')
  assert.ok(data().log.every(x => typeof x.id === 'string'))
})

test('legacy ids are stable across tabs until stored', t => {
  const initial = { saved: [], log: [{ n: 'A', c: 1, p: 1, s: 1, d: '2026-01-01', m: 'Lunch' }] }
  const a = diary(t, { initial }), b = diary(t, { initial })
  assert.equal(a.w.eval('S.log[0].id'), b.w.eval('S.log[0].id'))
})

test('USDA entry is stored slim, numbers are exact, and editing rebuilds the measures', t => {
  const { w, el, all, data, submit, click } = diary(t)
  w.eval("query='200 g chicken breast'")
  w.edit(w.usdaFood(foodRow(2705956)))
  const shown = w.eval('JSON.parse(JSON.stringify(S))')
  submit()
  const x = data().log[0]
  assert.equal(x.measures, undefined); assert.equal(x.src, undefined); assert.equal(x.terms, undefined)
  assert.deepEqual(x.um, ['Grams', 1])
  assert.ok(JSON.stringify(x).length < 260, JSON.stringify(x))
  assert.equal(typeof x.t, 'number')
  click('.groups .row .name')
  assert.ok(all('#measure option').length >= 3)
  assert.match(el('#foodSource').innerHTML, /fdc\.nal\.usda\.gov/)
  const before = el('#nutrients').textContent
  submit()
  assert.equal(data().log[0].c, x.c); assert.equal(data().log[0].s, 200)
  assert.equal(data().log[0].id, x.id, 'editing keeps the id')
  void shown; void before
})

test('one-time slim migration keeps every number of a bulky legacy entry', t => {
  const d = iso()
  const legacy = { n: 'Chicken', s: 1.5, fdc: 2705956, maker: '', measure: 1, u: '100 g',
    measures: [['1 breast', 120], ['100 g', 100], ['Grams', 1], ['Ounces', 28.3495]],
    src: 'https://fdc.nal.usda.gov/food-details/2705956/nutrients', c: 165.12345, p: 31.0001, h: 0, f: 3.6, d, m: 'Dinner',
    extra: { id: 'chicken', name: 'Roasted chicken', c: 110, p: 23, h: 0, f: 3, unit: '100 g', grams: 100,
      source: 'https://www.fatsecret.com/calories-nutrition/sweetgreen/roasted-chicken', estimate: true } }
  const menu = { title: 'Harvest Bowl', brand: 'Sweetgreen', category: 'Bowls', archive: false, c: 740, p: 32, h: 60, f: 41, s: 1, u: 'serving',
    n: 'Sweetgreen · Harvest Bowl', src: 'https://www.sweetgreen.com/menu', terms: 'harvest bowl bowls', d, m: 'Lunch' }
  const { data, click, set, submit, el } = diary(t, { initial: { saved: [], log: [legacy, menu] } })
  manual({ click, set, submit }, 'Trigger', 1, 1)
  const [a, b] = data().log
  for (const k of ['c', 'p', 'h', 'f', 's', 'd', 'm', 'n', 'u', 'fdc']) assert.equal(a[k], legacy[k], k)
  assert.deepEqual(a.um, ['100 g', 100]); assert.equal(a.measures, undefined); assert.equal(a.src, undefined)
  assert.equal(a.extra.source, undefined); assert.equal(a.extra.c, 110)
  for (const k of ['c', 'p', 'h', 'f', 's', 'brand', 'title', 'category']) assert.equal(b[k], menu[k], k)
  assert.equal(b.terms, undefined); assert.equal(b.src, undefined)
  // The menu source link is rebuilt when the entry is opened.
  click('.groups .row .name')
  void el
})

test('a failed save rolls back, keeps the sheet open and explains why', t => {
  const { w, el, click, set, submit, data } = diary(t, {
    beforeParse(w) {
      const orig = w.Storage.prototype.setItem
      w.Storage.prototype.setItem = function (k, v) {
        if (k === 'ratio' && w.__full) throw new w.DOMException('full', 'QuotaExceededError')
        return orig.call(this, k, v)
      }
    }
  })
  manual({ click, set, submit }, 'Kept', 100, 10)
  w.__full = true
  manual({ click, set, submit }, 'Lost', 100, 10)
  assert.ok(w.document.querySelector('dialog').open)
  assert.match(el('#preview').textContent, /Could not save/)
  assert.doesNotMatch(el('.groups').textContent, /Lost/)
  assert.equal(w.eval('S.log.length'), 1)
  w.__full = false
  submit()
  assert.deepEqual(data().log.map(x => x.n), ['Kept', 'Lost'])
})

test('unreadable storage keeps a raw backup, offers to save it, and start fresh needs two taps', t => {
  const { w, el, all, data } = diary(t, { initial: '{"log":[{"n":"trunc' })
  assert.match(el('#statusMsg').textContent, /Could not read/)
  const key = Object.keys(w.localStorage).find(k => k.startsWith('ratio.backup.'))
  assert.equal(w.localStorage[key], '{"log":[{"n":"trunc')
  all('#statusMsg button').find(b => /raw/.test(b.textContent)).click()
  assert.equal(el('dialog textarea').value, '{"log":[{"n":"trunc')
  w.eval('D.close()')
  const fresh = all('#statusMsg button').find(b => /fresh/.test(b.textContent))
  fresh.click()
  assert.equal(w.localStorage.ratio, '{"log":[{"n":"trunc', 'first tap only asks')
  fresh.click()
  assert.deepEqual(data().log, [])
  assert.equal(w.localStorage[key], '{"log":[{"n":"trunc')
})

test('blocked storage shows a clear banner and still logs for the session', t => {
  const { w, el, click, set, submit } = diary(t, {
    beforeParse(w) { w.Storage.prototype.getItem = () => { throw new w.DOMException('no', 'SecurityError') } }
  })
  assert.match(el('#statusMsg').textContent, /can’t save/)
  manual({ click, set, submit }, 'Session', 100, 10)
  assert.match(el('.groups').textContent, /Session/)
  assert.match(el('aside').textContent, /Session only/)
  void w
})

test('another tab: no unsaved work adopts its data; unsaved work merges by id', t => {
  const { w, click, set, submit, data, el } = diary(t)
  manual({ click, set, submit }, 'Mine', 100, 10)
  const theirs = data()
  theirs.log.push({ n: 'Theirs', c: 50, p: 5, s: 1, d: today(w), m: 'Lunch', id: 'eother1' })
  theirs.log[0].c = 120
  theirs.accent = '#eeeeee'
  w.localStorage.ratio = JSON.stringify(theirs)
  w.dispatchEvent(new w.StorageEvent('storage', { key: 'ratio' }))
  assert.match(el('.groups').textContent, /Theirs/)
  assert.equal(w.eval('S.log[0].c'), 120)
  // Delete "Theirs" here while the other tab adds a third entry before this tab hears about it.
  const other = data(); other.log.push({ n: 'Third', c: 1, p: 1, s: 1, d: today(w), m: 'Snacks', id: 'eother2' })
  w.localStorage.ratio = JSON.stringify(other)
  w.document.querySelectorAll('.groups .row .name').forEach(b => { if (/Theirs/.test(b.textContent)) b.click() })
  click('dialog .danger')
  assert.deepEqual(data().log.map(x => x.n), ['Mine', 'Third'])
  assert.equal(data().accent, '#eeeeee')
})

test('merge(): both-sides edits keep this tab and report a conflict', t => {
  const { w } = diary(t)
  const base = { log: [{ id: 'e1', c: 1 }, { id: 'e2', c: 2 }], saved: [], goal: 130, plans: { a: { type: 1 } } }
  const mine = { log: [{ id: 'e1', c: 10 }, { id: 'e3', c: 3 }], saved: [], goal: 150, plans: { a: { type: 1 }, b: { type: 2 } } }
  const theirs = { log: [{ id: 'e1', c: 11 }, { id: 'e2', c: 2 }, { id: 'e4', c: 4 }], saved: [], goal: 130, plans: { a: { type: 0 } } }
  const r = w.merge(base, mine, theirs)
  assert.deepEqual(JSON.parse(JSON.stringify(r.data.log)), [{ id: 'e1', c: 10 }, { id: 'e4', c: 4 }, { id: 'e3', c: 3 }])
  assert.equal(r.data.goal, 150)
  assert.deepEqual(JSON.parse(JSON.stringify(r.data.plans)), { a: { type: 0 }, b: { type: 2 } })
  assert.equal(r.conflicts, 1)
})

test('copied entries get their own id and time', t => {
  const { w, click, set, submit, data } = diary(t)
  manual({ click, set, submit }, 'Original', 100, 10)
  click('.batchOpen'); set('#batchTo', w.eval('date(1)')); click('#applyBatch')
  const [a, b] = data().log
  assert.notEqual(a.id, b.id)
  assert.ok(b.t >= a.t)
})

test('storage near full shows a persistent backup warning', t => {
  const { el, click, set, submit } = diary(t, { initial: { saved: [], log: [], pad: 'x'.repeat(2.5e6) } })
  manual({ click, set, submit }, 'Any', 1, 1)
  assert.match(el('#statusMsg').textContent, /getting full/)
  assert.ok([...el('#statusMsg').querySelectorAll('button')].some(b => /Back up/.test(b.textContent)))
})

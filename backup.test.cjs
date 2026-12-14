// Full JSON backup and restore, plus CSV export with a copyable fallback.
const test = require('node:test')
const assert = require('node:assert/strict')
const { diary, manual } = require('./harness.cjs')

test('backup holds diary, saved foods, goals and season, with a copy fallback', t => {
  const h = diary(t)
  const { w, el, filename } = h
  manual(h, 'Eggs', 155, 13)
  w.localStorage['ratio.franchise.v1'] = JSON.stringify({ archive: [1] })
  w.localStorage['ratio.drive.v1']=JSON.stringify({played:3})
  w.backup()
  assert.match(filename(), /^ratio-backup-\d{4}-\d\d-\d\d\.json$/)
  const b = JSON.parse(el('#exportText').value)
  assert.deepEqual(b.drive,{played:3}); assert.equal(b.app, 'ratio'); assert.equal(b.data.log[0].n, 'Eggs')
  assert.ok(Array.isArray(b.data.goalLog)); assert.deepEqual(b.franchise, { archive: [1] })
  assert.ok([...w.document.querySelectorAll('dialog footer button')].some(x => x.textContent === 'Copy'))
})

test('restore validates, previews, merges without duplicates and replaces after a second tap', t => {
  const src = diary(t)
  manual(src, 'Eggs', 155, 13)
  manual(src, 'Toast', 80, 3)
  src.w.backup()
  const text = src.el('#exportText').value

  const h = diary(t)
  const { w, el, set, click, data } = h
  manual(h, 'Local', 10, 1)
  w.restore()
  set('#restoreText', 'nonsense')
  assert.match(el('#restoreInfo').textContent, /isn’t valid/)
  assert.ok(el('#restoreMerge').disabled)
  set('#restoreText', '{"foo":1}')
  assert.match(el('#restoreInfo').textContent, /no diary entries/)
  set('#restoreText', text)
  assert.match(el('#restoreInfo').textContent, /2 entries/)
  click('#restoreMerge')
  assert.deepEqual(data().log.map(x => x.n).sort(), ['Eggs', 'Local', 'Toast'])
  w.restore(); set('#restoreText', text); click('#restoreMerge')
  assert.equal(data().log.length, 3, 'merging twice adds nothing')
  w.restore(); set('#restoreText', text)
  click('#restoreReplace')
  assert.equal(data().log.length, 3, 'first tap only asks')
  click('#restoreReplace')
  assert.deepEqual(data().log.map(x => x.n).sort(), ['Eggs', 'Toast'])
  click('aside button')
  assert.equal(data().log.length, 3, 'restore can be undone')
})

test('CSV has a BOM, sorted rows, neutralised formulas and a text fallback', async t => {
  const { w, el, blobText } = diary(t, { initial: { saved: [], log: [
    { n: 'Late', c: 1, p: 1, s: 1, d: '2026-01-02', m: 'Breakfast' },
    { n: ' =cmd', c: 1, p: 1, s: 1, d: '2026-01-01', m: 'Dinner' },
    { n: '@x', c: 1, p: 1, s: 1, d: '2026-01-01', m: 'Breakfast' }] } })
  w.csv()
  const text = await blobText()
  const lines = text.replace(/^﻿/, '').split('\n')
  assert.deepEqual(lines.slice(1).map(l => l.split(',')[2]), ['"\'@x"', '"\' =cmd"', '"Late"'])
  assert.match(el('#exportText').value, /^Date,Meal/)
})

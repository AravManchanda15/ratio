const test=require('node:test')
const assert=require('node:assert/strict')
const {diary}=require('./harness.cjs')
const now=new Date(2026,5,12,12).getTime()
const meal={n:'Eggs',m:'Lunch',c:70,p:6,h:null,f:5,s:2,d:'2026-06-12'}
const log=[{...meal,src:'ChatGPT · Estimate'}, {...meal,n:'Toast',s:1,fdc:123}]
test('Saved plates detach their parts and scale them on logging after reload',t=>{
  const a=diary(t,{now,initial:{log}})
  a.click('[aria-label="Save lunch as a meal"]')
  a.set('#n','Lunch combo')
  a.submit()
  const initial=a.data(), plate=initial.saved[0]
  assert.equal(plate.type,'meal')
  assert.equal(plate.items.length,2)
  assert.equal(plate.h,null)
  assert.equal(plate.items[0].id,undefined)
  initial.log[0].c=200
  const b=diary(t,{initial,now})
  b.click('nav .fab'); b.click('[data-tab=meals]')
  b.click('dialog .row .name')
  b.set('#s','1.5'); b.set('#m','Dinner')
  b.submit()
  const rows=b.data().log
  assert.deepEqual(rows.slice(2).map(x=>[x.c,x.s,x.m]),[[70,3,'Dinner'],[70,1.5,'Dinner']])
  assert.equal(new Set(rows.map(x=>x.id)).size,4)
  assert.ok(rows.slice(2).every(x=>x.t===now))
  assert.equal(b.data().saved[0].items[0].s,2)
  b.w.undo()
  assert.equal(b.data().log.length,2)
})
test('One tap keeps legacy plates as one entry and expands new plates',t=>{
  const plate={...meal,n:'Plate',u:'meal'}
  const a=diary(t,{now,initial:{saved:[plate,{...plate,type:'meal',items:log}]}})
  for(let i=0;i<2;i++){
    a.click('nav .fab');a.click('[data-tab=meals]')
    a.all('dialog .plus')[i].click()
    assert.equal(a.data().log.length,i?3:1)
  }
})
test('Badge survives edits and reverts on restoring the original source values',t=>{
  const a=diary(t,{now,initial:{log:[...log,{...meal,maker:'Brand',fdc:456},{...meal,archive:true}]}})
  const badges=()=>a.all('.origin').map(e=>e.textContent).sort()
  assert.deepEqual(badges(),['ChatGPT','Estimate','Label','Official'])
  assert.match(a.el('.estimateCount').textContent,/2 of 4 items estimated/)
  for(const c of [85,90,70]){
    a.w.eval('edit(S.log[1])')
    a.set('#c',c);a.submit()
    assert.equal(!!a.data().log[1].edited,c!==70)
    assert.ok(badges().includes(c===70?'Official':'Edited'))
  }
})

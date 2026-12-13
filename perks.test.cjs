const test=require('node:test'),assert=require('node:assert/strict')
const vm=require('node:vm'),fs=require('node:fs')
const src=fs.readFileSync('dist/perks.js','utf8')
const now=new Date(),today=new Date(+now-now.getTimezoneOffset()*60000).toISOString().slice(0,10)
const entry=(c,p,s=1,d=today)=>({c,p,s,d})
function check(log,options={},plan={}){
  const value=JSON.stringify({log,...options,plans:{[today]:plan}})
  const ctx={localStorage:{getItem:key=>{assert.equal(key,'ratio');return value}}}
  return vm.runInNewContext(src+'\ngetPerks(false)',ctx)
}
const flags=p=>[p.preview,p.audible,p.half]
test('practice skips storage, diary tolerates blocked reads',()=>{
  let reads=0
  const ctx={get localStorage(){reads++;throw Error()}}
  const perks=vm.runInNewContext(src+'\ngetPerks',ctx)
  assert.deepEqual(flags(perks(true)),[true,true,true])
  assert.equal(reads,0)
  assert.match(perks(false).html,/unavailable/)
  assert.equal(reads,1)
})
test('local day only, servings, quick calories and custom CTP',()=>{
  assert.deepEqual(flags(check([entry(1200,150,1,'2000-01-01')])),[false,false,false])
  assert.deepEqual(flags(check([entry(350,0)])),[true,false,false])
  assert.deepEqual(flags(check([entry(650,65,2)])),[true,true,true])
  assert.deepEqual(flags(check([entry(650,65,2)],{low:9})),[true,true,false])
  assert.deepEqual(flags(check([entry(1300.01,130)])),[true,true,false])
})
test('Cut uses full intake target and symmetric tolerance, Regular uses calorie goal',()=>{
  for(const c of [0,1899,1900,2000,2100,2101]){
    const expected=c>=1900&&c<=2100
    assert.equal(check([entry(c,0)],{cal:2000}).half,expected)
    assert.equal(check([entry(c,0)],{cal:3000},{type:1,burn:2400,gap:400}).half,expected)
  }
})
test('Protein Pack needs separate goal and CTP, independent of regular targets',()=>{
  const packed=(c,p)=>flags(check([entry(c,p)],{goal:130,cal:1500},{type:2,pack:170}))
  assert.deepEqual(packed(1500,150),[true,false,false])
  assert.deepEqual(packed(1700,170),[true,true,true])
  assert.deepEqual(packed(1750,170),[true,true,false])
})

// Server-side food search reuses the app's search code and data (lib/food-search.js).
const test=require('node:test'),assert=require('node:assert/strict')
const {foodEndpoint}=require('./lib/food-endpoint')
const {invoke}=require('./fakeblob.cjs')
const owner='a'.repeat(64)
const handler=foodEndpoint({RATIO_OWNER_KEY:owner})
const get=(q,token=owner)=>invoke(handler,{url:'/api/food?q='+encodeURIComponent(q),headers:token?{authorization:'Bearer '+token}:{}})

test('food search is owner-only',async()=>{
  assert.equal((await get('egg',null)).statusCode,401)
  assert.equal((await get('egg','b'.repeat(64))).statusCode,401)
  assert.equal((await invoke(foodEndpoint({}),{url:'/api/food?q=egg',headers:{authorization:'Bearer '+owner}})).statusCode,503)
  assert.equal((await get('')).statusCode,400)
})

test('a restaurant dish with double chicken resolves to the menu item plus the app extra',async()=>{
  const r=(await get('sweetgreen crispy rice bowl double chicken')).body
  const c=r.base.candidates[0]
  assert.equal(c.name,'Sweetgreen · Crispy Rice Bowl')
  assert.equal(c.provenance,'Official menu')
  assert.equal(c.extra.name,'Blackened chicken')
  assert.equal(c.per.c+c.extra.c,790)
  assert.equal(c.per.p+c.extra.p,48)
})

test('additions come back as ingredient lines with measures, and counts set servings',async()=>{
  const r=(await get('sweetgreen wrap with sour cream')).body
  assert.equal(r.base.candidates[0].brand,'Sweetgreen')
  const sour=r.additions[0]
  assert.equal(sour.text,'sour cream')
  assert.match(sour.candidates[0].name,/^Sour cream/)
  assert.ok(sour.candidates[0].line.measures.length>=3)
  assert.equal(sour.candidates[0].provenance,'USDA')
  const eggs=(await get('2 eggs')).body.base
  assert.deepEqual(eggs.amount,{quantity:2,unit:null})
  assert.match(eggs.candidates[0].name,/^Egg, whole/)
  assert.equal(eggs.candidates[0].servings,2)
  assert.ok(eggs.candidates[0].entry.um)
})

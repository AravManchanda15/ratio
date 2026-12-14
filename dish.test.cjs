// Whole dishes in the cloud diary: base, extra protein and ingredient lines travel
// intact and the server recomputes totals with the app's math (dist/dish.js).
const test=require('node:test'),assert=require('node:assert/strict')
const {diary}=require('./harness.cjs')
const {fakeBlob,invoke}=require('./fakeblob.cjs')
const {diaryEndpoint,path,hash}=require('./lib/cloud-diary')
const dish=require('./dist/dish.js')
const ops=require('./lib/diary-ops.js')
const {run}=require('./tools/diary.cjs')
const owner='a'.repeat(64),phone='b'.repeat(64)

function cloud(){
  const blob=fakeBlob()
  blob.write(path,{version:0,log:[],device:hash(phone)})
  const endpoint=diaryEndpoint(blob,{RATIO_OWNER_KEY:owner,BLOB_READ_WRITE_TOKEN:'fake'})
  const call=(method,token,body)=>invoke(endpoint,{method,headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body})
  const cli=(args,input)=>run(args.split(' '),async(method,payload)=>{const r=await call(method,owner,payload);if(r.statusCode!==200)throw Error('HTTP '+r.statusCode+' '+JSON.stringify(r.body));return r.body},async()=>input)
  return {blob,call,cli}
}
function app(t,server){
  return diary(t,{beforeParse(w){
    w.localStorage['ratio.connection.v1']=JSON.stringify({device:phone,base:[]})
    w.fetch=async(url,o)=>{
      if(url!=='/api/diary')return {ok:false,status:404,json:async()=>({})}
      const r=await server.call(o.method,o.headers.Authorization.slice(7),o.body&&JSON.parse(o.body))
      return {ok:r.statusCode===200,status:r.statusCode,json:async()=>structuredClone(r.body)}
    }
  }})
}
function buildDish(h){
  const {w,el,click,set,submit,data}=h
  w.go(1)
  set('#query','sweet green crispy rice bowl with extra chicken and 2 tbsp sour cream')
  click('.buildOrder')
  click('[aria-label="Cancel ingredient"]')
  click('#addIngredient');click('#partManual')
  set('#partName','Crema');set('#partc',30);set('#partp',1)
  click('.ingredientLayer footer .primary')
  click('#partOnce');set('#partQty',2);click('#partApply')
  set('#s',2)
  submit()
  return data().log[0]
}

test('an app dish is consistent with the shared math and syncs with its lines',async t=>{
  const server=cloud(),h=app(t,server)
  const x=buildDish(h)
  assert.ok(x.base&&x.extra&&x.adjustments.length===1)
  assert.equal(dish.problem(dish.wire(x)),'')
  const t1=dish.totals(x)
  for(const k of dish.KEYS)assert.equal(t1[k],x[k])
  await h.w.eval('diaryCloud.sync()')
  const stored=server.blob.read(path).log[0]
  assert.deepEqual(stored.base,x.base)
  assert.deepEqual(stored.adjustments,x.adjustments)
  assert.equal(stored.extra.name,x.extra.name)
  assert.equal(stored.c,x.c)
})

test('a dish edited by the owner CLI returns to the app with editable lines, and back',async t=>{
  const server=cloud(),h=app(t,server)
  const x=buildDish(h)
  await h.w.eval('diaryCloud.sync()')
  const {version}=await server.cli('read '+x.d)
  const line={n:'Sour cream',s:2,u:'1 tbsp',c:24,p:0.3,h:0.6,f:2.3,once:true,source:'USDA'}
  await server.cli('edit '+x.id+' '+version,{addLines:[line]})
  const remote=server.blob.read(path).log[0]
  assert.equal(remote.adjustments.length,2)
  assert.equal(remote.c,dish.totals(remote).c)
  assert.ok(Math.abs(remote.c-(x.c+24)) < 1e-9, 'once line of 2 x 24 kcal over 2 servings adds 24 per serving')
  await h.w.eval('diaryCloud.sync()')
  const local=h.data().log[0]
  assert.equal(local.adjustments.length,2)
  assert.equal(local.c,remote.c)
  h.w.eval('edit(S.log[0])')
  assert.equal(h.all('.dishLine').length,2)
  assert.match(h.el('#dishBuilder').textContent,/Sour cream/)
  // Drop the first line in the app; the server keeps exactly one.
  h.click('[data-drop="0"]');h.submit()
  await h.w.eval('diaryCloud.sync()')
  const back=server.blob.read(path).log[0]
  assert.equal(back.adjustments.length,1)
  assert.equal(back.adjustments[0].n,'Sour cream')
  assert.ok(Math.abs(back.c-(x.base.c+x.extra.c/1+24))<1e-6||back.c===dish.totals(back).c)
  assert.equal(h.data().log[0].c,back.c)
})

test('the server rejects inconsistent or oversized dishes and still accepts flat entries',async()=>{
  const server=cloud()
  const flat={id:'e1',t:0,d:'2026-12-14',m:'Lunch',n:'Soup',c:140,p:9,h:null,f:null,s:1}
  const base={n:'Bowl',c:640,p:28,h:null,f:null}
  const line={n:'Egg',s:1,u:'serving',source:'Manual',c:70,p:6,h:null,f:null}
  const rich={...flat,id:'e2',n:'Bowl + Egg',base,adjustments:[line],c:710,p:34}
  let r=await server.call('PUT',owner,{version:0,log:[flat,rich]})
  assert.equal(r.statusCode,200)
  for(const bad of [{c:900},{adjustments:Array(51).fill(line)},{adjustments:[{...line,omit:true,c:9999}]},{adjustments:[{...line,s:-1}]},{adjustments:[{...line,secret:1}]},{base:{...base,c:-5}},{extra:{name:'x',c:'1',p:0,h:null,f:null}}]){
    r=await server.call('PUT',owner,{version:1,log:[flat,{...rich,...bad}]})
    assert.equal(r.statusCode,400,JSON.stringify(bad).slice(0,80))
  }
  // Tiny float drift is accepted and replaced by the recomputed value.
  r=await server.call('PUT',owner,{version:1,log:[{...rich,c:710.0000000001}]})
  assert.equal(r.statusCode,200)
  assert.equal(server.blob.read(path).log[0].c,710)
})

test('entries built for the CLI or MCP follow the app math, with omissions and per-serving lines',()=>{
  const log=[]
  const {entries:[x]}=ops.addBatch(log,[{d:'2026-12-14',m:'Lunch',s:2,base:{n:'Wrap',c:500,p:30,h:40,f:20},
    adjustments:[{n:'Sour cream',s:1,u:'2 tbsp',c:60,p:1,h:1,f:6},{n:'Cheese',s:1,u:'slice',c:80,p:5,h:0,f:7,omit:true,once:true}]}],'r1',5)
  assert.equal(x.c,500+60-40)
  assert.equal(x.n,'Wrap + Sour cream − Cheese')
  assert.equal(x.h,40+1)
  assert.throws(()=>ops.addBatch([], [{d:'2026-12-14',m:'Lunch',base:{n:'Tea',c:5,p:0,h:1,f:0},adjustments:[{n:'Milk',s:1,c:50,p:3,h:5,f:2,omit:true}]}],'r2'),/exceed/)
  const y=ops.patchEntry(x,{s:1,removeLines:[1]})
  assert.equal(y.c,560)
  assert.equal(y.adjustments.length,1)
  assert.throws(()=>ops.patchEntry(y,{c:10}),/Edit base/)
  assert.equal(ops.patchEntry(y,{adjustments:[]}).adjustments,undefined)
})

test('a legacy rich entry whose totals predate the shared math syncs flat instead of failing',()=>{
  const legacy={id:'e9',t:1,d:'2026-12-01',m:'Dinner',n:'Bowl + Chicken',c:999,p:40,h:null,f:null,s:1,base:{n:'Bowl',c:640,p:28,h:null,f:null},extra:{name:'Chicken',c:150,p:20,h:1,f:6}}
  const w=dish.wire(legacy)
  assert.equal(w.base,undefined)
  assert.equal(w.estimated,true)
  assert.equal(dish.problem(w),'')
})

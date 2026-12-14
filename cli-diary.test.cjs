const test = require('node:test')
const assert = require('node:assert/strict')
const {run,request} = require('./tools/diary.cjs')

const sample = {n:'Bowl',d:'2026-12-14',m:'Lunch',c:640,p:28}
function client() {
  let state = {version:0,log:[]}
  const api = async (method,payload) => {
    if (method === 'GET') return structuredClone(state)
    assert.equal(method,'PUT')
    assert.equal(payload.version,state.version)
    state = {version:state.version + 1, log:structuredClone(payload.log)}
    return structuredClone(state)
  }
  return (args,input) => run(args.split(' '),api,async()=>structuredClone(input))
}

test('CLI adds one atomic batch, retries safely and reads only requested dates',async()=>{
  const command = client()
  const batch = [sample,{...sample,n:'Tea',c:10,p:0,h:2,d:'2026-12-15'}]
  const {version,ids} = await command('add order-1',batch)
  assert.equal(version,1)
  assert.notEqual(ids[0],ids[1])
  assert.deepEqual(await command('add order-1',batch),{version,ids,alreadyAdded:true})
  await assert.rejects(command('add order-1',sample),/already used/)
  await assert.rejects(command('add order-1',[sample,sample]),/already used/)
  const {log} = await command('read 2026-12-14')
  assert.equal(log.length,1)
  assert.deepEqual([log[0].s,log[0].h,log[0].f],[1,null,null])
  assert.ok(log[0].t > 0)
  assert.equal((await command('read 2026-12-14 2026-12-15')).log[1].p,0)
  await assert.rejects(command('read 2026-12-15 2026-12-14'))
})

test('CLI rejects malformed batches or extra fields without changing the diary', async()=>{
  const command = client()
  for (const bad of [{s:0},{p:-1},{d:'2026-02-30'},{m:'Invalid'},{p:null},{c:'640'},{h:-1},{id:'eno'},{t:0},{n:''},{src:123}])
    await assert.rejects(command('add bad',[sample,{...sample,...bad}]))
  assert.deepEqual(await command('read 2026-12-14'),{version:0,log:[]})
})

test('CLI updates and deletes an exact id with stale-version checks', async()=>{
  const command = client()
  const {ids:[id]} = await command('add lunch-1',sample)
  const before = (await command('read 2026-12-14')).log[0]
  await assert.rejects(command('edit '+id+' 0',{p:50}),/Stale/)
  await assert.rejects(command('edit '+id+' 1',{id:'changed'}))
  await command('edit '+id+' 1',{p:50})
  assert.deepEqual((await command('read 2026-12-14')).log[0],{...before,p:50,edited:true})
  await assert.rejects(command('delete '+id+' 1'),/Stale/)
  await assert.rejects(command('delete e99 2'),/not found/)
  await command('delete '+id+' 2')
  assert.deepEqual(await command('read 2026-12-14'),{version:3,log:[]})
})

test('CLI invite prints short-lived code, not the key, and a conflict is never auto-retried',async t=>{
  const oldKey = process.env.RATIO_OWNER_KEY
  t.after(()=>{if(oldKey==null)delete process.env.RATIO_OWNER_KEY;else process.env.RATIO_OWNER_KEY=oldKey})
  const key = 'a'.repeat(64)
  process.env.RATIO_OWNER_KEY = key
  const bodies = []
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    assert.equal(url,'https://ratioapp-lemon.vercel.app/api/diary')
    assert.equal(opts.headers.authorization,'Bearer '+key)
    assert.equal(opts.redirect,'error')
    const body = JSON.parse(opts.body)
    bodies.push(body)
    if(opts.method==='PUT')return new Response(key,{status:409})
    return Response.json({ok:true,expiresAt:Date.now()+900000})
  })
  const result = await run(['invite'])
  assert.match(result.code,/^[0-9a-f]{32}$/)
  assert.ok(!JSON.stringify(result).includes(key))
  assert.deepEqual(bodies[0],{action:'invite',code:result.code})
  assert.deepEqual(await run(['disconnect']),{disconnected:true})
  assert.deepEqual(bodies[1],{action:'disconnect'})
  await assert.rejects(request('PUT',{version:1,log:[]}),e=>/changed/.test(e.message)&&!e.message.includes(key))
  assert.equal(bodies.length,3)
})

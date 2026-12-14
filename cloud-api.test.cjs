const {test}=require('node:test')
const assert=require('node:assert/strict')
const {diaryEndpoint,validLog}=require('./lib/cloud-diary')
const owner='a'.repeat(64),phone='b'.repeat(64),other='c'.repeat(64),code='d'.repeat(32)
const food={id:'e1',d:'2026-12-14',m:'Lunch',t:0,n:'Test soup',c:140,p:0,h:null,f:null,s:1}
const invite={action:'invite',code}
const pair={action:'pair',code,device:phone}

function fixture(){
  let data,rev=0,clock=1000
  class BlobPreconditionFailedError extends Error{}
  const blob={
    BlobPreconditionFailedError,
    async get(path,opts){
      assert.equal(opts.access,'private')
      assert.equal(opts.useCache,false)
      // Download ETag differs from the storage ETag, as in production.
      return rev?{stream:data,blob:{etag:'W/"'+rev+'"'},statusCode:200}:null
    },
    async head(path){
      if(!rev)throw new Error('Vercel Blob: The requested blob does not exist')
      return {pathname:path,etag:String(rev)}
    },
    async put(path,raw,opts){
      assert.equal(opts.access,'private')
      assert.equal(opts.addRandomSuffix,false)
      if(opts.allowOverwrite===false){
        if(rev)throw new Error('Blob already exists')
      }else if(opts.ifMatch!==String(rev))throw new BlobPreconditionFailedError()
      data=raw
      rev++
    }
  }
  const env={RATIO_OWNER_KEY:owner,BLOB_READ_WRITE_TOKEN:'fake'}
  const endpoint=diaryEndpoint(blob,env,()=>clock)
  const call=async(method,token,body,add={})=>{
    const headers={'content-type':'application/json',...add}
    if(token)headers.authorization='Bearer '+token
    const res={code:200,headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(body){return {status:this.code,body}}}
    const reply=await endpoint({headers,method,body},res)
    assert.match(res.headers['Cache-Control'],/no-store/)
    for(const secret of [owner,phone,code,other]){
      assert.equal(JSON.stringify(reply).includes(secret),false)
      assert.equal((data||'').includes(secret),false)
    }
    return reply
  }
  return {call,blob,env,expire(){clock+=15*60000}}
}

test('Private diary fails closed on missing configuration, foreign origins, and unauthorized calls',async()=>{
  const {call,env,blob}=fixture()
  assert.equal((await call('GET')).status,401)
  assert.equal((await call('GET',phone)).status,401)
  assert.equal((await call('GET',owner,null,{origin:'https://other.example'})).status,403)
  assert.equal((await call('POST',phone,invite)).status,403)
  assert.equal((await call('PUT',owner,{version:0,log:[]},{'content-type':'text/plain'})).status,415)
  assert.equal((await call('DELETE',owner)).status,405)
  assert.deepEqual(await call('GET',owner),{status:200,body:{version:0,log:[]}})
  blob.get=blob.head=async()=>{throw Error(owner)}
  assert.equal((await call('GET',owner)).status,503)
  env.RATIO_OWNER_KEY=''
  assert.equal((await call('GET',owner)).status,503)
})

test('One-use codes, expiry, replacement and disconnect protect existing diary',async()=>{
  const {call,expire}=fixture()
  const initial={version:0,log:[food]}
  assert.equal((await call('PUT',owner,initial)).status,200)
  assert.equal((await call('POST',owner,invite)).body.expiresAt,901000)
  expire()
  assert.equal((await call('POST',null,pair)).status,401)
  await call('POST',owner,invite)
  assert.equal((await call('POST',null,{...pair,code:'f'.repeat(32)})).status,401)
  const first=await call('POST',null,pair)
  assert.deepEqual(first.body,{version:1,log:[food]})
  assert.equal((await call('POST',null,pair)).status,401)
  const update={version:1,log:[{...food,n:'Another soup',s:2,estimated:true}]}
  assert.equal((await call('PUT',phone,update)).body.version,2)
  assert.equal((await call('PUT',owner,update)).status,409)
  assert.deepEqual((await call('GET',owner)).body.log,update.log)
  await call('POST',owner,invite)
  assert.equal((await call('POST',null,{...pair,device:other})).status,200)
  assert.equal((await call('GET',phone)).status,401)
  assert.equal((await call('POST',other,{action:'disconnect'})).status,200)
  assert.equal((await call('GET',other)).status,401)
  assert.deepEqual((await call('GET',owner)).body.log,update.log)
})

test('Private blob creation, invite redemption and concurrent diary writes use compare-and-set',async()=>{
  const {call}=fixture()
  const race=async(a,b)=>assert.deepEqual((await Promise.all([a,b])).map(x=>x.status).sort(),[200,409])
  await race(call('POST',owner,invite),call('POST',owner,invite))
  await race(call('POST',null,pair),call('POST',null,pair))
  await race(call('PUT',owner,{version:0,log:[food]}),call('PUT',phone,{version:0,log:[]}))
  assert.equal((await call('GET',owner)).body.version,1)
})

test('Diary rejects malformed entries, unknown fields, duplicate IDs and invalid dates',async()=>{
  const {call}=fixture()
  assert.ok(validLog([food]))
  assert.ok(!validLog([food,food]))
  for(const invalid of [{d:'2025-02-29'},{n:' '},{id:'x1'},{s:0},{s:'2'},{p:null},{h:-1},{f:Infinity},{t:-1},{u:5},{secret:'x'},{m:'Brunch'},{edited:'yes'}]){
    assert.equal((await call('PUT',owner,{version:0,log:[{...food,...invalid}]})).status,400)
  }
  assert.deepEqual((await call('GET',owner)).body,{version:0,log:[]})
})

const {createHash,timingSafeEqual}=require('node:crypto')

const path='diary/personal-v1.json'
const origin='https://ratioapp-lemon.vercel.app'
const fields=new Set(['id','t','d','m','n','c','p','h','f','s','src','u','estimated','edited','planned'])
const meals=new Set(['Breakfast','Lunch','Dinner','Snacks'])
const key=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)
const code=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s)
const hash=s=>createHash('sha256').update(s).digest('hex')
const matches=(s,digest)=>key(digest)&&timingSafeEqual(Buffer.from(hash(s),'hex'),Buffer.from(digest,'hex'))
const number=n=>Number.isFinite(n)&&n>=0&&n<=1e6
const string=(s,max)=>typeof s==='string'&&s.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s)

function validLog(log){
  if(!Array.isArray(log))return false
  const ids=new Set()
  for(const x of log){
    if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).some(k=>!fields.has(k)))return false
    if(typeof x.id!=='string'||!/^e[A-Za-z0-9_-]{1,127}$/.test(x.id)||ids.has(x.id))return false
    ids.add(x.id)
    if(!Number.isSafeInteger(x.t)||x.t<0||x.t>8640000000000000)return false
    if(typeof x.d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x.d)||!Number.isFinite(Date.parse(x.d))||new Date(x.d).toISOString().slice(0,10)!==x.d)return false
    if(!meals.has(x.m)||!string(x.n,2000)||!x.n.trim())return false
    if(!number(x.c)||!number(x.p)||!(x.h===null||number(x.h))||!(x.f===null||number(x.f)))return false
    if(!Number.isFinite(x.s)||x.s<=0||x.s>10000)return false
    if('src' in x&&!string(x.src,2048)||'u' in x&&!string(x.u,250))return false
    for(const k of ['estimated','edited','planned'])if(k in x&&typeof x[k]!=='boolean')return false
  }
  return true
}

// Auth state and log share one private record so pairing, revocation and log
// updates cannot race. The public version tracks only changes to the diary.
function diaryEndpoint(blob,env,now=Date.now){
  return async(req,res)=>{
    res.setHeader('Cache-Control','private, no-store')
    res.setHeader('Vary','Authorization, Origin')
    const fail=status=>res.status(status).json({ok:false})
    if(!key(env.RATIO_OWNER_KEY)||!env.BLOB_READ_WRITE_TOKEN)return fail(503)
    if(req.headers.origin!==undefined&&req.headers.origin!==origin)return fail(403)
    if(!['GET','PUT','POST'].includes(req.method))return fail(405)
    if(req.method!=='GET'&&!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))return fail(415)
    const body=req.body||{}
    const post=req.method==='POST'
    const pairing=post&&body.action==='pair'
    const token=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization||'')?.[1]
    const owner=!!token&&matches(token,hash(env.RATIO_OWNER_KEY))
    if(pairing){
      if(!code(body.code)||!key(body.device))return fail(400)
    }else if(!token)return fail(401)
    if(post&&body.action==='invite'&&!owner)return fail(403)
    if(req.method!=='GET'&&Buffer.byteLength(JSON.stringify(body))>4000000)return fail(413)
    let creating=false
    try{
      const record=await blob.get(path,{access:'private',useCache:false})
      if(record&&(!record.blob?.etag||record.statusCode!==200))return fail(503)
      const state=record?await new Response(record.stream).json():{version:0,log:[]}
      if(!Number.isSafeInteger(state.version)||!validLog(state.log))return fail(503)
      const publicState=()=>({version:state.version,log:state.log})
      if(!owner&&!pairing&&!matches(token,state.device))return fail(401)
      if(req.method==='GET')return res.json(publicState())
      let response
      if(req.method==='PUT'){
        if(!Number.isSafeInteger(body.version)||!validLog(body.log))return fail(400)
        if(body.version!==state.version)return fail(409)
        state.log=body.log
        state.version++
        response=publicState()
      }else if(pairing){
        if(!(state.invite?.expiresAt>now())||!matches(body.code,state.invite.digest))return fail(401)
        state.device=hash(body.device)
        delete state.invite
        response=publicState()
      }else if(body.action==='invite'){
        if(!code(body.code))return fail(400)
        const expiresAt=now()+15*60000
        state.invite={digest:hash(body.code),expiresAt}
        response={ok:true,expiresAt}
      }else if(body.action==='disconnect'){
        delete state.device
        delete state.invite
        response={ok:true}
      }else return fail(400)
      creating=!record
      await blob.put(path,JSON.stringify(state),{
        access:'private',addRandomSuffix:false,contentType:'application/json',
        ...(record?{ifMatch:record.blob.etag}:{allowOverwrite:false})
      })
      return res.json(response)
    }catch(err){
      if((blob.BlobPreconditionFailedError&&err instanceof blob.BlobPreconditionFailedError)||
          (creating&&/already exists|already in use|overwrite/i.test(err?.message||'')))return fail(409)
      return fail(503)
    }
  }
}
module.exports={diaryEndpoint,validLog}

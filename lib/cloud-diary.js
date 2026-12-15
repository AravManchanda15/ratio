const {readForWrite}=require('./blob-record')
const {createHash,timingSafeEqual}=require('node:crypto')

const path='diary/personal-v1.json'
const origin='https://ratioapp-lemon.vercel.app'
const dish=require('../dist/dish.js')
const key=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)
const code=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s)
const hash=s=>createHash('sha256').update(s).digest('hex')
const matches=(s,digest)=>key(digest)&&timingSafeEqual(Buffer.from(hash(s),'hex'),Buffer.from(digest,'hex'))

// Entries follow dist/dish.js: flat totals, or a dish with base, extra and
// adjustments whose totals must equal base plus lines (recomputed on write).
function logProblem(log){
  if(!Array.isArray(log))return 'Log must be a list'
  if(log.length>20000)return 'Too many entries'
  const ids=new Set()
  for(const x of log){
    const e=dish.problem(x)
    if(e)return e
    if(ids.has(x.id))return 'Duplicate id '+x.id
    ids.add(x.id)
  }
  return ''
}
const validLog=log=>!logProblem(log)
// Optional read-only copy of dated goals and day plans, so the MCP server can
// report progress with the app's goalsFor(date). Settings otherwise stay local.
const day=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)
const pos=n=>n==null||Number.isFinite(n)&&n>=0&&n<=1e5
function validGoals(g){
  if(!g||typeof g!=='object'||Array.isArray(g))return false
  if(!Array.isArray(g.goalLog)||g.goalLog.length>500)return false
  if(!g.goalLog.every(x=>x&&day(x.from)&&Object.keys(x).every(k=>['from','goal','cal','low','high'].includes(k))&&['goal','cal','low','high'].every(k=>pos(x[k]))))return false
  const plans=g.plans??{}
  if(typeof plans!=='object'||Array.isArray(plans)||Object.keys(plans).length>3000)return false
  return Object.entries(plans).every(([d,v])=>day(d)&&v&&typeof v==='object'&&Object.keys(v).every(k=>['type','burn','gap','proteinGoal','done'].includes(k))&&
    ['burn','gap','proteinGoal'].every(k=>pos(v[k]))&&(v.type==null||[0,1].includes(v.type))&&(v.done==null||typeof v.done==='boolean'))
}
// Same rules as goalsFor() in dist/data.js.
function goalsFor(goals,d){
  const list=goals?.goalLog||[]
  let g=list[0]||{goal:130,cal:null,low:10,high:15}
  for(const x of list)if(x.from<=d)g=x
  g={goal:g.goal??130,cal:g.cal??null,low:g.low??10,high:g.high??15}
  const plan=goals?.plans?.[d]
  if(!plan)return {...g,dayType:'Regular'}
  return {...g,goal:plan.proteinGoal??g.goal,cal:plan.type===1?plan.burn-plan.gap:g.cal,dayType:plan.type===1?'Cut':'Regular',...(plan.type===1?{maintenance:plan.burn,deficit_goal:plan.gap}:{})}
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
      const record=await readForWrite(blob,path)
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
        if('goals' in body&&!validGoals(body.goals))return fail(400)
        state.log=body.log.map(dish.normalize)
        if(body.goals)state.goals=body.goals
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
module.exports={goalsFor,validGoals,diaryEndpoint,validLog,logProblem,path,hash,key,matches}

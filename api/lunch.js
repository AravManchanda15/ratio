const {randomUUID}=require('node:crypto')
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 let deps
 try{deps=require('../lib/delivery')}catch(e){return res.status(503).json({ok:false,issue:e.code==='MODULE_NOT_FOUND'?'dependencies':'startup'})}
 const {hash,read,write,schedule,notify,remove}=deps
 const fail=code=>res.status(code).json({ok:false})
 if(!process.env.PUSH_PUBLIC||!process.env.PUSH_PRIVATE||!process.env.BLOB_READ_WRITE_TOKEN)return fail(503)
 if(req.method==='GET')return res.json({key:process.env.PUSH_PUBLIC})
 if(req.method!=='POST'||req.headers.origin!=='https://ratioapp-lemon.vercel.app'||!req.headers['content-type']?.startsWith('application/json'))return fail(403)
 const {token,action,sub,days,start,zone,done,events,tone,pause}=req.body||{}
 if(!/^[a-f0-9]{64}$/.test(token)||typeof token!=='string')return fail(400)
 const id=hash(token)
 try{
   if(action==='check'&&token===process.env.LUNCH_CHECK_KEY){
     const version=randomUUID()
     await write(id,{probe:true,version})
     await deps.queue.send('ratio-lunch',{id,version},{delaySeconds:5,retentionSeconds:300})
     return res.json({ok:true})
   }
   if(action==='result'&&token===process.env.LUNCH_CHECK_KEY){
     const record=await read(id)
     if(!record?.received)return fail(409)
     await remove(id)
     return res.json({ok:true})
   }
   if(action==='off'){await remove(id);return res.json({ok:true})}
   if(action==='test'){
     const plan=await read(id)
     if(!plan?.sub)return fail(404)
     await notify(plan.sub,'Test received. Push notifications are working.',4)
     return res.json({ok:true})
   }
   if(typeof done!=='string'||(done&&!/^\d{4}-\d{2}-\d{2}(?::[0-5]{1,6})?$/.test(done)))return fail(400)
   if(action==='sync'){
     const plan=await read(id)
     if(!plan)return fail(404)
     if(plan.done!==done)await write(id,{...plan,done})
     return res.json({ok:true})
   }
   if(action!=='on'||!Array.isArray(days)||!days.length||days.length>7||!days.every(n=>Number.isInteger(n)&&n>=0&&n<7)||!Number.isInteger(start)||start<0||start>(events?1439:1339)||typeof zone!=='string'||zone.length>80)return fail(400)
   if(typeof sub?.endpoint!=='string'||sub.endpoint.length>2048||!/^https:\/\/(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com)\/[A-Za-z0-9_:/.-]+$/.test(sub.endpoint)||!sub.keys||!/^[-\w]{87}$/.test(sub.keys.p256dh)||!/^[-\w]{22}$/.test(sub.keys.auth))return fail(400)
   new Intl.DateTimeFormat('en',{timeZone:zone})
   const plan={sub:{endpoint:sub.endpoint,keys:{auth:sub.keys.auth,p256dh:sub.keys.p256dh}},days,start,zone,done,version:randomUUID()}
   if(events!==undefined){
     if(!require('../lib/lunch').validEvents(events)||!['rising','gentle','private'].includes(tone)||typeof pause!=='string'||pause&&!/^\d{4}-\d{2}-\d{2}$/.test(pause))return fail(400)
     plan.events=events.map(({at,kind,stage,last})=>({at,kind,stage,last:!!last}))
     plan.tone=tone
     plan.pause=pause
   }
   if(!req.body.update)await notify(plan.sub,'Reminders enabled. Tap to open Ratio.',4)
   await schedule(id,plan)
   await write(id,plan)
   return res.json({ok:true})
 }catch{return fail(502)}
}

const {queue,read,write,schedule,notify,remove}=require('../lib/delivery')
const {due,message}=require('../lib/lunch')
module.exports=queue.handleNodeCallback(async job=>{
 if(!/^[a-f0-9]{64}$/.test(job.id))return
 const plan=await read(job.id)
 if(!plan||plan.version!==job.version)return
 if(plan.probe){await write(job.id,{...plan,received:true});return}
 await schedule(job.id,plan)
 if(!due(plan,job))return
 try{await notify(plan.sub,message(plan,job.index),plan.events?.[job.index].kind)}
 catch(err){
   if([404,410].includes(err.statusCode))return remove(job.id)
   throw Error('Push delivery unavailable')
 }
})

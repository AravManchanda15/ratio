const {get,put,del}=require('@vercel/blob')
const {QueueClient}=require('@vercel/queue')
const {createHash}=require('node:crypto')
const webpush=require('web-push')
const {next}=require('./lunch')
const queue=new QueueClient({region:'iad1'})
const hash=s=>createHash('sha256').update(s).digest('hex')
const path=id=>'lunch/'+id+'.json'
async function read(id){
 const r=await get(path(id),{access:'private',useCache:false})
 return r?new Response(r.stream).json():null
}
async function write(id,data){
 await put(path(id),JSON.stringify(data),{access:'private',addRandomSuffix:false,allowOverwrite:true,contentType:'application/json'})
}
async function schedule(id,plan){
 const job=next(plan)
 await queue.send('ratio-lunch',{id,version:plan.version,...job},{delaySeconds:Math.ceil((job.at-Date.now())/1000),retentionSeconds:172800,idempotencyKey:hash(id+plan.version+job.at)})
}
function notify(sub,body,kind=1){
 return webpush.sendNotification(sub,JSON.stringify({body,kind}),{TTL:480,urgency:'normal',topic:'ratio-'+kind,vapidDetails:{subject:'https://ratioapp-lemon.vercel.app/',publicKey:process.env.PUSH_PUBLIC,privateKey:process.env.PUSH_PRIVATE}})
}
module.exports={hash,queue,read,write,schedule,notify,remove:id=>del(path(id))}

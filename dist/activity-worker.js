// Only return selected daily totals. Never send archive contents across the network.
function extractActivity(){
 const sources=new Map()
 let tail=''
 function add(source,date,key,n){
   if(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(n)||n<0)return
   if(!sources.has(source))sources.set(source,{})
   const days=sources.get(source)
   days[date]??={}
   days[date][key]=(days[date][key]||0)+n
 }
 function xml(text){
   const lines=(tail+text).split(/\r?\n/)
   tail=lines.pop().slice(-4096)
   for(const line of lines){
     if(!line.includes('<Record ')||!line.includes('HKQuantityTypeIdentifier'))continue
     const key=line.includes('IdentifierStepCount"')?'steps':line.includes('IdentifierActiveEnergyBurned"')?'active_kcal':line.includes('IdentifierDistanceWalkingRunning"')?'distance_m':null
     if(!key)continue
     const fields=Object.fromEntries([...line.matchAll(/ (\w+)="([^"]*)"/g)].map(m=>[m[1],m[2]]))
     const source=fields.sourceName
     if(!source||!fields.startDate||!fields.value)continue
     const factors={steps:{count:1},active_kcal:{kcal:1,kJ:1/4.184,Cal:1},distance_m:{km:1000,m:1,mi:1609.344}}
     add(source,fields.startDate.slice(0,10),key,Number(fields.value)*factors[key][fields.unit])
   }
 }
 function json(text){
   const obj=JSON.parse(text)
   const rows=obj.data?.summaries??obj.summaries??obj
   if(!Array.isArray(rows))throw Error()
   for(const row of rows){
     for(const key of ['steps','distance_m','active_kcal','active_minutes']){
       if(typeof row[key]==='number')add('Mi Fitness',row.date,key,row[key])
     }
   }
 }
 function result(){
   const arr=[...sources].map(([source,days])=>({source,days}))
   return arr.sort((a,b)=>Number(/mi fitness|xiaomi|小米/i.test(b.source))-Number(/mi fitness|xiaomi|小米/i.test(a.source)))
 }
 return {xml,json,result}
}
async function parseActivity(file,report){
 const reader=extractActivity()
 if(/\.json$/i.test(file.name)){
   if(file.size>5000000)throw Error()
   reader.json(await file.text())
 }else{
   const decoder=new TextDecoder()
   let zip,failed=false
   if(/\.zip$/i.test(file.name)){
     zip=new fflate.Unzip(entry=>{
       if(!/(^|\/)export\.xml$/i.test(entry.name))return
       entry.ondata=(err,bytes,final)=>{
         if(err){failed=true;return}
         reader.xml(decoder.decode(bytes,{stream:!final}))
       }
       entry.start()
     })
     zip.register(fflate.UnzipInflate)
   }
   const size=131072
   for(let i=0;i<file.size;i+=size){
     const bytes=new Uint8Array(await file.slice(i,i+size).arrayBuffer())
     const last=i+size>=file.size
     if(zip)zip.push(bytes,last)
     else reader.xml(decoder.decode(bytes,{stream:!last}))
     if(failed)throw Error()
     if(i%(size*16)===0)report(Math.floor(i/file.size*100))
   }
   reader.xml('\n')
 }
 return reader.result()
}
if(typeof module!=='undefined')module.exports={extractActivity,parseActivity}
else{
 importScripts('fflate.js')
 self.onmessage=async e=>{
   try{self.postMessage({sources:await parseActivity(e.data,progress=>self.postMessage({progress}))})}
   catch{self.postMessage({error:true})}
 }
}

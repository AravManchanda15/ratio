const offsets=[0,40,65,85,100]
const messages=['Lunch check-in. Tap to log it.','Still need to log lunch? A quick entry works.','Your lunch log is still open. Add it now.','Last two reminders. Take a moment to log lunch.','Final lunch reminder today. Tap to finish your log.']
function clock(zone,ms){
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(ms)
  const f=Object.fromEntries(parts.map(p=>[p.type,p.value]))
  return {date:f.year+'-'+f.month+'-'+f.day,minutes:Number(f.hour)*60+Number(f.minute)}
}
function next(plan,now=Date.now()){
  const t=clock(plan.zone,now)
  const slots=plan.events?.map(e=>e.at)||offsets.map(n=>plan.start+n)
  const index=slots.findIndex(n=>n>t.minutes)
  const local=Date.parse(t.date+'T00:00:00Z')+60000*(index<0?1440+slots[0]:slots[index])
  let at=local
  for(let i=0;i<3;i++){
    const c=clock(plan.zone,at)
    at+=local-Date.parse(c.date+'T00:00:00Z')-c.minutes*60000
  }
  return {at:Math.max(at,now+1000),index:Math.max(index,0)}
}
function due(plan,job,now=Date.now()){
  const t=clock(plan.zone,now)
  const event=plan.events?.[job.index]
  if(event&&(plan.pause===t.date||plan.done?.startsWith(t.date+':')&&plan.done.split(':')[1].includes(String(event.kind))))return false
  return now>=job.at-1000&&now-job.at<10*60000&&plan.done!==t.date&&plan.days.includes(new Date(t.date).getUTCDay())
}
function message(plan,index){
 const event=plan.events?.[index]
 if(!event)return messages[index]
 if(plan.tone==='private')return 'You have a reminder.'
 if(event.kind!==1)return ['Log breakfast',null,'Log dinner','Log a snack','Review your diary','Play Franchise'][event.kind]
 if(plan.tone==='gentle')return 'Lunch check-in whenever you’re ready.'
 return event.last&&event.stage>0?messages[4]:messages[event.stage]
}
function validEvents(events){
 return Array.isArray(events)&&events.length>0&&events.length<=10&&events.every((e,i)=>
   e&&Number.isInteger(e.at)&&e.at>=0&&e.at<1440&&(!i||events[i-1].at<e.at)&&
   Number.isInteger(e.kind)&&e.kind>=0&&e.kind<=5&&Number.isInteger(e.stage)&&e.stage>=0&&e.stage<=4)
}
module.exports={next,due,messages,message,validEvents}

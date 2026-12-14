const offsets=[0,40,65,85,100]
const messages=['Lunch check-in. Tap to log it.','Still need to log lunch? A quick entry works.','Your lunch log is still open. Add it now.','Last two reminders. Take a moment to log lunch.','Final lunch reminder today. Tap to finish your log.']
function clock(zone,ms){
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(ms)
  const f=Object.fromEntries(parts.map(p=>[p.type,p.value]))
  return {date:f.year+'-'+f.month+'-'+f.day,minutes:Number(f.hour)*60+Number(f.minute)}
}
function next(plan,now=Date.now()){
  const t=clock(plan.zone,now)
  const index=offsets.findIndex(n=>plan.start+n>t.minutes)
  const local=Date.parse(t.date+'T00:00:00Z')+60000*(plan.start+(index<0?1440:offsets[index]))
  let at=local
  for(let i=0;i<3;i++){
    const c=clock(plan.zone,at)
    at+=local-Date.parse(c.date+'T00:00:00Z')-c.minutes*60000
  }
  return {at:Math.max(at,now+1000),index:Math.max(index,0)}
}
function due(plan,job,now=Date.now()){
  const t=clock(plan.zone,now)
  return now>=job.at-1000&&now-job.at<10*60000&&plan.done!==t.date&&plan.days.includes(new Date(t.date).getUTCDay())
}
module.exports={next,due,messages}

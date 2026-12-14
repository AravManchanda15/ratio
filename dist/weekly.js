// Day marks have no game value. A skipped date keeps the diary streak
// without claiming a zero-calorie day in the weekly numbers.
function dayActions(a){
  const count=loggingStreak(S,date()),mark=S.dayMarks?.[day],planned=a.filter(x=>x.planned).length
  const label=planned?'Mark '+planned+' planned as eaten':mark==='complete'&&a.length?'Reopen day':!a.length&&mark==='skip'?'Resume tracking':a.length?'Day complete':'Fasting / not tracking'
  if(day>date())return a.length?'<p>Planned meals count toward perks once marked eaten on the day.</p>':''
  return '<div class="dayActions"><small><strong>'+count+'</strong> day streak</small>'+B(label,'markDay()','textButton')+'</div>'
}
function markDay(){
  if(day>date())return
  const a=list(day),planned=a.filter(x=>x.planned),mark=a.length?'complete':'skip'
  const reopen=S.dayMarks?.[day]===mark
  if(!change(()=>{
    S.dayMarks??={}
    if(planned.length){
      for(const x of planned){delete x.planned;x.t=Date.now()}
      delete S.dayMarks[day]
    }else if(reopen)delete S.dayMarks[day]
    else S.dayMarks[day]=mark
  },planned.length?'Marked as eaten':reopen?'Tracking resumed':a.length?'Day complete':'Not tracking · streak kept'))return
}
function weeklyRecap(){
  if(day!==date()||new Date(day+'T12:00').getDay()!==1)return ''
  const full=Array.from({length:7},(_,i)=>dayStats(shiftDate(day,i-7))).filter(s=>s.entries.length&&!s.partial)
  if(!full.length)return ''
  const [c,p]=total(full.flatMap(x=>x.entries)),hits=full.filter(x=>x.hit).length
  const cuts=full.filter(x=>planFor(x.d).type===1)
  const gap=cuts.reduce((s,x)=>s+planFor(x.d).burn-x.t[0],0)
  const stat=(label,value)=>'<div><small>'+label+'</small><strong>'+value+'</strong></div>'
  return '<section class="weeklyRecap"><header><strong>Last week</strong><small>'+full.length+' of 7 days complete</small></header><div>'+
    stat('Avg protein',fmt(p/full.length)+'g')+stat('Goal hits',hits+' / '+full.length)+
    stat('Combined CTP',p?ctp(c,p,goalsFor(day)):'No protein')+
    stat('Cut '+(gap<0?'surplus':'deficit'),cuts.length?fmt(Math.abs(gap))+' kcal':'—')+'</div></section>'
}

// Legacy entries without a timestamp predate v2. Never infer a meal was
// eaten from a scheduled copy, even once the calendar reaches its date.
function onTimeFood(x){
  if(!x||x.planned||!/^\d{4}-\d{2}-\d{2}$/.test(x.d))return false
  if(x.t==null)return true
  return Number.isFinite(x.t)&&x.t<=+new Date(x.d+'T23:59:59.999')&&x.t>=+new Date(x.d+'T00:00:00')
}
function loggingStreak(diary,today,game=false){
  const dates=new Set((diary.log||[]).filter(x=>game?onTimeFood(x):x&&!x.planned).map(x=>x.d))
  if(!game)for(const [d,mark] of Object.entries(diary.dayMarks||{}))if(mark==='skip')dates.add(d)
  const cursor=new Date(today+'T12:00:00')
  let n=0
  for(let i=0;i<=dates.size;i++){
    const d=new Date(+cursor-cursor.getTimezoneOffset()*60000).toISOString().slice(0,10)
    if(dates.has(d))n++
    else if(i||game)break
    cursor.setDate(cursor.getDate()-1)
  }
  return n
}
// Read once per kickoff. The game owns the resulting flags until the next drive.
function getPerks(practice=true){
  let diary={},error=false
  if(!practice){
    try{
      diary=JSON.parse(localStorage.getItem('ratio')||'{"log":[]}')
      if(!Array.isArray(diary?.log))throw Error()
    }catch{
      diary={}
      error=true
    }
  }
  const now=new Date()
  const today=new Date(+now-now.getTimezoneOffset()*60000).toISOString().slice(0,10)
  const plan=diary.plans?.[today]||{}
  const mode=plan.type===1?1:0
  // Drive also runs without the diary scripts, including before a migrated diary is saved.
  const history=Array.isArray(diary.goalLog)?diary.goalLog:[]
  const dated=history.filter(g=>g?.from<=today).sort((a,b)=>a.from.localeCompare(b.from)).at(-1)||diary
  const positive=n=>Number.isFinite(n)&&n>0
  let calories=0,protein=0,entries=0
  for(const entry of diary.log||[]){
    if(entry?.d!==today||!onTimeFood(entry)||!positive(entry.s)||!Number.isFinite(entry.c)||!Number.isFinite(entry.p)||entry.c<0||entry.p<0)continue
    calories+=entry.c*entry.s
    protein+=entry.p*entry.s
    entries++
  }
  const override=plan.proteinGoal??(plan.type===2?plan.pack??diary.packGoal:null)
  const goal=positive(override)?override:positive(dated.goal)?dated.goal:130
  const target=mode===1?plan.burn-plan.gap:dated.cal
  const byCalories=positive(target)
  const cutoff=positive(dated.low)?dated.low:10
  const ratio=protein>0?calories/protein:null
  const preview=practice||entries>0
  const audible=practice||protein>=goal
  const half=practice||(byCalories?preview&&Math.abs(calories-target)<=target*0.05:
    audible&&ratio!==null&&ratio<=cutoff)
  const count=Number(preview)+Number(audible)+Number(half)
  const fmt=n=>Number(n.toFixed(2))
  const progress=byCalories?fmt(calories)+' of '+fmt(target)+' kcal · within 5%':
    (ratio===null?'No protein':ratio>cutoff&&fmt(ratio)<=cutoff?'CTP above '+cutoff:'CTP '+fmt(ratio))+' · hit protein goal and CTP ≤ '+cutoff
  const row=(title,active,usage,status)=>'<p class="row"><span><strong>'+title+'</strong><br>'+usage+
    (practice?'':'<br>'+status)+'</span><small '+(active?'style="color:var(--a)">Ready':'>Locked')+'</small></p>'
  const html='<section><div class="row"><strong>'+count+' / 3 perks</strong><small>'+
    (practice?'Practice':['Regular','Cut'][mode]+' today')+'</small></div>'+
    (error?'<p>Diary unavailable. Try practice or reload.</p>':'')+
    row('Topic preview',preview,'See topics before each snap',entries?'Food logged today':'Log a food today')+
    row('Audible',audible,'Swap one question',fmt(protein)+' / '+goal+' g protein')+
    row('50/50',half,'Remove two wrong answers once',progress)+
    '<small>'+(practice?'All perks reset each drive. Practice skips your diary.':'Perks reset at kickoff using today’s diary on this device.')+'</small></section>'
  return {preview,audible,half,html,days:loggingStreak(diary,today,true)}
}

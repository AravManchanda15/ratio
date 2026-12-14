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
    if(entry?.d!==today||!positive(entry.s)||!Number.isFinite(entry.c)||!Number.isFinite(entry.p)||entry.c<0||entry.p<0)continue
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
  return {preview,audible,half,html}
}

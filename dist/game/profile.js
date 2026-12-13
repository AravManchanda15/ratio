// Player profile for The Drive: accuracy, cards, staff, daily results. Stored only under ratio.drive.v1.
// The diary key `ratio` is never read or written here.
var Profile=(()=>{
 const KEY='ratio.drive.v1',ERAS=[[2010,2014],[2015,2019],[2020,2025]]
 const blank=()=>({v:1,stats:{f:{},era:{},team:{},play:{}},streak:0,best:0,games:{W:0,L:0,T:0},td:0,picks:0,sacks:0,stops:0,deepOk:0,runOk:0,
  cards:{},hand:[],staff:{oc:'balanced',dc:'base'},daily:{},film:[],lean:null,answered:0})
 let p=null,blocked=false
 function load(){
  if(p)return p
  try{
   const raw=localStorage.getItem(KEY)
   p=Object.assign(blank(),raw?JSON.parse(raw):{})
   if(typeof p.stats!=='object'||!p.stats.f)p.stats=blank().stats
  }catch{p=blank();blocked=true}
  return p
 }
 function save(){
  if(blocked)return false
  try{localStorage.setItem(KEY,JSON.stringify(p));return true}catch{blocked=true;return false}
 }
 const bump=(o,k,ok)=>{const r=o[k]||(o[k]=[0,0]);r[0]++;if(ok)r[1]++}
 const era=y=>{const i=ERAS.findIndex(([a,b])=>y>=a&&y<=b);return i<0?null:ERAS[i].join('–')}
 // Record one answer. Returns an awarded card (player index) or null.
 function record(q,g,ctx={},roll=Math.random){
  load()
  const ok=!!g.ok
  bump(p.stats.f,q.f,ok)
  if(q.year&&era(q.year))bump(p.stats.era,era(q.year),ok)
  if(q.team)for(const t of String(q.team).split('/'))bump(p.stats.team,t,ok)
  if(ctx.play)bump(p.stats.play,ctx.play,ok)
  p.answered++
  p.streak=ok?p.streak+1:0
  p.best=Math.max(p.best,p.streak)
  if(ok&&ctx.play==='deep')p.deepOk++
  if(ok&&ctx.play==='run')p.runOk++
  if(!ok&&!g.partial){
   p.film.unshift({q:q.q,tag:q.tag,a:Q.answerText(q),why:q.why,f:q.f})
   p.film=p.film.slice(0,30)
  }
  let card=null
  if(ok&&q.card!=null&&!ctx.noCards&&(q.f==='who'||roll()<.35)){
   const c=p.cards[q.card]||(p.cards[q.card]={n:0})
   c.n++;card={p:q.card,n:c.n,lvl:level(c.n),up:c.n===2||c.n===5}
  }
  save()
  return card
 }
 const level=n=>n>=5?3:n>=2?2:1
 function recordGame(s,kind){
  load()
  const r=s.result
  if(r)p.games[r.outcome]++
  for(const l of s.log){
   if(l.k==='dblitz'&&l.ok)p.sacks++
   if(l.k&&l.k[0]==='d'&&l.ok)p.stops++
   if(l.to==='int'&&l.k[0]==='d')p.picks++
  }
  p.td+=s.drives.filter(d=>d.poss==='us'&&d.why==='score').length
  save()
 }
 function cardList(){
  load()
  return Object.entries(p.cards).map(([k,c])=>{const pl=Q.player(+k),b=Q.best(+k);return {p:+k,name:pl.name,fam:pl.fam,pos:pl.pos,lvl:level(c.n),n:c.n,line:b?b.y+' '+b.t+' · '+Q.line(b):''}})
   .sort((a,b)=>b.lvl-a.lvl||b.n-a.n||a.name.localeCompare(b.name))
 }
 function hand(){
  load()
  p.hand=p.hand.filter(k=>p.cards[k]).slice(0,3)
  return p.hand.map(k=>{const pl=Q.player(k);return {p:k,name:pl.name,fam:pl.fam,lvl:level(p.cards[k].n)}})
 }
 function toggleHand(k){
  load()
  const i=p.hand.indexOf(k)
  if(i>=0)p.hand.splice(i,1)
  else if(p.cards[k]){p.hand.push(k);if(p.hand.length>3)p.hand.shift()}
  save()
 }
 const UNLOCK={
  oc:{balanced:['Default',()=>true],air:['15 correct deep shots',()=>p.deepOk>=15],ground:['25 correct runs',()=>p.runOk>=25],
   clock:['Win 5 games',()=>p.games.W>=5],west:['Collect 12 cards',()=>Object.keys(p.cards).length>=12]},
  dc:{base:['Default',()=>true],blitz:['5 sacks on defense',()=>p.sacks>=5],film:['Play 3 daily drives',()=>Object.keys(p.daily).length>=3],
   bend:['20 defensive stops',()=>p.stops>=20]}
 }
 function staffStatus(side){
  load()
  return Object.entries(UNLOCK[side]).map(([k,[need,test]])=>({k,need,open:test(),on:p.staff[side]===k}))
 }
 function setStaff(side,k){
  load()
  if(UNLOCK[side][k]?.[1]()){p.staff[side]=k;save()}
 }
 function staff(){
  load()
  const out={}
  for(const side of ['oc','dc'])out[side]=UNLOCK[side][p.staff[side]]?.[1]()?p.staff[side]:Object.keys(UNLOCK[side])[0]
  return out
 }
 const rate=r=>r&&r[0]?r[1]/r[0]:null
 function playRate(k){load();return rate(p.stats.play[k])}
 // Daily drive: one counted attempt per local date.
 function daily(date){load();return p.daily[date]||null}
 function saveDaily(date,entry){load();if(!p.daily[date]){p.daily[date]=entry;save()}}
 function dailyStreak(today){
  load()
  let n=0,d=new Date(today+'T12:00:00')
  const key=()=>new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)
  while(p.daily[key()]){n++;d.setDate(d.getDate()-1)}
  return n
 }
 function setLean(t){load();p.lean=t||null;save()}
 return {load,save,record,recordGame,cardList,hand,toggleHand,staffStatus,setStaff,staff,playRate,daily,saveDaily,dailyStreak,setLean,level,
  get data(){return load()},ERAS,reset(){p=null;blocked=false}}
})()

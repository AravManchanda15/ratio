const $=s=>document.querySelector(s),D=$('dialog'),V=k=>{const el=$('#'+k),v=el.value.trim();return el.hasAttribute('data-num')?decimal(v):v},esc=t=>String(t??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),B=(t,f,c='')=>'<button type=button class="'+c+'" onclick="'+f+'">'+t+'</button>',F=(k,l,v='',t='number',a='')=>'<label>'+l+'<input id="'+k+'" type="'+(t==='number'?'text':t)+'" value="'+esc(v)+'" '+(t==='number'?'data-num min=0 inputmode=decimal autocomplete=off ':'')+a+'></label>',date=(i=0)=>{let d=new Date;d.setDate(d.getDate()+i);return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)},fmt=n=>n==null||!Number.isFinite(+n)?'':String(Math.round(n)+0),exact=n=>n==null?'':String(+(+n).toFixed(2)),meals=['Breakfast','Lunch','Dinner','Snacks'],meal=()=>{const h=new Date().getHours();return h<3?'Snacks':h<11?'Breakfast':h<16?'Lunch':h<23?'Dinner':'Snacks'},keys=['c','p','h','f'],labels=['Calories','Protein','Carbs','Fat'],total=a=>keys.map(k=>a.some(x=>x[k]==null)?null:a.reduce((n,x)=>n+x[k]*x.s,0)),list=d=>S.log.filter(x=>x.d===d),ctp=(c,p,g=goalsFor(day))=>!p?'no protein':'<span class="tone '+tone(c/p,g)+'" title="'+{good:'Good',ok:'OK',high:'High'}[tone(c/p,g)]+' CTP" style="color:'+(c/p<=g.low?'#92efb9':c/p<=g.high?'#ffd275':'#ff8888')+'">'+ctpText(c/p,g)+'</span>',tone=(r,g=goalsFor(day))=>r<=g.low?'good':r<=g.high?'ok':'high',pick=(k,a,v,f='')=>'<select id='+k+' onchange="'+f+'">'+a.map(t=>'<option '+(t===v?'selected':'')+'>'+t+'</option>').join('')+'</select>'
let targetMeal=null,targetDay=null
// Number fields are text inputs with a decimal keypad, so "1,5" and "1 200" work and
// no browser-specific number parsing applies. "1,200" (thousands) reads as 1200.
function decimal(v){
  v=String(v).trim().replace(/\s+/g,'')
  if(/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(v))return v.replaceAll(',','')
  return v.replace(',','.')
}
function validNumbers(root){
  let ok=true
  for(const el of root.querySelectorAll('[data-num]')){
    if(el.disabled)continue
    const v=decimal(el.value),min=el.getAttribute('min'),max=el.getAttribute('max')
    let msg=''
    if(v!==''&&(!/^-?(\d+\.?\d*|\.\d+)$/.test(v)))msg='Enter a number.'
    else if(v!==''&&min!=null&&+v<+min)msg=+min>0?'Enter a number greater than zero.':'Enter a number of at least '+min+'.'
    else if(v!==''&&max!=null&&+v>+max)msg='Enter a number up to '+max+'.'
    el.setCustomValidity(msg)
    if(msg)ok=false
  }
  return ok
}
// Forms never submit natively: sandboxed hosts without allow-forms block submission
// before any event fires. Buttons are type=button and check validity themselves.
function ready(root){
  root=typeof root==='string'?$('#'+root):root
  if(!root)return false
  const ok=validNumbers(root)
  for(const el of root.querySelectorAll('input,select,textarea'))if(!el.checkValidity()){el.closest('details')?.setAttribute('open','');el.reportValidity?.();return false}
  return ok
}
document.addEventListener('input',e=>{if(e.target.hasAttribute?.('data-num'))e.target.setCustomValidity('')},true)
document.addEventListener('keydown',e=>{
  const form=e.target.closest?.('form[data-enter]')
  if(e.key!=='Enter'||!form||e.isComposing||!e.target.matches('input:not([type=checkbox]):not([type=radio]):not([type=file])'))return
  e.preventDefault()
  const target=form.dataset.enter&&document.querySelector(form.dataset.enter)
  if(target)target.click();else e.target.blur()
})
let S=defaults(),day=date(),page=0,pool=[],prev,timer,span=7,metric=1
let lastRead=null, blocked=false, dirty=false, lastDay=date()
// Storage format. v2 adds entry ids (id, t), slim entry snapshots and goal history.
// Older shapes are migrated on load; nothing is dropped except values that cannot be numbers.
const STORE='ratio',VERSION=2,FULL_WARN=2.4e6
const uid=p=>p+Date.now().toString(36).slice(-5)+Math.random().toString(36).slice(2,8)
// Legacy entries get ids derived from position and content, so every tab (and the
// merge base) assigns the same ids until the first save stores them.
const hashId=(p,i,x)=>{let h=5381;for(const ch of JSON.stringify(x))h=(h*33^ch.charCodeAt(0))>>>0;return p+'0'+i.toString(36)+h.toString(36)}
const isDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)
const numOrNull=v=>v==null||v===''||typeof v==='boolean'||!Number.isFinite(+v)?null:+v
const usdaUrl=id=>'https://fdc.nal.usda.gov/food-details/'+id+'/nutrients'
const stdMeasures=[['100 g',100],['Grams',1],['Ounces',28.3495]]
function mealName(m){
  const t=String(m??'').trim().toLowerCase()
  return meals.find(x=>x.toLowerCase()===t)||'Snacks'
}
function cleanFood(x){
  const y={...x}
  y.s=+y.s>0&&Number.isFinite(+y.s)?+y.s:1
  for(const k of keys)if(k in y)y[k]=numOrNull(y[k])
  return y
}
// Tolerant loader: only a log (or saved) array is needed. Entries keep unknown fields.
function migrate(stored){
  if(!stored||typeof stored!=='object'||Array.isArray(stored))throw Error('Not a diary')
  if(stored.log!=null&&!Array.isArray(stored.log))throw Error('Log is not a list')
  const out={...stored},lost=Array.isArray(stored.lost)?stored.lost.slice():[]
  out.dayMarks=Object.fromEntries(Object.entries(stored.dayMarks||{}).filter(([d,v])=>isDay(d)&&['skip','complete'].includes(v)))
  out.log=[]
  for(const [i,x] of (stored.log||[]).entries()){
    if(!x||typeof x!=='object'||!isDay(x.d)){if(x!=null)lost.push(x);continue}
    const y=cleanFood(x)
    y.m=mealName(x.m)
    if(y.d>date()||Number.isFinite(y.t)&&y.t>0&&y.t<+new Date(y.d+'T00:00:00'))y.planned=true
    if(typeof y.id!=='string'||!y.id)y.id=hashId('e',i,x)
    out.log.push(y)
  }
  out.saved=(Array.isArray(stored.saved)?stored.saved:[]).filter(x=>x&&typeof x==='object').map((x,i)=>{
    const y=cleanFood(x)
    if(y.type==='meal'&&Array.isArray(y.items)){
      y.items=y.items.filter(item=>item&&typeof item==='object').map(cleanFood)
      if(y.items.length){
        y.u='meal'
        const sums=total(y.items)
        keys.forEach((k,j)=>{y[k]=sums[j]})
      }
    }
    if(typeof y.id!=='string'||!y.id)y.id=hashId('s',i,x)
    return y
  })
  if(lost.length)out.lost=lost;else delete out.lost
  out.weights=Object.fromEntries(Object.entries(out.weights||{}).filter(([d,v])=>isDay(d)&&Number.isFinite(v)&&v>0))
  out.weightUnit=out.weightUnit==='kg'?'kg':'lb'
  out.goalLog=goalHistory(out)
  if(out.plans!=null&&(typeof out.plans!=='object'||Array.isArray(out.plans)))out.plans={}
  if(out.plans){
    out.plans={...out.plans}
    for(const [d,old] of Object.entries(out.plans)){
      if(!old||typeof old!=='object')continue
      // Legacy plans can still have a dormant pack value after a switch to Cut.
      const {pack,proteinGoal,...plan}=old
      const goal=numOrNull(proteinGoal)??(old.type===2?numOrNull(pack)??numOrNull(out.packGoal):null)
      if(old.type===2)plan.type=0
      if(goal>0)plan.proteinGoal=goal
      out.plans[d]=plan
    }
  }
  delete out.packGoal
  for(const k of ['goal','low','high'])if(!(+out[k]>0))delete out[k]
  if(out.cal!=null&&!(+out.cal>0))out.cal=null
  return out
}
// Goals are dated like Cut plans: a change applies from today on and past
// days keep the goals they had. S.goal, S.cal, S.low and S.high mirror the latest
// entry so older readers (perks.js) keep working.
const goalFields=['goal','cal','low','high']
function goalHistory(s){
  const fallback=defaults(),pick=g=>({from:g.from,goal:+g.goal>0?+g.goal:fallback.goal,cal:+g.cal>0?+g.cal:null,low:+g.low>0?+g.low:fallback.low,high:+g.high>0?+g.high:fallback.high})
  const list=Array.isArray(s.goalLog)?s.goalLog.filter(g=>g&&isDay(g.from)).map(pick):[]
  if(!list.length)list.push(pick({from:'0000-01-01',goal:s.goal,cal:s.cal,low:s.low,high:s.high}))
  return list.sort((a,b)=>a.from<b.from?-1:a.from>b.from?1:0)
}
// A plan overrides the dated defaults for one date only.
function goalsFor(d){
  const g=baseGoalsFor(d),plan=S.plans?.[d]
  if(!plan)return g
  return {...g,goal:plan.proteinGoal??g.goal,cal:plan.type===1?plan.burn-plan.gap:g.cal}
}
function baseGoalsFor(d){
  const list=S.goalLog
  if(!Array.isArray(list)||!list.length)return {goal:S.goal,cal:S.cal,low:S.low,high:S.high}
  let g=list[0]
  for(const x of list)if(x.from<=d)g=x
  return g
}
function setGoals(values,from=date()){
  S.goalLog=goalHistory(S).filter(g=>g.from!==from)
  S.goalLog.push({from,...values})
  S.goalLog.sort((a,b)=>a.from<b.from?-1:1)
  const g=baseGoalsFor('9999-12-31')
  for(const k of goalFields)S[k]=g[k]
}
// Entry snapshots keep exact nutrition, servings, source label and extras. Bulky
// reference data (measure lists, URLs, search terms) is rebuilt by hydrate() when needed.
function menuSource(x){
  if(typeof catalog==='undefined'||!x.brand||!x.title)return null
  return catalog.find(y=>y.brand===x.brand&&y.title===x.title)?.src??null
}
function slim(x){
  if(x.fdc&&Array.isArray(x.measures)){
    const m=x.measures[x.measure??0]
    if(m&&measureText(m)===x.u)x.um=[m[0],m[1]]
    if(x.um){delete x.measures;delete x.measure}
  }
  if(x.fdc&&x.src===usdaUrl(x.fdc))delete x.src
  else if(!x.fdc&&x.src&&x.src===menuSource(x))delete x.src
  delete x.terms
  delete x.request
  if(x.archive===false)delete x.archive
  if(x.extra&&typeof portion==='function'){
    const ref=portion(x.extra.id)
    if(ref&&x.extra.source===ref.source)delete x.extra.source
    if(ref&&JSON.stringify(x.extra.per100)===JSON.stringify(ref.per100))delete x.extra.per100
  }
  return x
}
function hydrate(x){
  if(!x||typeof x!=='object')return x
  const y={...x}
  if(y.fdc&&!y.measures&&Array.isArray(y.um)){
    y.measures=[y.um,...stdMeasures.filter(([l])=>l!==y.um[0])]
    y.measure=0
  }
  if(y.fdc&&!y.src)y.src=usdaUrl(y.fdc)
  if(!y.fdc&&!y.src&&y.brand&&y.title)y.src=menuSource(y)||undefined
  if(y.extra&&typeof portion==='function'){
    const ref=portion(y.extra.id)
    y.extra={...y.extra}
    if(!y.extra.source)y.extra.source=ref?.source||''
    if(!y.extra.per100&&ref?.per100)y.extra.per100=ref.per100
  }
  return y
}
// Give every entry a unique id. A copied entry (transfer, recents) gets a new id and time.
function prepare(){
  const ids=new Set()
  for(const [list,p] of [[S.log,'e'],[S.saved,'s']])for(const x of list){
    if(p==='e')slim(x)
    if(typeof x.id!=='string'||x.id[0]!==p||ids.has(x.id)){x.id=uid(p);if(p==='e')x.t=Date.now()}
    if(p==='e'){
      if(x.d>date())x.planned=true
      if(S.dayMarks?.[x.d]==='skip')delete S.dayMarks[x.d]
    }
    ids.add(x.id)
  }
  S.v=VERSION
}
// Three-way merge of another tab's write. Lists merge by id; other settings take
// the side that changed. Returns the number of entries both sides edited.
function merge(base,mine,theirs){
  const out={...theirs},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
  let conflicts=0
  for(const k of new Set([...Object.keys(mine),...Object.keys(base)])){
    if(k==='log'||k==='saved')continue
    if(['plans','weights','activity','dayMarks'].includes(k)&&mine[k]&&typeof mine[k]==='object'){
      const plans={...(theirs[k]||{})}
      for(const d of new Set([...Object.keys(mine[k]),...Object.keys(base[k]||{})]))
        if(!same(mine[k][d],base[k]?.[d])){if(mine[k][d]===undefined)delete plans[d];else plans[d]=mine[k][d]}
      out[k]=plans
    }else if(!same(mine[k],base[k])){if(mine[k]===undefined)delete out[k];else out[k]=mine[k]}
  }
  for(const k of ['log','saved']){
    const was=new Map((base[k]||[]).map(x=>[x.id,JSON.stringify(x)])),now=new Map(mine[k].map(x=>[x.id,x]))
    const theirIds=new Set(theirs[k].map(x=>x.id))
    out[k]=theirs[k].filter(x=>!(was.has(x.id)&&!now.has(x.id))).map(x=>{
      const m=now.get(x.id)
      if(!m||!was.has(x.id)||JSON.stringify(m)===was.get(x.id))return x
      if(JSON.stringify(x)!==was.get(x.id))conflicts++
      return m
    })
    for(const x of mine[k])if(!was.has(x.id)&&!theirIds.has(x.id))out[k].push(x)
    for(const id of was.keys())if(now.has(id)&&!theirIds.has(id)&&JSON.stringify(now.get(id))!==was.get(id))conflicts++
  }
  return {data:out,conflicts}
}
// The day can change while the app sits in the background. A diary showing the old
// today follows to the new today. An open sheet keeps the user's input, but a date or
// meal it filled in by default moves along, and every date label is recomputed.
function dateCheck(){
  const today=date()
  if(today===lastDay)return
  const old=lastDay
  lastDay=today
  if(day===old)day=today
  if(D.open){
    for(const [id,value] of [['d',()=>logDay()],['m',()=>mealTarget()]]){
      const el=D.querySelector('#'+id)
      if(el&&el.dataset.auto&&el.dataset.auto===el.value)el.value=el.dataset.auto=value()
    }
    for(const el of D.querySelectorAll('.dateControl input'))if(el.value)el.previousElementSibling.textContent=friendly(el.value)
    D.querySelector('#entry')?.dispatchEvent(new Event('input'))
    staleView=true
    return
  }
  targetMeal=null
  render()
}
// Default meal by time of day: 3-11 Breakfast, 11-16 Lunch, 16-23 Dinner, otherwise
// Snacks. Late-night food (before 3 am) is logged to the previous day by default, since
// most people count a 1 am snack as part of the evening. The date chip shows it and
// Settings can turn it off (S.lateNight=false).
let lateSkip=null
function lateNight(){return S.lateNight!==false&&lateSkip!==date()&&new Date().getHours()<3}
function logDay(){return targetDay||(day===date()&&lateNight()?date(-1):day)}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)dateCheck()})
window.addEventListener('focus',dateCheck)
D.addEventListener('close',dateCheck)
setInterval(dateCheck,30000)
function targetDate(){
  const d=logDay()
  if(d===date())return ''
  return '<div class="row"><small>Logging to '+friendly(d)+(d!==day?' · late night':'')+'</small>'+B('Use today',d!==day?'lateSkip=date();D.close();render()':'day=date();D.close();render()')+'</div>'
}
function ctpText(value,g=goalsFor(day)){
  const label=String(+value.toFixed(1))
  for(const cutoff of [g.low,g.high]){
    if(value>cutoff && +label<=cutoff)return '&gt;'+cutoff
    if(value<=cutoff && +label>cutoff)return '≤'+cutoff
  }
  return label
}
D.addEventListener('close',()=>{if(staleView&&!D.open){staleView=false;render()}})
function notice(text,actions=''){
  $('#statusMsg').innerHTML=text?'<div class="notice"><p>'+text+'</p>'+(actions?'<div>'+actions+'</div>':'')+'</div>':''
}
function storageWarning(t){notice(esc(t),B('Back up','backup()','textButton'))}
let staleView=false
// Read another tab's write into this tab, keeping any change this tab has not saved yet.
function absorb(current){
  if(current===lastRead)return true
  if(current===null){lastRead=null;return true}
  let theirs,base
  try{theirs=migrate(JSON.parse(current))}catch{
    notice('Your diary in storage was changed to something unreadable. Nothing was overwritten.',B('Reload','location.reload()','textButton'))
    return false
  }
  try{base=lastRead?migrate(JSON.parse(lastRead)):{log:[],saved:[]}}catch{base={log:[],saved:[]}}
  const {data,conflicts}=merge(base,JSON.parse(JSON.stringify(S)),theirs)
  S=Object.assign(defaults(),data)
  S.goalLog=goalHistory(S)
  lastRead=current
  prev=null
  if(conflicts)notice('Another tab changed the same entries. This tab’s edits were kept.',B('Reload','location.reload()','textButton'))
  return true
}
function defaults(){
  return {weights:{},weightUnit:'lb',log:[],saved:[],goal:130,cal:null,low:10,high:15,groups:true,bars:true,motion:true,extra:false,review:false,accent:'#95f5ca'}
}
const quotaError=e=>e&&(e.name==='QuotaExceededError'||e.code===22||e.code===1014||/quota/i.test(e.message||''))
let storageNote=''
function sizeCheck(text){
  const full=text.length>FULL_WARN
  if(full){
    storageNote='Diary storage is getting full ('+(text.length/1e6).toFixed(1)+' MB). Back up now so nothing is lost.'
    notice(esc(storageNote),B('Back up','backup()','textButton'))
  }else if(storageNote){storageNote='';notice('')}
}
let canStore=true
try{lastRead=localStorage.getItem(STORE)}catch{
  canStore=false;blocked=true
  notice('This copy can’t save: browser storage is blocked here. Entries last only until you close it. Use Back up to keep them.',B('Back up','backup()','textButton'))
}
let rawCopy=null,rawKey=null
S.goalLog=goalHistory(S)
if(canStore&&lastRead!==null){
  try{Object.assign(S,migrate(JSON.parse(lastRead)))}catch{
    blocked=true;rawCopy=lastRead
    try{rawKey=STORE+'.backup.'+Date.now();localStorage.setItem(rawKey,lastRead)}catch{rawKey=null}
    notice('Could not read your diary. '+(rawKey?'A raw copy was kept in this browser. ':'')+'Nothing was overwritten. New entries are session only until you start fresh.',
      B('Save raw copy','showText(&quot;Raw diary data&quot;,rawCopy,&quot;ratio-raw.txt&quot;)','textButton')+B('Start fresh','startFresh(this)','textButton'))
  }
}
function startFresh(btn){
  if(!btn.dataset.sure){btn.dataset.sure=1;btn.textContent=rawKey?'Tap again · copy is kept':'Tap again · save the raw copy first';return}
  blocked=false;lastRead=rawCopy;S=defaults();notice('')
  if(save())render()
}
// Older data is stored in the new shape at the next write. A large diary is
// slimmed right away (after every script has loaded) to free storage space.
function upgrade(){
  if(!blocked&&lastRead!==null&&S.v!==VERSION&&lastRead.length>1e6)save()
}
function save(){
  prepare()
  if(blocked)return false
  try{
    const current=localStorage.getItem(STORE)
    if(current!==lastRead){if(!absorb(current)){dirty=true;return false}prepare()}
    if(typeof diaryCloud!=='undefined')diaryCloud.identify()
    const next=JSON.stringify(S)
    localStorage.setItem(STORE,next)
    lastRead=next
    dirty=false
    sizeCheck(next)
    lunchAlerts.sync()
    if(typeof diaryCloud!=='undefined')diaryCloud.queue()
    return true
  }catch(e){
    dirty=true
    storageWarning(quotaError(e)?'Storage is full, so the last change was not saved. Back up, then delete old data or free space.':'Could not save in this browser. Back up before leaving.')
    return false
  }
}
window.addEventListener('storage',e=>{
  if(blocked||(e.key!==STORE&&e.key!==null))return
  let current
  try{current=localStorage.getItem(STORE)}catch{return}
  if(current===lastRead||!absorb(current))return
  if(dirty)save()
  if(D.open)staleView=true;else render()
})
function sheetError(t){
  const at=D.open&&(D.querySelector('#preview')||D.querySelector('#batchInfo')||D.querySelector('#planFeedback'))
  if(at){at.textContent=t;at.classList?.add('error')}
  else storageWarning(t)
}
function toast(message,undoable=true,ms=8000){
  clearTimeout(timer)
  const a=$('aside'),undo=undoable&&prev
  a.innerHTML='<span>'+esc(message)+'</span>'+(undo?B('Undo','undo()'):'')+'<i class="timer" style="animation-duration:'+ms+'ms"></i>'
  a.classList.toggle('withUndo',!!undo)
  // The timer pauses while the toast is hovered or focused (WCAG 2.2.1).
  let left=ms,started=Date.now()
  const stop=()=>{clearTimeout(timer);left-=Date.now()-started;a.classList.add('paused')}
  const go=()=>{clearTimeout(timer);started=Date.now();a.classList.remove('paused');timer=setTimeout(()=>{a.innerHTML='';a.onmouseenter=a.onmouseleave=a.onfocusin=a.onfocusout=null},Math.max(left,1500))}
  a.onmouseenter=a.onfocusin=stop
  a.onmouseleave=a.onfocusout=go
  go()
  glide(a,{opacity:[.4,1],transform:['translate(-50%,14px)','translate(-50%,0)']})
}
// Apply a change, persist it, and only then close the sheet. A failed save rolls
// the change back and keeps the sheet open with the reason.
function change(fn,message='Updated'){
  const hit=goalMet()
  const before=JSON.stringify(S)
  fn()
  const ok=save()
  if(!ok&&!blocked){
    S=JSON.parse(before)
    dirty=false
    sheetError(blocked?'This browser can’t save right now. Nothing was changed.':'Could not save. Nothing was changed. Free some space or back up, then try again.')
    return false
  }
  prev=before
  render()
  if(D.open)D.close()
  toast(ok?message:'Session only · not saved')
  if(!hit&&day===date()&&goalMet()&&/^(Added|Entry updated)/.test(message))celebrate()
  return true
}
function undo(){
  if(!prev)return
  const now=JSON.stringify(S)
  S=JSON.parse(prev)
  if(!save()&&!blocked){S=JSON.parse(now);toast('Could not undo',false);return}
  prev=null
  render();$('aside').innerHTML=''
}
async function online(){let q=V('query'),r=$('#packaged');if(!q)return;r.textContent='Searching…';try{let data=await(await fetch('https://world.openfoodfacts.org/cgi/search.pl?search_simple=1&action=process&json=1&page_size=16&search_terms='+encodeURIComponent(q))).json();if(!r.isConnected||V('query')!==q)return;r.innerHTML=data.products.map(y=>{let z=y.nutriments,c=z?.['energy-kcal_100g'],p=z?.proteins_100g;if(!y.product_name||!Number.isFinite(c)||!Number.isFinite(p))return '';let src='https://world.openfoodfacts.org/product/'+encodeURIComponent(y.code);return row({n:String(y.product_name),c,p,h:Number.isFinite(z.carbohydrates_100g)?z.carbohydrates_100g:null,f:Number.isFinite(z.fat_100g)?z.fat_100g:null,s:1,u:'100 g/ml',src})+'<a target=_blank rel=noopener href="'+src+'">Open Food Facts ↗</a>'}).join('')||'No matching label.'}catch{r.textContent='Search unavailable. Try manual entry.'}}
function goals(){
  if(!(+V('goal')>0)||!(+V('low')>0)||!(+V('high')>+V('low'))||(V('cal')!==''&&!(+V('cal')>0))){$('#warning').textContent='Set a positive protein goal and cutoffs above zero, with yellow above green.';$('#warning').classList.add('error');return}
  change(()=>setGoals({goal:+V('goal'),cal:+V('cal')||null,low:+V('low'),high:+V('high')}),'Goals updated from today')
}

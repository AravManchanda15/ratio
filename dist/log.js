// A sheet always owns its header and actions. Only the part between them scrolls.
// Focus returns to the control that opened a sheet. Rendering may replace that
// control, so it is found again by its label or action.
let opener=null
function rememberOpener(){
  const el=document.activeElement
  if(!(el instanceof HTMLElement)||D.contains(el)||el===document.body){opener=null;return}
  const q=v=>v.replace(/["\\]/g,'\\$&')
  const key=el.getAttribute('aria-label')?'[aria-label="'+q(el.getAttribute('aria-label'))+'"]':el.getAttribute('onclick')?'[onclick="'+q(el.getAttribute('onclick'))+'"]':null
  opener={el,key}
}
D.addEventListener('close',()=>{
  const o=opener;opener=null
  if(!o)return
  const target=o.el.isConnected?o.el:o.key&&document.querySelector('main '+o.key+',nav '+o.key+',#mast '+o.key)
  target?.focus({preventScroll:true})
})
// Back closes a sheet: opening one adds a history entry. A sheet closed by its own
// buttons leaves that entry, and the next sheet reuses it.
window.addEventListener('popstate',()=>{if(D.open)D.close()})
function sheet(title,content,actions='',headingTool=''){
  if(!D.open){
    rememberOpener()
    try{if(!history.state?.sheet)history.pushState({sheet:1},'')}catch{}
  }
  D.innerHTML='<header><h2 id="sheetTitle" tabindex="-1">'+esc(title)+'</h2>'+headingTool+
    tool('close','Close','D.close()')+'</header><div class="sheetBody">'+content+'</div>'+
    (actions?'<footer>'+actions+'</footer>':'')
  for(const el of D.querySelectorAll('select:not([aria-label])'))el.setAttribute('aria-label','Meal')
  if(!D.open)D.showModal()
  $('#sheetTitle').focus({preventScroll:true})
  $('.sheetBody').scrollTop=0
}
function fitSheet(){
  const vp=window.visualViewport
  if(!vp)return
  D.style.setProperty('--vh',vp.height+'px')
  D.style.setProperty('--offset',Math.max(0,window.innerHeight-vp.height-vp.offsetTop)+'px')
}
window.visualViewport?.addEventListener('resize',fitSheet)
window.visualViewport?.addEventListener('scroll',fitSheet)
fitSheet()
D.addEventListener('click',e=>{
  if(e.target!==D)return
  let r=D.getBoundingClientRect()
  if(e.clientY<r.top||e.clientX<r.left||e.clientX>r.right)D.close()
})
function mealTarget(){return targetMeal||meal()}
// The Log sheet owns search. Its header names the destination ("Lunch · Today"),
// which every one-tap ＋ and every food sheet opened from here uses.
let logTab='recent',logOpen=false
function add(i,tab){
  if(i!==undefined)targetMeal=meals[i]||null
  openLog(tab||(i===undefined?null:'recent'),true)
}
function destLabel(){return mealTarget()+' · '+friendly(logDay())}
function destChip(){
  return '<button type="button" class="destChip" aria-expanded="false" aria-controls="destPick" onclick="toggleDest()">'+icon(mealTarget(),17)+'<span>'+esc(destLabel())+'</span>'+icon('next',14)+'</button>'
}
function destPicker(){
  const d=logDay(),days=[[date(-1),'Yesterday'],[date(),'Today']]
  return '<div class="chips" role="group" aria-label="Meal">'+meals.map(m=>'<button type="button" data-meal="'+m+'" aria-pressed="'+(m===mealTarget())+'" onclick="setDest(this.dataset.meal)">'+icon(m,16)+m+'</button>').join('')+'</div>'+
    '<div class="chips" role="group" aria-label="Day">'+days.map(([iso,name])=>'<button type="button" data-day="'+iso+'" aria-pressed="'+(iso===d)+'" onclick="setDest(null,this.dataset.day)">'+name+'</button>').join('')+
    '<label class="dateChip'+(days.some(([iso])=>iso===d)?'':' on')+'">'+icon('calendar',16)+'<span>'+(days.some(([iso])=>iso===d)?'Other day':friendly(d))+'</span><input type="date" aria-label="Log to date" value="'+d+'" onchange="if(this.value)setDest(null,this.value)"></label></div>'
}
function toggleDest(force){
  const el=$('#destPick'),btn=$('.destChip')
  if(!el)return
  const show=force??el.hidden
  el.hidden=!show
  btn?.setAttribute('aria-expanded',String(show))
  if(show)el.innerHTML=destPicker()
}
function setDest(m,d){
  if(m)targetMeal=m
  if(d){targetDay=d===logDay()&&!targetDay?null:d;if(d!==date(-1)||day!==date())lateSkip=null}
  if(d&&d===date()&&lateNight())lateSkip=date()
  const chip=$('.destChip')
  if(chip)chip.outerHTML=destChip()
  $('.destChip')?.setAttribute('aria-expanded','true')
  $('#destPick').innerHTML=destPicker()
  $('#logDate').innerHTML=targetDate()
  if(!query)find()
}
function openLog(tab,carry=false){
  if(tab)logTab=tab
  if(!carry){query='';category='';limit=30;sortBy=0}
  logOpen=true
  sheet('Log to',targetDateHTML()+'<div id="destPick" class="destPick" hidden></div>'+
    '<form class="lookup" data-enter="" onsubmit="return false">'+icon('search',20)+
    '<input type="search" enterkeyhint="search" placeholder="Food or restaurant" aria-label="Restaurant, dish or food" id="query" value="'+esc(query)+'" oninput="newQuery()" autocomplete="off">'+
    B(icon('close',16),'clearQuery()','clearQuery" aria-label="Clear search')+'</form><div id="loadbar" aria-hidden="true"></div>'+
    '<div class="tabs" role="tablist" aria-label="Log from">'+[['recent','Recent'],['saved','Saved'],['meals','Meals'],['quick','Quick']].map(([k,t])=>
      '<button type="button" role="tab" data-tab="'+k+'" aria-selected="'+(k===logTab)+'" onclick="showTab(this.dataset.tab)">'+t+'</button>').join('')+'</div>'+
    '<div id="results"></div><div id="packaged"></div>','',destChip())
  D.classList.add('logSheet')
  D.addEventListener('close',()=>{logOpen=false;D.classList.remove('logSheet')},{once:true})
  find()
  warmFoods()
  // A phone keyboard would cover the tabs, so only desktop focuses the search field.
  if(window.matchMedia?.('(pointer:fine)').matches&&!logTab.match(/quick/))$('#query').focus({preventScroll:true})
}
function targetDateHTML(){return '<div id="logDate">'+targetDate()+'</div>'}
function clearQuery(){$('#query').value='';newQuery();$('#query').focus()}
function showTab(k){
  logTab=k
  D.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tab===k)))
  if(query){$('#query').value='';query=''}
  find()
  $('.sheetBody').scrollTop=0
}
// Recent and frequent foods come from the diary itself: newest first by entry time,
// one row per food and portion.
const foodKey=x=>[x.n,x.s,x.u,ingredientKey(x),...keys.map(k=>x[k])].join('|')
function asNew(x){
  const y=hydrate({...x})
  delete y.id;delete y.t;delete y.d;delete y.m;delete y.planned;delete y.loggedMinute
  return y
}
function recents(n=12){
  const seen=new Set(),out=[]
  const sorted=S.log.map((x,i)=>[x,x.t||i]).sort((a,b)=>b[1]-a[1])
  for(const [x] of sorted){
    const k=foodKey(x)
    if(seen.has(k)||x.n==='Quick calories')continue
    seen.add(k);out.push(asNew(x))
    if(out.length>=n)break
  }
  return out
}
function frequents(n=5){
  const since=shiftDate(date(),-60),count=new Map()
  for(const x of S.log){
    if(x.d<since||x.n==='Quick calories')continue
    const k=foodKey(x),c=count.get(k)
    if(c)c[1]++;else count.set(k,[x,1])
  }
  return [...count.values()].filter(c=>c[1]>=3).sort((a,b)=>b[1]-a[1]).slice(0,n).map(([x,c])=>({...asNew(x),times:c}))
}
function tabContent(){
  const blank=(k,title,text)=>'<div class="blank">'+icon(k,30)+'<h3>'+title+'</h3><p>'+text+'</p></div>'
  if(logTab==='quick'){
    const action=(k,t,sub,f,c)=>B(icon(k,22)+'<span>'+t+'<small>'+sub+'</small></span>',f,'action '+c)
    return '<div class="actions">'+action('manual','Manual entry','Name, calories and protein','edit()','manual')+action('bolt','Quick calories','Calories and optional protein','quick()','quickCal')+
      action('check','Check a food','CTP without logging',"edit({},'check')",'checkFood')+action('meal','Estimate from ingredients','Build a dish from USDA foods','estimateMeal()','estimate')+'</div>'
  }
  if(logTab==='saved'){
    const items=S.saved.filter(x=>!isMeal(x)&&x.u!=='meal')
    return (items.length?'<div class="list">'+items.map(x=>row(x,true)).join('')+'</div>':blank('save','Keep your regulars here','Bookmark a food from its sheet, then log it here in one tap.'))+
      B(icon('add',18)+'New saved food','newFood()','wide newFood')
  }
  if(logTab==='meals'){
    const plates=S.saved.filter(x=>isMeal(x)||x.u==='meal')
    const from=shiftDate(logDay(),-1),y=list(from)
    const past=meals.map((m,i)=>{
      const items=y.filter(x=>x.m===m)
      if(!items.length)return ''
      const [c,p]=total(items)
      return '<div class="row">'+B('<strong>'+m+' · '+friendly(from)+'</strong><small>'+items.length+(items.length===1?' item':' items')+' · '+fmt(c)+' kcal · '+fmt(p)+'g P</small>','copyMealTo('+i+')','name')+
        '<span class="rowRatio">'+ctp(c,p)+'</span>'+tool('add','Log '+m.toLowerCase()+' from '+friendly(from).toLowerCase(),'copyMealTo('+i+')','circle plus')+'</div>'
    }).join('')
    return (past?'<h3>From '+friendly(from).toLowerCase()+'</h3><div class="list">'+past+'</div>'+
      B(icon('copy',17)+'Copy all of '+friendly(from).toLowerCase(),'copyMealTo()','wide'):'')+
      '<h3>Saved meals</h3>'+(plates.length?'<div class="list">'+plates.map(x=>row(x,true)).join('')+'</div>':
      '<p class="hint">Save a meal from your diary with the bookmark next to its name.</p>')
  }
  const freq=frequents(),inFreq=new Set(freq.map(foodKey)),rec=recents(12+freq.length).filter(x=>!inFreq.has(foodKey(x))).slice(0,12)
  const starters=freq.length?'':'<h3>USDA staples</h3><div class="list">'+stapleFoods().filter(x=>!rec.some(r=>r.fdc===x.fdc)).slice(0,4).map(x=>row(x,true)).join('')+'</div>'
  const restaurants='<h3>Restaurant menus</h3><small>'+menuSummary()+' · 87,070 USDA foods</small><div class="rail">'+brands.map((b,i)=>B(esc(b)+'<small>'+(menus[b].archive?'Estimate · Archive':menus[b].rows.length+' items · Official')+'</small>','brandSearch('+i+')','brand')).join('')+'</div>'+
    '<div class="example">'+B(icon('bolt',15)+'Try “Crispy Rice Bowl double chicken”','tryExtra()','textButton')+'</div>'
  return (freq.length?'<h3>Frequent</h3><div class="list">'+freq.map(x=>row(x,true)).join('')+'</div>':'')+
    (rec.length?'<h3>Recent</h3><div class="list">'+rec.map(x=>row(x,true)).join('')+'</div>':freq.length?'':blank('clock','Your recent foods land here','Search above or use Quick add. Next time it’s one tap.'))+starters+restaurants
}
// Log yesterday's meal (or the whole day) into the sheet's destination.
function copyMealTo(i){
  const from=shiftDate(logDay(),-1),m=meals[i],d=logDay(),to=i==null?null:mealTarget()
  const src=list(from).filter(x=>i==null||x.m===m)
  if(!src.length)return
  const t=Date.now(),was=day
  day=d
  if(!change(()=>{for(const x of src){const y={...x,d,t};if(to)y.m=to;delete y.id;S.log.push(y)}},'Added '+src.length+(src.length===1?' item':' items')+' to '+(to||'the diary').toLowerCase()))day=was
}
function startSearch(){
  openLog(null,false)
  $('#query').focus()
}
function instant(i){
  const x={...asNew(pool[i]),d:logDay(),m:mealTarget(),t:Date.now()}
  if(isMeal(pool[i]))return S.review?edit(pool[i]):logSavedMeal(pool[i],x.s,x.d,x.m)
  if(S.review)return edit(x)
  const was=day
  day=x.d
  if(!change(()=>S.log.push(x),'Added '+x.n+' to '+x.m.toLowerCase()))day=was
}
function library(){openLog('saved',true)}
function newFood(){edit({},'saved')}
function quick(){edit({},'quick')}
function choose(i){
  let x=pool[i]
  edit(x,!isMeal(x)&&S.saved.includes(x)?'saved':'log')
}
// plus: a one-tap ＋ that logs to the Log sheet's destination.
function fromChatGPT(x){return /chatgpt/i.test(x.src||'')}
function isEstimate(x){return !!(x.adjustments?.length||x.extra||x.archive||x.estimated||fromChatGPT(x)||/^estimate/i.test(x.src||''))}
function provenance(x){
  if(x.edited)return 'Edited'
  if(fromChatGPT(x))return 'ChatGPT'
  if(isEstimate(x))return 'Estimate'
  if(x.maker||/openfoodfacts|label/i.test(x.src||''))return 'Label'
  if(x.fdc||x.brand)return 'Official'
  return 'Edited' // Manually entered, no external source
}
function provenanceFooter(items){
  return items.length?'<p class="estimateCount">'+items.filter(isEstimate).length+' of '+items.length+(items.length===1?' item':' items')+' estimated</p>':''
}
function row(x,plus=false){
  let i=pool.push(x)-1
  const tag=provenance(x)
  const small=fmt(x.c*x.s)+' kcal · '+fmt(x.p*x.s)+'g P · '+(isMeal(x)?x.items.length+(x.items.length===1?' item':' items'):esc(amountText(x)))+(x.times?' · '+x.times+'×':'')+(plus?'':' <span class="origin">'+tag+'</span>')
  const label=esc(x.n)+', '+fmt(x.c*x.s)+' calories, '+fmt(x.p*x.s)+' grams protein'+(x.p?', CTP '+(+(x.c/x.p).toFixed(1)):'')
  return '<div class=row><button type=button class="name" aria-label="'+label+(plus?', details':', edit')+'" onclick="choose('+i+')"><strong>'+esc(x.n)+'</strong><small>'+small+'</small></button>'+
    '<span class="rowRatio">'+ctp(x.c,x.p)+'</span>'+(plus?tool('add','Log '+x.n+' to '+mealTarget(),'instant('+i+')','circle plus'):'')+'</div>'
}
function amountText(x){
  const s=+(+x.s).toFixed(3)
  return x.u==='Grams'?s+' g':x.u==='Ounces'?s+' oz':s+' × '+(x.u||'serving')
}
function isMeal(x){return x.type==='meal'&&Array.isArray(x.items)&&x.items.length>0}
function bundle(i){
  const items=list(day).filter(x=>!S.groups||x.m===meals[i]).map(mealSnapshot)
  if(!items.length)return
  const [c,p,h,f]=total(items)
  edit({type:'meal',items,c,p,h,f,n:(S.groups?meals[i]:'Daily')+' plate',s:1,u:'meal'},'saved')
}
// Detach recipe parts, extras and source values as well as the top-level entry.
function mealSnapshot(x){
  const y=JSON.parse(JSON.stringify(x))
  delete y.id;delete y.t;delete y.d;delete y.m;delete y.planned;delete y.loggedMinute
  return slim(y)
}
function logSavedMeal(x,factor,d,m){
  const rows=x.items.map(item=>{
    const y=mealSnapshot(item)
    y.s*=factor
    scaleIngredients(y,factor)
    // By-weight extras describe the whole entry. Scale that snapshot too,
    // otherwise opening the logged item would restore the original extra.
    if(y.extra&&byWeight(y)&&factor!==1){
      const p=y.extra
      p.grams=+(parseFloat(p.unit)*factor).toFixed(6)
      p.unit=p.grams+' g'
      for(const k of keys)if(p[k]!=null)p[k]*=factor
    }
    return {...y,d,m}
  })
  if(rows.some(y=>!Number.isFinite(y.s)||y.s<.001||y.s>10000))return sheetError('Choose a smaller or larger portion. Each item needs 0.001 to 10,000 servings.')
  const was=[day,targetMeal,targetDay]
  day=d;targetMeal=null;targetDay=null
  if(!change(()=>S.log.push(...rows),'Added '+rows.length+(rows.length===1?' item':' items')+' to '+m.toLowerCase()))[day,targetMeal,targetDay]=was
}
function mealSheet(x,saving){
  const at=()=>S.saved.findIndex(y=>y.id===x.id)
  const back=logOpen?tool('back','Back to meals','openLog(null,true)','back'):''
  const name=saving?F('n','Meal name',x.n,'text','required maxlength="180"'):'<h2 class="plateTitle">'+esc(x.n)+'</h2>'
  const manage=!x.id?'':saving?B(icon('trash',17)+'Delete meal','','danger'):B(icon('manual',16)+'Manage saved meal','','textButton manageMeal')
  sheet(saving?'Save meal':'Add saved meal','<form id="entry" onsubmit="return false" data-enter="dialog footer .primary">'+name+
    (saving?'':stepper(x)+destination({},true))+'<div class="plateItems"></div>'+manage+'</form>',
    '<div id="preview" class="impact" aria-live="polite"></div>'+B(saving?'Save to library':'Add meal','','wide primary'),back)
  const form=$('#entry')
  function preview(){
    const factor=saving?1:+V('s')
    $('.plateItems').innerHTML=x.items.map(y=>'<div class="row"><div><strong>'+esc(y.n)+'</strong><small>'+esc(amountText({...y,s:y.s*factor}))+'</small></div><small>'+fmt(y.c*y.s*factor)+' kcal · '+fmt(y.p*y.s*factor)+'g P</small></div>').join('')
    const [c,p]=total(x.items)
    $('#preview').innerHTML='<small>'+fmt(c*factor)+' kcal · '+fmt(p*factor)+'g protein · CTP '+ctp(c,p,goalsFor(saving?day:V('d')))+'</small>'
    if(!saving)$('dialog footer .primary').textContent='Add '+x.items.length+(x.items.length===1?' item':' items')+' to '+V('m')
  }
  form.oninput=form.onchange=preview
  preview()
  if($('.manageMeal'))$('.manageMeal').onclick=()=>mealSheet(x,true)
  function update(remove){
    const i=x.id?at():-1
    if(x.id&&i<0)return sheetError('This meal is no longer saved.')
    const y={...x,n:V('n')||x.n}
    if(!change(()=>{if(remove)S.saved.splice(i,1);else if(i<0)S.saved.push(y);else S.saved[i]=y},remove?'Meal deleted':'Meal saved'))return
  }
  if(form.querySelector('.danger'))form.querySelector('.danger').onclick=()=>update(true)
  $('dialog footer .primary').onclick=()=>{
    if(!ready(form))return
    if(saving)return update(false)
    logSavedMeal(x,+V('s'),V('d'),V('m'))
  }
}
function dateControl(id,value,action=''){
  return '<label class="dateControl">'+icon('calendar',17)+'<span>'+friendly(value)+'</span><input type="date" id="'+id+
    '" required aria-label="Date" value="'+esc(value)+'" onchange="if(!this.value)this.previousElementSibling.textContent=&quot;Pick date&quot;;if(this.value){this.previousElementSibling.textContent=friendly(this.value);'+action+'}"></label>'
}
function friendly(value){
  return value===date()?'Today':value===date(-1)?'Yesterday':new Date(value+'T12:00').toLocaleDateString('en-US',{month:'short',day:'numeric',...(value.slice(0,4)===date().slice(0,4)?{}:{year:'2-digit'})})
}
// auto: a new entry whose date and meal are defaults, so they may follow the clock.
function destination(x,auto=false){
  const m=x.m||mealTarget(),d=x.d||logDay()
  return '<div class="place"><label class="mealControl">'+icon('meal',19)+pick('m',meals,m).replace('<select ','<select '+(auto?'data-auto="'+esc(m)+'" ':''))+
    '</label>'+dateControl('d',d).replace('<input ','<input '+(auto?'data-auto="'+esc(d)+'" ':''))+'</div>'
}
function stepper(x){
  const unit=x.measures?'<label class="measureBox"><span id="measureLabel">'+esc(x.u)+'</span><select id="measure" aria-label="Portion size">'+x.measures.map((m,i)=>'<option value="'+i+'" '+(i===x.measure?'selected':'')+'>'+esc(measureText(m))+'</option>').join('')+'</select></label>':
    '<div><strong>Servings</strong><small id="unitNote">'+esc(x.u&&x.u!=='serving'?x.u:'')+'</small></div>'
  return '<div class="portion">'+unit+
    '<div class="adjust">'+tool('minus','Decrease by a quarter','step(-0.25)')+
    '<input id="s" aria-label="Servings" value="'+(x.s??1)+'" required min="0.001" max="10000" data-num type="text" autocomplete="off" inputmode="decimal" onfocus="this.select()">'+
    tool('add','Increase by a quarter','step(0.25)')+'</div></div>'
}
function setPortion(n){
  $('#s').value=n
  $('#s').dispatchEvent(new Event('input',{bubbles:true}))
}
function step(delta){
  if($('#measure')?.selectedOptions[0]?.textContent==='Grams')delta*=40
  let n=+V('s')
  if(!n||n+delta>0)setPortion(Math.max(.001,Math.round((n+delta)*1000)/1000))
}
function nutritionFields(x){
  return '<div class="grid">'+keys.map((k,j)=>F(k,labels[j]+(j?' (g)':''),x[k],'number',
    (j<2?'required ':'')+'placeholder="'+(j<2?'Required':'Optional')+'" max="100000"')).join('')+'</div>'
}
function edit(x={},mode='log',original=x){ if(!original)original=x;
  x=hydrate(x)
  if(isMeal(x))return mealSheet(x,mode==='saved')
  const base=x.base||x
  const check=mode==='check',lib=mode==='saved',q=mode==='quick'
  // Find the stored item at action time: another tab or an undo may have replaced the list.
  const store=()=>lib?S.saved:S.log
  const at=()=>{const a=store();let j=a.indexOf(original);if(j<0&&original?.id)j=a.findIndex(z=>z.id===original.id);return j}
  const i=at()
  const review=mode!=='manual'&&!lib&&!q&&!check&&x.c!=null&&x.p!=null
  let title=lib?(i<0?'Save food':'Edit saved food'):check?'Food checker':q?'Quick calories':i>=0?'Edit entry':review?'Add to diary':'Manual entry'
  let inputs=F('n','Food name',base.n,'text','placeholder="Name your food" maxlength="180"')+
    '<div class="subhead">'+'Base nutrition · before extras'+'</div>'+nutritionFields(base)
  const details=review?'<details id="correction"><summary>'+icon('manual',16)+'Edit nutrition</summary>'+inputs+'</details>':inputs
  const amount=stepper(x)
  const customize=!q&&!check
  const builderSlot=customize?'<div id="dishBuilder"></div>':''
  const footer=(label,value,cls='primary')=>'<button type="button" data-for="entry" class="wide '+cls+'" value="'+value+'">'+label+'</button>'
  const submit=footer(lib?'Save to library':i>=0?'Save changes':'Add to '+(x.m||mealTarget()),'submit')
  const remove=i<0?'':B(icon('trash',17)+'Delete','','danger')
  let body,actions=submit
  // Each slot is a separate alternative for today. Comparing never writes to the diary.
  const options=[{n:'',c:'',p:'',s:'1'}]
  let active=0
  if(check){
    body='<div id="preview" class="calc compare" aria-live="polite"></div>'+
      '<div id="compareSlots"></div>'+
      '<div class="grid">'+F('c','kcal per serving','','number','required max="100000" placeholder="Calories"')+
      F('p','Protein per serving','','number','required max="100000" placeholder="Grams"')+
      F('s','Servings',1,'number','required max="100000"')+
      F('n','Name (optional)','','text','maxlength="50" placeholder="Food A"')+'</div>'
    actions=B('Done','D.close()','wide primary')+footer('Use in diary','transfer','soft')
  }else if(q){
    body=F('c','Calories','','number','required max="100000" placeholder="0" class="bigField"')+
      '<div class="choices">'+[100,200,300,500].map(n=>B('+'+n,'quickPlus('+n+')')).join('')+'</div>'+
      F('p','Protein (g)','','number','max="100000" placeholder="Optional · defaults to 0"')+
      destination(x,i<0)
  }else if(review){
    const heading=x.brand&&x.title&&base.n===x.brand+' · '+x.title?x.title:base.n
    body='<div class="foodTitle"><div><h1 title="'+esc(heading)+'">'+esc(heading)+'</h1><div id="foodSource">'+sourceLine(x)+'</div>'+'</div><div id="foodScore"></div></div>'+
      amount+'<div id="nutrients" class="nutrients"></div>'+(customize?extraControls(x,x.extra?.id||requestedProtein(x,x.request)):'')+builderSlot+destination(x,i<0)+
      '<div class="moreFields">'+details+remove+'</div>'
  }else{
    body=sourceLine(x)+details+(customize?extraControls(x,x.extra?.id||''):'')+builderSlot+amount+(lib?'':destination(x,i<0))+remove
  }
  const existing=S.saved.findIndex(y=>sameDish(y,x))
  if(!lib&&!q&&!check){
    actions='<div class="submitRow">'+submit+'<button type="button" data-for="entry" value="copy" class="tool bookmark'+(existing>=0?' marked':'')+
      '" aria-label="Save to library">'+icon('save',23)+'<span>Save</span></button></div>'
  }
  // The day impact sits in the sticky footer, next to the button that commits it.
  if(!check)actions='<div id="preview" class="impact" aria-live="polite"></div>'+actions
  const back=logOpen&&!check?tool('back','Back to search','openLog(null,true)','back'):''
  sheet(title,'<form id="entry" onsubmit="return false" data-enter="'+(check?'':'dialog footer .primary')+'">'+body+'</form>',actions,back)
  if(review)D.classList.add('foodSheet')
  const form=$('#entry')
  if(x.assumptions&&review){
    const note=document.createElement('p')
    note.textContent=x.assumptions
    $('#nutrients').after(note)
  }
  if(x.parts&&review){
    const btn=document.createElement('button')
    btn.type='button'
    btn.className='textButton'
    btn.textContent='Review '+x.parts.length+' ingredients'
    btn.onclick=()=>{try{estimateMeal({...read(),original:i>=0?original:null})}catch(e){sheetError(e.message)}}
    $('#nutrients').after(btn)
  }
  let measure=x.measure,ref=x.sourceValues||base
  if($('#measure'))$('#measure').onchange=()=>{
    const next=+V('measure'),factor=x.measures[next][1]/x.measures[measure][1]
    // Keep the same physical amount: 200 g becomes 7.05 oz, not 1 oz.
    const amount=(+V('s')||0)*x.measures[measure][1]/x.measures[next][1]
    const quantity=amount>0?+amount.toFixed(x.measures[next][0]==='Grams'?1:2)||0.01:x.measures[next][0]==='Grams'?100:1
    const origin={...ref}
    for(const k of keys){
      const field=$('#'+k)
      if(field.value!=='')field.value=scaleValue(+field.value,factor)
      origin[k]=scaleValue(ref[k],factor)
    }
    ref=origin
    measure=next
    $('#measureLabel').textContent=measureText(x.measures[next])
    $('#s').value=quantity
    preview()
  }
  const builder=customize?mountBuilder(x,readBase,preview):null
  function read(){return builder?builder.read():readBase()}
  function readBase(){
    const y={...x,n:q?'Quick calories':V('n')||(check?'':'Unnamed food'),u:x.u||'serving',s:q?1:+V('s')}
    for(let k of keys)y[k]=form.querySelector('#'+k)&&V(k)!==''?+V(k):null
    if(q&&y.p==null)y.p=0
    if(!lib&&!check){y.m=V('m');y.d=V('d')}
    if(y.measures){y.measure=measure;y.u=measureText(x.measures[measure])}
    if(y.src){
      // Keep the source in the current unit across multiple edit sessions.
      if(keys.some(k=>y[k]!== (ref[k]??null))){
        y.sourceValues=Object.fromEntries(keys.map(k=>[k,ref[k]??null]))
        y.edited=true
      }else if(x.sourceValues){
        delete y.edited
        delete y.sourceValues
      }
    }
    if(customize)return withExtra(y,x)
    if(x.base&&(y.n!==base.n||keys.some(k=>y[k]!==base[k]))){delete y.extra;delete y.base}
    return y
  }
  if(customize)$('#extra').dataset.main=mainProtein(x)||''
  function selectSlot(index){
    const slots=$('#compareSlots')
    if(index===options.length){
      if(options.length===3||!ready(form))return
      options.push({n:'',c:'',p:'',s:'1'})
    }
    active=index
    for(const k of ['c','p','s','n']){
      const field=$('#'+k)
      field.value=options[active][k]
      field.setCustomValidity('')
    }
    $('#n').placeholder='Food '+'ABC'[active]
    slots.innerHTML=options.map((_,i)=>'<button type="button" aria-pressed="'+(i===active)+'">Food '+'ABC'[i]+'</button>').join('')+
      (options.length<3?'<button type="button">+ Compare</button>':'')
    Array.from(slots.children).forEach((btn,i)=>btn.onclick=()=>{selectSlot(i);$('#c').focus()})
    preview()
  }
  function comparison(panel){
    for(const k of ['c','p','s','n'])options[active][k]=$('#'+k).value
    const d=date(),g=goalsFor(d),[cal,pro]=total(list(d))
    panel.innerHTML='<small>CTP · Lower is better</small><div class="alternatives">'+options.map((o,i)=>{
      const [c,p,s]=[o.c,o.p,o.s].map(v=>decimal(v)===''?NaN:+decimal(v))
      const valid=[c,p,s].every(v=>v>=0&&v<=100000)&&s>=0.001
      return '<div class="'+(i===active?'selected':'')+'"><strong>'+esc(o.n.trim()||'Food '+'ABC'[i])+'</strong>'+
        '<b>'+(valid?ctp(c,p,g):'—')+'</b>'+
        '<small>'+(valid?exact(c*s)+' kcal · '+exact(p*s)+' g':'—')+'</small>'+
        '<small>Protein / 100 kcal</small><strong>'+(valid&&c?exact(p*100/c)+' g':'—')+'</strong>'+
        '<small>Today’s CTP</small><strong>'+(valid?ctp(cal,pro,g)+' → '+ctp(cal+c*s,pro+p*s,g):'—')+'</strong></div>'
    }).join('')+'</div>'
  }
  function preview(){
    const panel=$('#preview')
    let y
    try{y=read()}catch(e){
      panel.textContent=e.message
      if(review){$('#nutrients').textContent='Check ingredient amounts';$('#foodScore').textContent='—'}
      return
    }
    const known=y.c!=null&&y.p!=null&&y.c>=0&&y.p>=0
    if(check)return comparison(panel)
    if(y.measures)D.querySelectorAll('.adjust button').forEach((btn,i)=>btn.setAttribute('aria-label',(i?'Increase':'Decrease')+' by '+(y.u==='Grams'?'10 grams':'a quarter')))
    if(customize)extraInfo(x,y)
    if(review){
      const name=y.base?.n||y.n
      $('.foodTitle h1').textContent=(x.brand&&x.title&&name===x.brand+' · '+x.title)?x.title:name
      $('#foodSource').innerHTML=(y.adjustments?.length?'<small>Customized · Estimate</small>':'')+(y.edited?'<small>Edited · original source</small>':'')+sourceLine(y)
      $('#foodScore').innerHTML=(known?ctp(y.c,y.p):'—')+'<small>CTP</small>'
      $('#nutrients').innerHTML=keys.map((k,j)=>'<div><strong data-v="'+(y[k]==null?'':exact(y[k]*y.s))+'">'+(y[k]==null?'':fmt(y[k]*y.s)+(j?'<em>g</em>':''))+'</strong><small>'+labels[j]+'</small></div>').join('')
    }
    if(!known||!y.s){
      panel.innerHTML=y.s?'': '<small>Enter a serving greater than zero.</small>'
      return
    }
    const others=list(y.d).filter(z=>z!==original&&(!original?.id||z.id!==original.id)),[c,p]=total(others)
    const g=goalsFor(y.d),kc=n=>Math.round(n).toLocaleString('en-US')
    if(!lib&&i<0){const b=D.querySelector('footer .primary');if(b)b.textContent='Add '+(q?exact(y.c)+' kcal ':'')+'to '+(y.m||mealTarget())+(y.d===date()?'':' · '+friendly(y.d))}
    if(lib)panel.innerHTML='<small>'+fmt(y.c*y.s)+' kcal · '+fmt(y.p*y.s)+'g protein · CTP '+ctp(y.c,y.p)+'</small>'
    else{
      const C=c+y.c*y.s,P=p+y.p*y.s,arrow=' <i aria-hidden="true">→</i><span class="sr"> to</span> '
      panel.innerHTML='<span class="when">'+friendly(y.d)+' after this</span>'+
        '<span><small>CTP</small> '+(others.length&&p?ctp(c,p,g)+arrow:'')+(P?ctp(C,P,g):'—')+'</span>'+
        '<span><small>kcal</small> '+(others.length?kc(c)+arrow:'')+kc(C)+(g.cal?'<small>/'+kc(g.cal)+'</small>':'')+'</span>'+
        '<span><small>protein</small> '+(others.length?fmt(p)+arrow:'')+fmt(P)+'<small>/'+g.goal+'g</small></span>'+
        (q&&!y.p?'<span class="note">Counts as 0 g protein</span>':'')
    }
    if($('#unitNote'))$('#unitNote').textContent=y.u==='serving'?'':y.u
    const bookmark=$('.bookmark')
    if(bookmark){
      const marked=S.saved.some(item=>sameDish(item,y))
      bookmark.classList.toggle('marked',marked)
      bookmark.setAttribute('aria-pressed',String(marked))
    }
  }
  form.oninput=preview
  form.onchange=preview
  form.addEventListener('invalid',e=>{
    let d=e.target.closest('details')
    if(d)d.open=true
  },true)
  if(i>=0)D.querySelector('.danger').onclick=()=>{const j=at();if(j<0)return sheetError('This entry was already removed.');change(()=>store().splice(j,1),'Deleted')}
  let bigOk=false
  form.addEventListener('input',()=>{bigOk=false})
  for(const btn of D.querySelectorAll('[data-for="entry"]'))btn.onclick=()=>{if(ready(form))run(btn)}
  function run(submitter){
    let y
    try{y=read()}catch(e){return sheetError(e.message)}
    const copy=submitter?.value==='copy'
    // Soft check: very large servings are usually a typo (grams typed as servings).
    if(!copy&&!check&&!q&&y.s>50&&!y.measures?.length&&!bigOk){
      bigOk=true
      $('#preview').innerHTML='<small class="error">'+esc(y.s)+' servings is a lot. Tap again to log it anyway.</small>'
      return
    }
    if(check)return edit({c:y.c,p:y.p,n:y.n,s:y.s},'manual')
    if(copy||lib){delete y.d;delete y.m}
    if(copy&&S.saved.some(item=>sameDish(item,y))){
      $('.bookmark').classList.add('marked')
      $('#preview').textContent='Already in your library'
      return
    }
    if(copy){
      clearTimeout(timer);$('aside').innerHTML=''
      S.saved.push(mealSnapshot(y))
      const ok=save()
      if(!ok){S.saved.pop();$('#preview').textContent='Could not save in this browser';return}
            $('.bookmark').setAttribute('aria-pressed','true')
      $('.bookmark').classList.add('marked')
      $('#preview').textContent='Saved to library'
      return
    }
    const j=i>=0?at():-1
    if(i>=0&&j<0)return sheetError('This entry was removed in another tab.')
    const msg=lib?'Saved to library':j>=0?'Entry updated':'Added to '+y.m.toLowerCase()
    const was=[day,targetMeal]
    if(!lib){day=y.d;targetMeal=null;targetDay=null}
    if(!change(()=>{if(j>=0)store()[j]=y;else store().push(y)},msg))[day,targetMeal]=was
  }
  if(check){$('#s').min='0.001';selectSlot(0)}
  else preview()
  if(builder&&x.ingredientQuery)builder.open(-1,x.ingredientQuery)
  if(q||check)$('#c').focus()
}
function quickPlus(n){
  $('#c').value=+V('c')+n
  $('#c').dispatchEvent(new Event('input',{bubbles:true}))
}

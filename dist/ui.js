const mark='<svg width="29" height="29" aria-hidden="true" viewBox="0 0 32 32"><g fill="currentColor"><path d="M3 24 12 5h6L8 27H5a2 2 0 0 1-2-3Z"/><path d="M13 27 23 5h4a2 2 0 0 1 2 3L19 27Z" opacity=".72"/><circle cx="26" cy="24" r="3.5"/></g></svg>'
function go(n,carry=false){
  if(!carry){targetMeal=null;targetDay=null}
  // Search lives in the Log sheet now. go(1) keeps working for links and older callers.
  if(n===1){
    if(!carry){query='';category='';limit=30;sortBy=0}
    if(page===3||page===2||page===4){page=0;render()}
    return openLog(null,carry)
  }
  const oldPage=page
  page=n
  if(D.open)D.close()
  render()
  scrollTo(0,0)
  if(oldPage!==page){
    glide(page===4?$('#game'):$('main'),{opacity:[.6,1],transform:['translateY(8px)','translateY(0)']},.21)
    pulse($('nav .active svg'))
  }
}
const navItems=[['diary','Diary','go(0)',0],['trends','Trends','go(2)',2],['add','Log','add()'],['drive','Drive','go(4)',4],['settings','You','go(3)',3]]
function render(){
  pool=[]
  document.body.style.setProperty('--a',S.accent)
  document.body.className=(S.motion?'':'still ')+'page'+page
  $('#mast').innerHTML=''
  $('nav').innerHTML='<div class="logo" aria-hidden="true">'+mark+'<span>Ratio</span></div>'+navItems.map(([k,t,f,n])=>
    '<button type="button" data-page="'+(n??'log')+'" class="'+(k==='add'?'fab':n===page?'active':'')+'" onclick="'+f+'"'+(k==='add'?' aria-label="Log food"':'')+'>'+icon(k,k==='add'?28:23)+'<span>'+t+'</span></button>').join('')
  $('main').hidden=page===4
  $('#game').hidden=page!==4
  if(page===4){
    $('main').innerHTML=''
    openDrive()
  }else $('main').innerHTML=[home,home,trends,settings][page]()
  if(page!==4&&['#drive','#franchise'].includes(location.hash))history.replaceState(null,'',location.pathname+location.search)
  $('nav .active')?.setAttribute('aria-current','page')
  if($('#period'))$('#period').setAttribute('aria-label','Trend period')
  document.querySelectorAll('.filters button').forEach(b=>b.setAttribute('aria-pressed',String(b.classList.contains('primary'))))
  if(page===3)lunchAlerts.setup()
  remind()
}
function shiftDate(d,n){
  const x=new Date(d+'T12:00:00')
  x.setDate(x.getDate()+n)
  return [x.getFullYear(),String(x.getMonth()+1).padStart(2,'0'),String(x.getDate()).padStart(2,'0')].join('-')
}
function shiftDay(delta){
  day=shiftDate(day,delta)
  render()
  glide($('.dashboard'),{transform:['translateX('+(delta>0?14:-14)+'px)','translateX(0)'],opacity:[.65,1]})
}
function longDay(d){
  const f=friendly(d)
  return /^(Today|Yesterday)$/.test(f)?f:new Date(d+'T12:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',...(d.slice(0,4)===date().slice(0,4)?{}:{year:'numeric'})})
}
function dateStrip(){
  const d=new Date(day+'T12:00:00'),offset=(d.getDay()+6)%7
  const week=Array.from({length:7},(_,i)=>{
    const iso=shiftDate(day,i-offset),has=list(iso).length>0,here=new Date(iso+'T12:00')
    const name=here.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})+(iso===date()?', today':'')+(has?', has entries':'')
    return '<button aria-pressed="'+(iso===day)+'" aria-label="'+name+'" class="'+(iso===day?'selected ':'')+(iso===date()?'isToday ':'')+(has?'hasData':'')+'" onclick="shiftDay('+(i-offset)+')"><span>'+['M','T','W','T','F','S','S'][i]+'</span><strong>'+here.getDate()+'</strong></button>'
  }).join('')
  return '<header class="dayhead"><h1>'+longDay(day)+'</h1>'+(day===date()?'':B(icon('back',16)+'Today','day=date();render()','todayPill'))+
    '<label class="jump" title="Jump to date">'+icon('calendar',21)+
    '<input aria-label="Jump to date" type="date" value="'+day+'" onchange="if(this.value){day=this.value;render()}"></label></header>'+
    (S.week===false?'':'<div class="week">'+week+'</div>')
}
// Copy entries from the day before the viewed day: the whole day, or one meal.
function copyYesterday(i,confirmed=false){
  const from=shiftDate(day,-1),m=meals[i]
  const src=list(from).filter(x=>i==null||x.m===m)
  if(!src.length)return toast('Nothing to copy from '+friendly(from).toLowerCase(),false)
  const note=destinationNote(from,day)
  if(note&&!confirmed){
    sheet('Different targets','<p>To: '+esc(note)+'</p>',B('Copy '+src.length+(src.length===1?' item':' items'),'copyYesterday('+(i??'undefined')+',true)','primary wide'))
    return
  }
  const t=Date.now()
  if(!change(()=>{for(const x of src){const y={...x,d:day,t};delete y.id;S.log.push(y)}},'Added '+src.length+(src.length===1?' item':' items')+' from '+(m?m.toLowerCase()+', ':'')+friendly(from).toLowerCase()))return
}
function home(){
  const a=list(day),plan=planFor(day),yesterday=list(shiftDate(day,-1))
  const mealsHTML=(S.groups?meals:['All meals']).map((m,i)=>{
    const group=a.filter(x=>!S.groups||x.m===m),[cal,pro]=total(group),mode=S.groups?i:9
    const copy=S.groups&&a.length&&!group.length&&yesterday.some(x=>x.m===m)?B(icon('copy',15)+'Copy yesterday’s '+m.toLowerCase(),'copyYesterday('+i+')','textButton copyMeal'):''
    const sorted=S.groups?group:group.slice().sort((x,y)=>(x.t||0)-(y.t||0))
    return '<div class="group"><div class="groupTop">'+B('<span class="glyph tint'+mode+'">'+icon(S.groups?m:'meal',22)+'</span><span>'+m+
      (group.length?'<small>'+fmt(cal)+' kcal · '+fmt(pro)+'g P</small>':'')+'</span>','add('+mode+')','mealName')+
      (group.length?tool('save','Save '+m.toLowerCase()+' as a meal','bundle('+i+')'):'')+tool('add','Add to '+m,'add('+mode+')','circle')+'</div>'+
      sorted.map(x=>row(x)).join('')+copy+'</div>'
  }).join('')
  const empty=!a.length?'<div class="emptyDay"><p><strong>Nothing logged '+(day===date()?'yet':'for '+longDay(day))+'</strong>Tap ＋ on a meal or the Log button.</p>'+
    (yesterday.length?B(icon('copy',18)+'Copy yesterday · '+yesterday.length+(yesterday.length===1?' item':' items'),'copyYesterday()','copyDay'):'')+'</div>':''
  return '<div class="dayside">'+dateStrip()+'<section class="dashboard" aria-label="Day summary">'+summaryFor(plan,a)+proteinChip(day,a)+'</section>'+dayActions(a)+weeklyRecap()+watchSummary()+'</div>'+
    '<div class="logside"><header class="listhead"><h2>Meal log</h2>'+B(icon('copy',17)+'Copy / Move','transfer()','textButton batchOpen')+'</header>'+empty+'<section class="groups">'+mealsHTML+'</section>'+provenanceFooter(a)+weightRow(day)+'</div>'
}
// A day is incomplete when it is today or has fewer than two meals logged. Averages
// leave incomplete days out and say so.
function dayStats(d){
  const entries=list(d),t=total(entries),g=goalsFor(d),goal=g.goal
  const partial=entries.length>0&&(entries.some(x=>x.planned)||S.dayMarks?.[d]!=='complete'&&(d===date()||new Set(entries.map(x=>x.m)).size<2))
  return {d,entries,t,g,goal,partial,hit:entries.length>0&&t[1]>=goal}
}
function trends(){
  const days=Array.from({length:span},(_,i)=>date(-i)),opts=[...labels,'CTP']
  const series=days.map(d=>{
    const s=dayStats(d)
    s.value=!s.entries.length?null:metric===4?s.t[1]?s.t[0]/s.t[1]:null:s.t[metric]
    return s
  })
  const full=series.filter(x=>x.entries.length&&!x.partial),logged=series.filter(x=>x.entries.length)
  const now=goalsFor(date()),goalNow=metric===1?now.goal:metric===0?now.cal:metric===4?now.high:null
  const values=full.map(d=>d.value).filter(x=>x!=null)
  // One spike should not flatten every other bar: the scale stops near the 90th percentile.
  const sorted=series.map(d=>d.value).filter(x=>x!=null).sort((a,b)=>a-b)
  const cap=sorted.length?sorted[Math.min(sorted.length-1,Math.floor(sorted.length*.9))]*1.15:1
  const max=Math.max(1,cap,(goalNow||0)*1.1)
  const [c,p]=total(full.flatMap(d=>d.entries))
  const unit=metric===0?' kcal':metric===4?'':'g'
  const average=metric===4?(p?ctp(c,p,now):'—'):values.length?fmt(values.reduce((a,b)=>a+b,0)/values.length)+unit:'—'
  const hits=logged.filter(x=>x.hit).length
  const streak=loggingStreak(S,date())
  const ordered=series.slice().reverse()
  const bars=ordered.map(({d,value,entries,partial,hit})=>{
    const state=!entries.length?'none':partial?'partial':'full'
    const label=new Date(d+'T12:00').toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'})+': '+(value==null?'nothing logged':fmt(value)+unit+(partial?', incomplete':'')+(hit?', protein goal hit':''))
    return '<button class="'+state+(hit?' hit':'')+'" onclick="day=&quot;'+d+'&quot;;go(0)" aria-label="'+label+'" title="'+label+'"><i style="height:'+(value==null?0:Math.max(Math.min(value/max,1)*100,3))+'%"></i></button>'
  }).join('')
  const weekdays=span===7?'<div class="weekdays" aria-hidden="true">'+ordered.map(({d})=>'<span>'+(d===date()?'Today':new Date(d+'T12:00').toLocaleDateString('en-US',{weekday:'short'}).slice(0,2))+'</span>').join('')+'</div>':
    '<header><small>'+friendly(days.at(-1))+'</small><small>Today</small></header>'
  const goalLabel=metric===1?'Goal '+goalNow+'g':metric===0&&goalNow?'Goal '+fmt(goalNow):metric===4?'Yellow '+goalNow:''
  const mark=goalNow&&goalNow<=max?'<div class="goalMark" style="bottom:'+(goalNow/max*100)+'%"><span>'+goalLabel+'</span></div>':''
  return '<header class="heading"><h1>Trends</h1>'+pick('period',['7 days','30 days'],span+' days','span=parseInt(this.value);render()')+'</header>'+
    '<div class="filters rail">'+opts.map((o,j)=>B(o,'metric='+j+';render()',metric===j?'primary':'')).join('')+'</div>'+
    '<section class="chart"><small>'+(metric===4?'Combined CTP':'Daily average')+' · '+full.length+' complete '+(full.length===1?'day':'days')+(logged.length>full.length?' · '+(logged.length-full.length)+' incomplete left out':'')+'</small><b>'+average+'</b>'+
    '<div class="chartBox"><div class="bars">'+bars+'</div>'+mark+'</div>'+weekdays+
    '<div class="legend"><span><i></i>Complete</span><span><i class="lp"></i>Incomplete</span><span><i class="ln"></i>Not logged</span></div></section>'+
    '<div class="kpis"><div><strong>'+hits+'<small>/'+span+'</small></strong><small>Protein goal hit</small></div><div><strong>'+streak+'</strong><small>Day streak</small></div><div><strong>'+logged.length+'</strong><small>Days logged</small></div></div>'+
    weightPanel()+'<h3>History</h3><section class="days">'+series.map(({d,entries,t,g,goal,partial})=>'<button class="dayRow" onclick="day=&quot;'+d+'&quot;;go(0)"><span><strong>'+longDay(d)+(partial?'<span class="tag">Incomplete</span>':'')+'</strong>'+dayLabel(d,t[0])+
      (entries.length?'<small>'+fmt(t[0])+' kcal · '+fmt(t[1])+' / '+goal+'g protein</small><i class="mini" aria-hidden="true"><span style="width:'+Math.min(100,t[1]/goal*100)+'%"></span></i>':'')+
      '</span><span class="rowRatio">'+(entries.length?ctp(t[0],t[1],g):'<small>No entries</small>')+'</span></button>').join('')+'</section>'
}
function section(k,title,body){
  return '<details class="setting"><summary>'+icon(k)+title+icon('next',16)+'</summary><div class="settingBody">'+body+'</div></details>'
}
function toggle(k,label){
  return '<button role="switch" aria-checked="'+!!S[k]+'" class="switch" onclick="flip(this,&quot;'+k+'&quot;)">'+label+'<i></i></button>'
}
function flip(btn,k){
  clearTimeout(timer);$('aside').textContent=''
  S[k]=!S[k]
  btn.setAttribute('aria-checked',S[k])
  document.body.className=S.motion?'':'still'
  save()
}
function settings(){
  if(S.week==null)S.week=true
  return '<h1>You</h1>'+section('target','Goals & CTP','<form id="goalForm" data-enter=".applyGoals" onsubmit="return false"><div class="grid">'+
    ['goal','cal','low','high'].map((k,i)=>F(k,['Protein goal (g)','Calorie goal','Green through','Yellow through'][i],S[k],'number',i===1?'placeholder="Optional"':'required')).join('')+
    '</div><p id="warning">CTP above the yellow cutoff appears in red. Changes apply from today; earlier days keep their goals.</p>'+B('Apply goals',"ready('goalForm')&&goals()",'primary wide applyGoals')+'</form>')+
    section('clock','Push notifications',reminderSettings())+
    section('watch','Watch activity',watchSettings())+
    section('data','Cloud diary',diaryCloud.settings())+
    section('search','Food search',toggle('directOnly','Hide related foods')+'<p>By default, see similar dishes from other restaurants and USDA foods alongside direct matches.</p><label>Restaurant sort order<select id="menuOrder" onchange="S.menuOrder=this.selectedIndex;sortBy=S.menuOrder;save()">'+sorts.map((name,i)=>'<option '+(i===(S.menuOrder||0)?'selected':'')+'>'+name+'</option>').join('')+'</select></label>')+
    section('diary','Diary & logging',toggle('groups','Group by meal')+toggle('week','Week strip')+toggle('review','Review saved items first')+toggle('extra','Show carbs & fat')+'<button role="switch" aria-checked="'+(S.lateNight!==false)+'" class="switch" onclick="S.lateNight=S.lateNight===false;this.setAttribute(&quot;aria-checked&quot;,S.lateNight);save()">Food before 3 am counts for the day before<i></i></button>'+
      B('Manage saved foods','targetMeal=null;library()','wide'))+
    section('color','Appearance',toggle('motion','Motion')+toggle('quietWins','Skip celebrations')+toggle('bars','Progress dials')+
      '<p>Accent</p><div class="swatches">'+['#95f5ca','#c4fa65','#94cfff','#b6a5ff','#eeeeee'].map((c,i)=>'<button aria-pressed="'+(S.accent===c)+'" aria-label="'+['Mint','Lime','Sky','Iris','Pearl'][i]+'" style="--swatch:'+c+'" onclick="clearTimeout(timer);document.querySelector(&quot;aside&quot;).textContent=&quot;&quot;;S.accent=&quot;'+c+'&quot;;document.body.style.setProperty(&quot;--a&quot;,S.accent);document.querySelectorAll(&quot;.swatches button&quot;).forEach(b=>b.setAttribute(&quot;aria-pressed&quot;,String(b===this)));save()"></button>').join('')+'</div>')+
    section('data','Backup & export','<p>Your diary stays in this browser only. Clearing site data removes it, so back up now and then.'+(S.backedUp?' Last backup '+friendly(S.backedUp)+'.':'')+'</p>'+B(icon('data')+'Back up everything','backup()','wide')+B('Transfer Ratio','migration.open()','wide')+B('Restore a backup','restore()','wide')+B('Export CSV for spreadsheets','csv()','wide'))+
    section('info','About Ratio','<p>CTP is calories divided by protein in grams. Lower is better. Unknown carbs or fat leave totals blank.</p><p>Menus are US snapshots. Archive foods and extra protein portions are estimates. No automatic device sync, AI, label scans or live recipe lookup.</p>')
}
const driveFiles=['bank.js','fixtures.js','franchise.js','drive.js']
let driveLoading=false
async function openDrive(){
  if(driveLoading)return
  if(!driveFiles.length){
    if($('#seasonHub'))Franchise.open()
    else if($('#situation'))lobby(practice)
    return
  }
  driveLoading=true
  $('#game').innerHTML='<h1>The Drive</h1><p>Loading NFL trivia…</p>'
  try{
    while(driveFiles.length){
      await new Promise((resolve,reject)=>{
        const script=document.createElement('script')
        script.src=driveFiles[0]
        script.onload=resolve
        script.onerror=reject
        document.head.append(script)
      })
      driveFiles.shift()
    }
  }catch{
    $('#game').innerHTML='<p>Couldn’t load the game.</p>'+B('Try again','openDrive()','wide')
  }finally{driveLoading=false}
}
if(['#drive','#franchise'].includes(location.hash))page=4
// Laptop shortcuts: / searches, n opens Log, arrow keys change the diary day.
document.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing||D.open||e.target.closest?.('input,select,textarea,[contenteditable]'))return
  if(page===4)return
  if(e.key==='/'){e.preventDefault();openLog(null,false);$('#query').focus()}
  else if(e.key==='n'){e.preventDefault();add()}
  else if(page===0&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){e.preventDefault();shiftDay(e.key==='ArrowLeft'?-1:1)}
})
upgrade()
if(location.hash==='#notifications')page=3
render()
if(location.hash==='#notifications'){
 const panel=$('#reminderSettings').closest('details')
 panel.open=true
 panel.scrollIntoView?.()
 history.replaceState(null,'',location.pathname+location.search)
}
startSetup()

if(location.hash==='#transfer'){history.replaceState(null,'',location.pathname);migration.open()}

function notificationRoute(route){
 const i=['breakfast','lunch','dinner','snacks','diary','franchise'].indexOf(route)
 if(i<0||D.open)return
 day=date()
 if(i===5){location.hash='franchise';go(4);if(typeof Franchise!=='undefined')Franchise.open();return}
 go(0);if(i<4)add(i)
}
if(/^#(breakfast|lunch|dinner|snacks|diary)$/.test(location.hash)){
 const route=location.hash.slice(1)
 history.replaceState(null,'',location.pathname);notificationRoute(route)
}
navigator.serviceWorker?.addEventListener('message',e=>notificationRoute(e.data))
lunchAlerts.sync()

if(location.hash==='#watch'){history.replaceState(null,'',location.pathname);watchImport()}

if(!D.open&&page===0)startWelcome()
diaryCloud.start()

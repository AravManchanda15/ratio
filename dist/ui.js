const mark='<svg width="29" height="29" aria-hidden="true" viewBox="0 0 32 32"><g fill="currentColor"><path d="M3 24 12 5h6L8 27H5a2 2 0 0 1-2-3Z"/><path d="M13 27 23 5h4a2 2 0 0 1 2 3L19 27Z" opacity=".72"/><circle cx="26" cy="24" r="3.5"/></g></svg>'
function go(n,carry=false){
  if(!carry)targetMeal=null
  if(page===1&&n===1&&!carry){query='';category='';limit=30;sortBy=0}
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
function render(){
  pool=[]
  document.body.style.setProperty('--a',S.accent)
  document.body.className=S.motion?'':'still'
  $('#mast').innerHTML='<div class="logo">'+mark+'Ratio</div>'+B(icon('check',19)+'Check',"edit({},'check')",'checkFood')+tool(page===3?'close':'settings',page===3?'Close settings':'Settings',page===3?'go(0)':'go(3)','circle')
  $('nav').innerHTML=[['diary','Diary','go(0)',0],['search','Search','go(1)',1],['add','Log','add()'],['trends','Trends','go(2)',2],['drive','Drive','go(4)',4]].map(([k,t,f,n])=>
    B(icon(k,k==='add'?29:23)+'<span>'+t+'</span>',f,k==='add'?'fab':n===page?'active':'')).join('')
  $('main').hidden=page===4
  $('#game').hidden=page!==4
  if(page===4){
    $('main').innerHTML=''
    openDrive()
  }else $('main').innerHTML=[home,search,trends,settings][page]()
  if(page!==4&&['#drive','#franchise'].includes(location.hash))history.replaceState(null,'',location.pathname+location.search)
  $('nav .active')?.setAttribute('aria-current','page')
  if($('#period'))$('#period').setAttribute('aria-label','Trend period')
  document.querySelectorAll('.filters button').forEach(b=>b.setAttribute('aria-pressed',String(b.classList.contains('primary'))))
  if(page===3)lunchAlerts.setup()
  if(page===1)find()
  remind()
}
function shiftDay(delta){
  let d=new Date(day+'T12:00:00')
  d.setDate(d.getDate()+delta)
  day=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
  render()
  glide($('.dashboard'),{transform:['translateX('+(delta>0?14:-14)+'px)','translateX(0)'],opacity:[.65,1]})
}
function dateStrip(){
  const d=new Date(day+'T12:00:00'),offset=(d.getDay()+6)%7
  const week=Array.from({length:7},(_,i)=>{
    let here=new Date(d)
    here.setDate(d.getDate()+i-offset)
    let iso=new Date(+here-here.getTimezoneOffset()*60000).toISOString().slice(0,10)
    return '<button aria-pressed="'+(iso===day)+'" aria-label="'+iso+'" class="'+(iso===day?'selected ':'')+(list(iso).length?'hasData':'')+'" onclick="shiftDay('+(i-offset)+')"><span>'+['M','T','W','T','F','S','S'][i]+'</span><strong>'+here.getDate()+'</strong></button>'
  }).join('')
  return '<header class="dayhead"><h1>'+friendly(day)+'</h1>'+(day===date()?'':B('Today','day=date();render()','textButton'))+
    '<label class="jump">'+d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})+icon('calendar',17)+
    '<input aria-label="Jump to date" type="date" value="'+day+'" onchange="if(this.value){day=this.value;render()}"></label></header>'+
    (S.week===false?'':'<div class="week">'+week+'</div>')
}
function gauge(name,num,sub,fraction,color){
  const stroke='<path pathLength="100" d="M20 80a42 42 0 1 1 60 0"'
  const graphic='<svg viewBox="0 0 100 90" fill="none" stroke-width="5.8" stroke-linecap="round" aria-hidden="true">'+
    stroke+' stroke="#373d40"/>'+(fraction==null?stroke+' stroke="var(--tone)" stroke-width="2" stroke-dasharray="0.1 5.45" opacity=".7"/>':
      stroke+' stroke="var(--tone)" stroke-dasharray="'+Math.max(.1,Math.min(100,100*fraction))+' 101" class="meter"/>')+'</svg>'
  return '<div class="stat" style="--tone:'+color+'"><div class="label">'+name+'</div><div class="face">'+(S.bars?graphic:'')+
    '<strong class="'+(num.replace(/<[^>]*>/g,'').length>=6?'smallNum':'')+'">'+num+'</strong></div><small>'+sub+'</small></div>'
}
function home(){
  const a=list(day),[c,p,h,f]=total(a),plan=planFor(day),g=plan.type===2?plan.pack:S.goal,k=S.cal,r=p?c/p:null
  const protein=gauge(p>g?'Protein over':'Protein left',fmt(Math.abs(g-p))+'<em>g</em>',fmt(p)+' / '+g+'g',p/g,'var(--a)')
  const ratio=gauge('Daily CTP',p?ctp(c,p):'—',p?'Lower is better':'no protein',p?Math.min(r/(S.high*1.5||1),1):null,
      !p?'#a3aab2':r<=S.low?'#92efb9':r<=S.high?'#ffd275':'#ff8888')
  const calories=gauge('Calories',fmt(c),k?fmt(Math.abs(k-c))+(c>k?' over':' left'):'kcal eaten',k?c/k:null,'#b6a5ff')
  const mealsHTML=(S.groups?meals:['All meals']).map((m,i)=>{
    const group=a.filter(x=>!S.groups||x.m===m),[cal,pro]=total(group),mode=S.groups?i:9
    return '<div class="group"><div class="groupTop">'+B('<span class="glyph tint'+mode+'">'+icon(S.groups?m:'meal',22)+'</span><span>'+m+
      (group.length?'<small>'+fmt(cal)+' kcal · '+fmt(pro)+'g protein</small>':'')+'</span>','add('+mode+')','mealName')+
      (group.length?tool('save','Save as meal','bundle('+i+')'):'')+tool('add','Add to '+m,'add('+mode+')','circle')+'</div>'+
      group.map(x=>row(x)).join('')+'</div>'
  }).join('')
  return dateStrip()+modeSwitch(plan.type)+'<section class="dashboard">'+summaryFor(plan,a,protein,ratio,calories)+
    (S.extra?'<div class="minor"><span>Carbs &nbsp; '+(h==null?'':fmt(h)+'g')+'</span><span>Fat &nbsp; '+(f==null?'':fmt(f)+'g')+'</span></div>':'')+
    '</section>'+watchSummary()+'<div class="grid shortcuts">'+B(icon('bolt',18)+'Quick calories','targetMeal=null;quick()')+B(icon('save',18)+'Saved foods','targetMeal=null;library()')+
    '</div><header class="listhead"><h2>Meal log</h2>'+B(icon('copy',17)+'Copy / Move','transfer()','textButton batchOpen')+B(icon('search',18)+'Find food','targetMeal=null;startSearch()','textButton')+'</header><section class="groups">'+mealsHTML+'</section>'
}
function trends(){
  const days=Array.from({length:span},(_,i)=>date(-i)),opts=[...labels,'CTP']
  const series=days.map(d=>{
    const entries=list(d),t=total(entries)
    const value=!entries.length?null:metric===4?t[1]?t[0]/t[1]:null:t[metric]
    return {d,entries,t,value}
  })
  const max=Math.max(1,...series.map(d=>d.value))
  const values=series.map(d=>d.value).filter(x=>x!=null)
  const [c,p]=total(series.flatMap(d=>d.entries))
  const average=metric===4?(p?ctp(c,p):'no protein'):values.length?fmt(values.reduce((a,b)=>a+b,0)/values.length)+(metric?'g':' kcal'):'—'
  const bars=series.slice().reverse().map(({d,value},i)=>'<button onclick="day=date('+(1+i-span)+');go(0)" aria-label="'+d+' '+(value==null?'No data':fmt(value))+'"><i style="height:'+
    (value==null?0:Math.max(value/max*100,2))+'%"></i></button>').join('')
  return '<header class="heading"><h1>Trends</h1>'+pick('period',['7 days','30 days'],span+' days','span=parseInt(this.value);render()')+'</header>'+
    '<div class="filters rail">'+opts.map((o,j)=>B(o,'metric='+j+';render()',metric===j?'primary':'')).join('')+'</div>'+
    '<section class="chart"><small>'+(metric===4?'Combined CTP':'Daily average')+' · '+series.filter(x=>x.entries.length).length+' days logged</small><b>'+average+'</b>'+
    '<div class="bars">'+bars+'</div><header><small>'+friendly(days.at(-1))+'</small><small>Today</small></header></section>'+
    '<h3>History</h3><section class="days">'+series.map(({d,entries,t},i)=>'<button class="dayRow" onclick="day=date(-'+i+');go(0)"><span><strong>'+friendly(d)+'</strong>'+dayLabel(d,t[0])+
      (entries.length?'<small>'+fmt(t[0])+' kcal · '+fmt(t[1])+'g P'+(t[2]!=null?' · '+fmt(t[2])+'g C':'')+(t[3]!=null?' · '+fmt(t[3])+'g F':'')+'</small>':'')+
      '</span><span>'+(entries.length?ctp(...t):'<small>No entries</small>')+'</span></button>').join('')+'</section>'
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
  return '<h1>Settings</h1>'+section('target','Goals & CTP','<form onsubmit="event.preventDefault();goals()"><div class="grid">'+
    ['goal','cal','low','high'].map((k,i)=>F(k,['Protein goal (g)','Calorie goal','Green through','Yellow through'][i],S[k],'number',i===1?'placeholder="Optional"':'required')).join('')+
    '</div><p id="warning">CTP above the yellow cutoff appears in red.</p><button class="primary wide">Apply goals</button></form>')+
    section('calendar','Day targets', '<p>Choose a target for '+friendly(day)+'. Change day types from your diary.</p>'+B('Cut · burn and deficit','planEditor(1)','wide')+B('Protein Pack · protein target','planEditor(2)','wide'))+
    section('clock','Push notifications',reminderSettings())+
    section('watch','Watch activity',watchSettings())+
    section('data','Cloud diary',diaryCloud.settings())+
    section('search','Food search',toggle('directOnly','Hide related foods')+'<p>By default, see similar dishes from other restaurants and USDA foods alongside direct matches.</p><label>Restaurant sort order<select id="menuOrder" onchange="S.menuOrder=this.selectedIndex;sortBy=S.menuOrder;save()">'+sorts.map((name,i)=>'<option '+(i===(S.menuOrder||0)?'selected':'')+'>'+name+'</option>').join('')+'</select></label>')+
    section('diary','Diary & logging',toggle('groups','Group by meal')+toggle('week','Week strip')+toggle('review','Review saved items first')+toggle('extra','Show carbs & fat')+
      B('Manage saved foods','targetMeal=null;library()','wide')+B('Edit past days','go(2)','wide'))+
    section('color','Appearance',toggle('motion','Motion')+toggle('quietWins','Skip celebrations')+toggle('bars','Progress dials')+
      '<p>Accent</p><div class="swatches">'+['#95f5ca','#c4fa65','#94cfff','#b6a5ff','#eeeeee'].map((c,i)=>'<button aria-label="'+['Mint','Lime','Sky','Iris','Pearl'][i]+'" style="--swatch:'+c+'" onclick="clearTimeout(timer);document.querySelector(&quot;aside&quot;).textContent=&quot;&quot;;S.accent=&quot;'+c+'&quot;;document.body.style.setProperty(&quot;--a&quot;,S.accent);save()"></button>').join('')+'</div>')+
    section('data','Data & export','<p>Your local diary stays in this browser. Cloud diary is optional. Clearing site data removes it. CSV includes your logged entries.</p>'+B(icon('copy')+'Transfer Ratio','migration.open()','wide')+B(icon('data')+'Export CSV','csv()','wide'))+
    section('target','The Drive','<button onclick="go(4)">Play NFL trivia</button><p>Practice, play a Regular drive or start a Franchise season.</p>')+
    section('info','About Ratio','<p>CTP is calories divided by protein in grams. Lower is better. Unknown carbs or fat leave totals blank.</p><p>Menus are US snapshots. Archive foods and extra protein portions are estimates. No automatic device sync, AI, label scans or live recipe lookup.</p>')
}
const driveFiles=['bank.js','perks.js','fixtures.js','franchise.js','drive.js']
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
 if(i===5){go(4);if(typeof Franchise!=='undefined')Franchise.open();return}
 go(0);if(i<4)add(i)
}
if(/^#(breakfast|lunch|dinner|snacks|diary)$/.test(location.hash)){
 const route=location.hash.slice(1)
 history.replaceState(null,'',location.pathname);notificationRoute(route)
}
navigator.serviceWorker?.addEventListener('message',e=>notificationRoute(e.data))
lunchAlerts.sync()

if(location.hash==='#watch'){history.replaceState(null,'',location.pathname);watchImport()}

diaryCloud.start()

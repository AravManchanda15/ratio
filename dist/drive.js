// The Drive: lobby, game screens and Locker room. Rules live in game/engine.js, questions in game/questions.js.
var practice=true
const Drive=(()=>{
 const main=document.querySelector('#game')
 const E=()=>Engine
 let host=null,sit=0,mode=0,ui={},dataReady=null,pending=null,lockerTab='report'
 const h=t=>esc(t)
 const ord=n=>['','1st','2nd','3rd','4th'][n]||n+'th'
 const clock=t=>Math.floor(t/60)+':'+String(t%60).padStart(2,'0')
 const today=()=>date()
 const btn=(label,a,cls='',attrs='')=>'<button type="button" class="'+cls+'" data-a="'+a+'" '+attrs+'>'+label+'</button>'
 // ---------- Loading ----------
 function load(src){
  return new Promise((ok,fail)=>{const el=document.createElement('script');el.src=src;el.onload=ok;el.onerror=fail;document.head.append(el)})
 }
 async function boot(){
  try{
   for(const [g,f] of [['Q','game/questions.js'],['Engine','game/engine.js'],['Profile','game/profile.js']])if(typeof window[g]==='undefined')await load(f)
  }catch{main.innerHTML='<p>Couldn’t load the game.</p>'+btn('Try again','boot','wide');return}
  if(location.hash==='#franchise')return Franchise.open()
  lobby(practice)
  data()
 }
 function data(){
  if(typeof DRIVE_DATA!=='undefined')return dataReady=Promise.resolve()
  return dataReady||=load('game/data.js').catch(e=>{dataReady=null;throw e})
 }
 async function ready(then){
  if(typeof DRIVE_DATA==='undefined'){
   main.innerHTML='<h1>The Drive</h1><p>Loading the film room…</p>'
   try{await data()}catch{main.innerHTML='<p>Couldn’t load game data.</p>'+btn('Try again','lobby','wide');return}
  }
  then()
 }
 // ---------- Lobby ----------
 function modeNav(active){
  return '<h1>The Drive</h1><p class="tag">NFL 2010–25 · 10 FORMATS · OFFENSE, DEFENSE & CLOCK</p>'+
  '<div class="split" role="group" aria-label="Game mode">'+['Practice','Regular','Franchise'].map((name,i)=>
  '<button type="button" aria-pressed="'+(active===i)+'" class="'+(active===i?'primary':'')+'" data-a="mode:'+i+'">'+name+'</button>').join('')+'</div>'
 }
 function dailySit(d){return Q.hash('daily',d)%13}
 function dailyCard(){
  const d=today(),done=Profile.daily(d),t=E().SITUATIONS[dailySit(d)],streak=Profile.dailyStreak(d)
  return '<section class="daily"><div class="row"><span class="tag">DAILY DRIVE · '+d.slice(5).replace('-','/')+'</span><small>'+(streak?streak+'-day streak':'Same drive for everyone')+'</small></div>'+
   '<h2>'+t.name+'</h2><p>'+t.blurb+' No perks, cards or staff.</p>'+
   (done?'<p class="dailyResult"><strong>'+h(done.line)+'</strong><br><span class="gridline">'+h(done.grid)+'</span></p>'+btn('Copy result','share','wide')+btn('Replay for fun','daily','wide'):btn('Play today’s drive','daily','primary wide'))+'</section>'
 }
 function lobby(p=practice){
  practice=p;mode=p?0:1
  if(typeof Engine==='undefined')return boot()
  const t=E().SITUATIONS[sit],hand=Profile.hand(),st=Profile.staff()
  let html=modeNav(mode)
  if(host&&host.s.phase!=='final'&&host.kind!=='franchise')html+='<section class="resume"><div class="row"><span><strong>'+h(host.s.name)+'</strong><br><small>'+scoreLine(host.s)+' · '+clock(host.s.clock)+' left</small></span>'+btn('Resume','resume','primary')+'</div></section>'
  html+=dailyCard()+
   '<section><label class="stack">Game situation<select id="situation" data-change="sit">'+E().SITUATIONS.map((s,i)=>'<option value="'+i+'" '+(i===sit?'selected':'')+'>'+s.name+'</option>').join('')+'</select></label>'+
   '<p class="blurb"><strong>'+t.blurb+'</strong><br>'+E().yardText(t.ball)+' · '+clock(t.clock)+' · '+t.to+' timeout'+(t.to===1?'':'s')+(t.poss==='them'?' · You’re on defense':t.full?' · Offense and defense':'')+'</p>'+
   btn('Kick off','start','primary wide')+btn('Surprise me','surprise','wide')+'</section>'+
   '<section class="locker"><div class="row"><strong>Game day</strong>'+btn('Locker room ›','locker','textButton')+'</div>'+
   '<div class="hand">'+[0,1,2].map(i=>hand[i]?'<span class="card mini f'+hand[i].fam+'"><b>'+h(hand[i].name)+'</b><small>'+hand[i].fam+' · L'+hand[i].lvl+'</small></span>':'<span class="card mini empty"><small>Empty slot</small></span>').join('')+'</div>'+
   '<small>OC '+E().STAFF.oc[st.oc].name+' · DC '+E().STAFF.dc[st.dc].name+'</small></section>'+
   '<div id="perks">'+getPerks(p).html+'</div>'+rules()
  main.innerHTML=html
 }
 function rules(){
  return '<details class="rules"><summary>How to play</summary>'+
  '<p><strong>Call a play, then answer.</strong> Run is an Over/Under or stat duel worth 4–7 yards. A miss gets stuffed. Short pass is four choices for 8–13 yards. A miss is incomplete. Deep shot is Who am I, Name 3 of 6 or Match the lines for up to 45 yards. Fewer clues earns more, and a miss against two-high safeties is intercepted. Trick play is Put in order, once per possession, for 30+ yards. A miss is a fumble.</p>'+
  '<p><strong>Read the defense.</strong> Each snap shows a look that changes the yardage. Downs and distance are real. Gain the line to gain to get a first down.</p>'+
  '<p><strong>Manage the clock.</strong> Runs and completions keep the clock running, and that time comes off before your next snap. Use a timeout or a spike to save it. Incompletions stop the clock. The two-minute warning stops it once.</p>'+
  '<p><strong>Kick or go.</strong> Field goal odds are real NFL make rates by distance, 2015–25. Punts net the league-average 41 yards. Extra points use the real 94.4% rate.</p>'+
  '<p><strong>Defense.</strong> Read their formation, call Run fit, Zone, Deep help or Blitz, then answer. A right read plus a right answer makes a big play.</p>'+
  '<p><strong>Cards and staff.</strong> Right answers can earn that player’s card. Put three in your hand and play each once a game. Milestones unlock new coordinators.</p>'+
  '<p>All facts are generated from <a href="https://github.com/nflverse/nflverse-data">nflverse</a> data for 2010–2025 regular seasons and playoffs.</p></details>'
 }
 // ---------- Locker room ----------
 function locker(tab=lockerTab){
  lockerTab=tab
  const P=Profile.data,tabs=[['report','Report'],['cards','Cards'],['staff','Staff'],['film','Film']]
  let html='<div class="row">'+btn('‹ The Drive','lobby','textButton')+'</div><h1>Locker room</h1><div class="split" role="tablist">'+
   tabs.map(([k,l])=>'<button type="button" role="tab" aria-selected="'+(k===tab)+'" class="'+(k===tab?'primary':'')+'" data-a="tab:'+k+'">'+l+'</button>').join('')+'</div>'
  if(tab==='report'){
   const pct=r=>r&&r[0]?Math.round(r[1]/r[0]*100)+'%':'—'
   const rows=(obj,label=k=>k)=>Object.entries(obj).sort((a,b)=>b[1][0]-a[1][0]).map(([k,r])=>'<div class="row stat"><span>'+label(k)+'</span><span class="bar"><i style="width:'+(r[0]?r[1]/r[0]*100:0)+'%"></i></span><strong>'+pct(r)+'</strong><small>'+r[0]+'</small></div>').join('')||'<p>No snaps yet.</p>'
   const teams=Object.entries(P.stats.team).filter(([,r])=>r[0]>=3).map(([k,r])=>[k,r[1]/r[0],r[0]]).sort((a,b)=>b[1]-a[1])
   html+='<section><div class="kpis"><span><b>'+P.answered+'</b><small>answers</small></span><span><b>'+P.best+'</b><small>best streak</small></span><span><b>'+P.games.W+'–'+P.games.L+(P.games.T?'–'+P.games.T:'')+'</b><small>record</small></span><span><b>'+P.td+'</b><small>TD drives</small></span></div></section>'+
    '<section><h2>By format</h2>'+rows(P.stats.f,k=>Q.FORMAT_NAMES[k]||k)+'</section>'+
    '<section><h2>By era</h2>'+rows(P.stats.era)+'</section>'+
    '<section><h2>By play</h2>'+rows(P.stats.play,k=>({run:'Run',short:'Short pass',deep:'Deep shot',trick:'Trick play',def:'Defense',two:'Two-point',ot:'Overtime'})[k]||k)+'</section>'+
    (teams.length?'<section><h2>Teams</h2><p>Best: '+teams.slice(0,3).map(t=>Q.NAMES[t[0]]+' '+Math.round(t[1]*100)+'%').join(' · ')+'</p><p>Blind spots: '+teams.slice(-3).reverse().map(t=>Q.NAMES[t[0]]+' '+Math.round(t[1]*100)+'%').join(' · ')+'</p></section>':'')+
    '<section><label class="stack">Favorite team · more questions about them on offense<select data-change="lean"><option value="">No preference</option>'+Object.keys(Q.NAMES).sort((a,b)=>Q.NAMES[a].localeCompare(Q.NAMES[b])).map(t=>'<option value="'+t+'" '+(P.lean===t?'selected':'')+'>'+Q.NAMES[t]+'</option>').join('')+'</select></label></section>'
  }else if(tab==='cards'){
   const list=Profile.cardList(),hand=P.hand
   html+='<p>'+list.length+' cards. Tap up to three for your game-day hand. Duplicates level a card up at 2 and 5 copies.</p>'+
    '<p class="small">QB: remove wrong options. RB: run bonus and no loss. WR/TE: bonus yards on a catch. Defender: a miss still holds on defense.</p>'+
    (list.length?'<div class="cards">'+list.map(c=>'<button type="button" class="card f'+c.fam+(hand.includes(c.p)?' inHand':'')+'" aria-pressed="'+hand.includes(c.p)+'" data-a="hand:'+c.p+'"><span class="pos">'+h(c.pos)+'</span><b>'+h(c.name)+'</b><small>'+h(c.line)+'</small><span class="lvl">L'+c.lvl+' · ×'+c.n+'</span></button>').join('')+'</div>':
     '<p>Answer player questions correctly to collect cards. Who am I always pays a card.</p>')
  }else if(tab==='staff'){
   for(const [side,label] of [['oc','Offensive coordinator'],['dc','Defensive coordinator']]){
    html+='<section><h2>'+label+'</h2>'+Profile.staffStatus(side).map(x=>{const st=E().STAFF[side][x.k]
     return '<button type="button" class="wide staff'+(x.on?' on':'')+'" aria-pressed="'+x.on+'" '+(x.open?'':'disabled ')+'data-a="staff:'+side+':'+x.k+'"><span>'+st.name+'<small>'+st.text+'</small></span><small>'+(x.on?'Hired':x.open?'Hire':'🔒 '+x.need)+'</small></button>'}).join('')+'</section>'
   }
  }else{
   html+=P.film.length?P.film.map(f=>'<section class="film"><span class="tag">'+h(f.tag)+'</span><p><strong>'+h(f.q)+'</strong></p><p class="yes">'+h(f.a)+'</p><small>'+h(f.why)+'</small></section>').join(''):'<p>Your misses land here with the right answer.</p>'
  }
  main.innerHTML=html;scrollTo(0,0)
 }
 // ---------- Starting games ----------
 function opponent(seed,not){const t=Object.keys(Q.NAMES).filter(x=>x!==not);return t[seed%t.length]}
 function start(kind,extra={}){
  ready(()=>{
   const seed=kind==='daily'?Q.hash('daily',today()):(Math.random()*2**32)>>>0
   const i=kind==='daily'?dailySit(today()):sit
   const perks=kind==='daily'?{preview:false,audible:false,half:false}:getPerks(practice)
   const P=Profile.data
   const s=E().create(E().situation(i,{mode:kind,seed,opp:opponent(seed,P.lean),lean:P.lean,perks:{preview:perks.preview,audible:perks.audible,half:perks.half},
    hand:kind==='daily'?[]:Profile.hand(),staff:kind==='daily'?{}:Profile.staff(),...extra}))
   host={kind,s,title:kind==='daily'?'Daily drive':E().SITUATIONS[i].name,counted:kind==='daily'&&!Profile.daily(today())}
   ui={};render(true)
  })
 }
 // ---------- In-game rendering ----------
 const teamName=s=>s.team?Q.NAMES[s.team]:'You'
 const oppName=s=>s.opp?Q.NAMES[s.opp]:'Opponent'
 function scoreLine(s){return teamName(s)+' '+s.score[0]+'–'+s.score[1]+' '+oppName(s)}
 function board(s){
  const tos=(n,max)=>'<span class="tos" aria-label="'+n+' timeouts">'+Array.from({length:max},(_,i)=>'<i class="'+(i<n?'on':'')+'"></i>').join('')+'</span>'
  return '<div class="board" role="group" aria-label="Scoreboard">'+
   '<div class="side'+(s.poss==='us'?' ball':'')+'"><small>'+h(teamName(s))+'</small><b>'+s.score[0]+'</b>'+tos(s.to[0],Math.max(3,s.to[0]))+'</div>'+
   '<div class="mid"><b class="clock'+(s.clock<=30&&s.clock>0?' urgent':'')+'">'+clock(s.clock)+'</b><small>4TH</small></div>'+
   '<div class="side them'+(s.poss==='them'?' ball':'')+'"><small>'+h(oppName(s))+'</small><b>'+s.score[1]+'</b>'+tos(s.to[1],3)+'</div></div>'
 }
 const X=y=>(8+y*.84).toFixed(2)+'%'
 function field(s){
  const us=s.poss==='us',los=us?s.ball:100-s.ball,first=us?Math.min(100,s.ball+s.togo):Math.max(0,100-s.ball-s.togo)
  const marks=[10,20,30,40,50,60,70,80,90].map(n=>'<span style="left:'+X(n)+'">'+Math.min(n,100-n)+'</span>').join('')
  return '<div id="field" class="'+(us?'off':'def')+'" aria-hidden="true"><em class="ez l"></em><em class="ez r"></em>'+marks+
   (us?'<i class="fg" style="left:'+X(62)+'"></i>':'')+'<i class="los" style="left:'+X(los)+'"></i>'+(s.togo<100-s.ball?'<i class="first" style="left:'+X(first)+'"></i>':'')+
   '<b class="ball" style="left:'+X(los)+'"></b></div>'
 }
 function spot(s){
  const b=s.ball,g=s.togo>=100-b
  if(s.poss==='us')return ord(s.down)+' & '+(g?'Goal':s.togo)+' · '+E().yardText(b)
  return ord(s.down)+' & '+(g?'Goal':s.togo)+' · '+(b<50?'Their '+b:b===50?'Midfield':'Your '+(100-b))
 }
 function header(s){
  return '<div class="gHead">'+btn('‹ Exit','exit','textButton')+'<span class="tag">'+h(host.title)+(host.kind==='franchise'?'':' · '+(host.kind==='daily'?'DAILY':practice?'PRACTICE':'REGULAR'))+'</span></div>'+board(s)
 }
 function range(s,k){
  const L=E().LOOKS[s.look],oc=s.staff.oc
  if(k==='run'){const a=Math.max(1,4+L.run+(oc==='ground'?1:0)),b=Math.max(a,7+L.run+(oc==='ground'?1:0));return [a+'–'+b+' yd',oc==='ground'?'Miss: no gain':'Miss: stuffed']}
  if(k==='short')return [(8+L.short+(oc==='west'?2:0))+'–'+(13+L.short+(oc==='west'?2:0))+' yd','Miss: incomplete']
  if(k==='deep')return ['Up to '+(45+L.deep+(oc==='air'?5:0))+' yd',L.pick?'Miss: INTERCEPTED':'Miss: incomplete']
  return ['30–40 yd','Miss: FUMBLE']
 }
 function convert(s,k){
  const r=Profile.playRate(k),rate=r==null?.5:r,togo=s.togo
  const share=k==='run'?Math.max(0,Math.min(1,(7+E().LOOKS[s.look].run-togo+1)/4)):k==='short'?Math.max(0,Math.min(1,(13+E().LOOKS[s.look].short-togo+1)/6)):k==='deep'?1:1
  return {p:rate*share,rate,known:r!=null}
 }
 function fourthPanel(s){
  const f=E().fourth(s),a=E().actions(s)
  const best=['run','short','deep'].map(k=>[k,convert(s,k)]).sort((x,y)=>y[1].p-x[1].p)[0]
  const go='<div><strong>Go for it</strong><small>Best odds: '+E().PLAYS[best[0]].name+' ≈ '+Math.round(best[1].p*100)+'% to convert'+(best[1].known?' (your '+Math.round(best[1].rate*100)+'% hit rate)':' (no history yet, assumes 50%)')+'</small></div>'
  const fg=a.includes('fg')?'<div><strong>Field goal · '+f.dist+' yd</strong><small>'+Math.round(f.make*100)+'% league make rate · '+f.ep+' expected points</small></div>':''
  const pt=a.includes('punt')?'<div><strong>Punt</strong><small>Net '+f.punt+' yd. They start near their '+Math.max(20,100-Math.min(100,s.ball+f.punt))+'</small></div>':''
  return '<section class="fourth"><span class="tag">'+(s.down===4?'FOURTH-DOWN DECISION':'KICK OPTION')+'</span>'+(s.down===4?go:'')+fg+pt+'</section>'
 }
 function callView(s){
  const a=E().actions(s),L=E().LOOKS[s.look],need=E().lead(s)
  let html=field(s)+'<div class="row spot"><strong>'+spot(s)+'</strong><span class="look" title="'+h(L.tell)+'">'+L.name+'</span></div><p class="tell">'+L.tell+'</p>'
  if(s.pending)html+='<p class="pending'+(s.pending>=s.clock?' urgent':'')+'">Clock running · '+clock(Math.min(s.pending,s.clock))+' comes off before the snap'+(s.pending>=s.clock?'. Time expires unless you stop it.':'.')+'</p>'
  if(s.events.includes('two-minute'))html+='<p class="pending">Two-minute warning. Clock stopped.</p>'
  html+='<div class="plays">'+Object.entries(E().PLAYS).map(([k,p])=>{
   const [gain,risk]=range(s,k),off=!a.includes('play:'+k),o=s.offer[k]
   return '<button type="button" class="play p'+k+'" data-a="play:'+k+'" '+(off?'disabled':'')+'><span class="pn">'+p.name+'</span><strong>'+gain+'</strong><small class="'+(/INTER|FUMBLE/.test(risk)?'no':'')+'">'+risk+'</small><small class="fmt">'+(off?'Used this drive':s.perks.preview&&o?h(qtag(o)):p.fmt)+'</small></button>'}).join('')+'</div>'
  const tools=[]
  if(a.includes('timeout'))tools.push(btn('Timeout · '+s.to[0]+' left','timeout'))
  if(a.includes('spike'))tools.push(btn('Spike · costs a down','spike'))
  if(a.includes('fg'))tools.push(btn('Field goal · '+Math.round(E().fourth(s).make*100)+'%','fg','primary'))
  if(a.includes('punt'))tools.push(btn('Punt','punt'))
  const toolHtml=tools.length?'<div class="tools">'+tools.join('')+'</div>':''
  if(s.down===4||a.includes('fg'))html=html.replace('<div class="plays">',fourthPanel(s)+toolHtml+'<div class="plays">')
  else html+=toolHtml
  html+=perkLine(s)
  if(need<0&&s.single)html+='<small class="need">'+(-need<=3?'A field goal ties or wins it.':-need<=6?'You need a touchdown.':-need<=8?'Touchdown plus two.':'')+'</small>'
  return html
 }
 function perkLine(s){
  const bits=[]
  if(s.perks.audible)bits.push('Audible '+(s.audible?'ready':'used'))
  if(s.perks.half)bits.push('50/50 '+(s.half?'ready':'used'))
  const cards=s.hand.filter(c=>!c.used).length
  if(s.hand.length)bits.push(cards+' of '+s.hand.length+' cards left')
  return bits.length?'<p class="perkLine">'+bits.join(' · ')+'</p>':''
 }
 const qtag=q=>q.tag.includes(Q.FORMAT_NAMES[q.f])||q.f==='mc'?q.tag:Q.FORMAT_NAMES[q.f]+' · '+q.tag
 const cardText=c=>c.fam==='QB'?'Remove '+(c.lvl>=3?'two wrong options':'a wrong option'):c.fam==='RB'?'+'+(3+2*c.lvl)+' yd on a right run, no loss on a miss':c.fam==='D'?'A miss still holds':'+'+(6+3*c.lvl)+' yd if caught'
 function questionView(s){
  const q=s.q,a=E().actions(s),def=s.phase==='dquestion'
  if(ui.id!==q.id)ui={id:q.id,pick:[],order:[],match:[],sel:null}
  let html=''
  if(def){const o=s.opp_;html+='<div class="row spot"><strong>'+spot(s)+'</strong><span class="look">You: '+E().CALLS[s.dcall].name+'</span></div><p class="tell">They show '+E().FORMS[o.form]+'.</p>'}
  else if(s.call==='two')html+='<p class="tag">TWO-POINT TRY</p>'
  else if(s.call==='ot')html+='<p class="tag">PLAYOFF OVERTIME · RIGHT WINS IT, WRONG LOSES IT</p>'
  else html+='<div class="row spot"><strong>'+spot(s)+'</strong><span class="look">'+E().PLAYS[s.call].name+'</span></div>'
  html+='<p class="tag qtag">'+h(qtag(q))+'</p><h2 class="prompt">'+h(q.q)+'</h2>'
  const cut=q.cut||[]
  if(q.f==='who'){
   const yards=[45,35,26,18]
   html+='<ol class="clues">'+q.clues.slice(0,s.clue).map((c,i)=>'<li'+(i===s.clue-1?' class="new"':'')+'>'+h(c)+'</li>').join('')+'</ol>'
   if(!s.whoOpen){
    html+=(def?'':'<p class="worth">Answer now for '+Math.max(6,yards[s.clue-1]+E().LOOKS[s.look].deep+(s.staff.oc==='air'?5:0))+' yards</p>')+
     '<div class="tools">'+(s.clue<q.clues.length?btn('Next clue'+(def?'':' · −'+(yards[s.clue-1]-yards[s.clue])+' yd'),'clue'):'')+btn('Answer now','open','primary')+'</div>'
   }else html+=choices(q,cut)
  }else if(q.f==='pick'){
   html+='<div class="opts grid2">'+q.opts.map((o,i)=>cut.includes(i)?'':'<button type="button" class="opt'+(ui.pick.includes(i)?' sel':'')+'" aria-pressed="'+ui.pick.includes(i)+'" data-a="pick:'+i+'">'+h(o)+'</button>').join('')+'</div>'+
    btn(ui.pick.length===3?'Lock in 3':'Pick '+(3-ui.pick.length)+' more','submit','primary wide',ui.pick.length===3?'':'disabled')
  }else if(q.f==='order'){
   html+='<div class="opts">'+q.opts.map((o,i)=>{const r=ui.order.indexOf(i);return '<button type="button" class="opt'+(r>=0?' sel':'')+'" data-a="order:'+i+'"><span class="rank">'+(r>=0?r+1:'')+'</span>'+h(o)+'</button>'}).join('')+'</div>'+
    '<div class="tools">'+btn('Reset','reset')+btn(ui.order.length===4?'Lock in order':'Tap in order · '+ui.order.length+'/4','submit','primary',ui.order.length===4?'':'disabled')+'</div>'
  }else if(q.f==='match'){
   html+='<p class="small">Tap a player, then his line.</p><div class="match"><div>'+q.opts.map((o,i)=>{const pr=ui.match[i];return '<button type="button" class="opt'+(ui.sel===i?' sel':'')+(pr!=null?' paired c'+pr:'')+'" data-a="ml:'+i+'">'+h(o)+(pr!=null?'<span class="rank">'+'ABC'[pr]+'</span>':'')+'</button>'}).join('')+
    '</div><div>'+q.right.map((r,j)=>{const by=ui.match.indexOf(j);return '<button type="button" class="opt line'+(by>=0?' paired c'+j:'')+'" data-a="mr:'+j+'"><span class="rank">'+'ABC'[j]+'</span>'+h(r)+'</button>'}).join('')+'</div></div>'+
    btn(ui.match.filter(x=>x!=null).length===3?'Lock in matches':'Match all three','submit','primary wide',ui.match.filter(x=>x!=null).length===3?'':'disabled')
  }else html+=choices(q,cut)
  const tools=[]
  if(a.includes('half'))tools.push(btn('50/50','half'))
  if(a.includes('audible'))tools.push(btn('Audible · new question','audible'))
  s.hand.forEach((c,i)=>{if(a.includes('card:'+i))tools.push(btn('<span>'+h(c.name)+'<small>'+cardText(c)+'</small></span>','card:'+i,'cardBtn f'+c.fam))})
  if(tools.length)html+='<div class="tools aids">'+tools.join('')+'</div>'
  if(s.bonus&&(s.bonus.run||s.bonus.catch||s.bonus.stop))html+='<p class="perkLine yes">Card in play: '+(s.bonus.run?'+'+s.bonus.run+' run':s.bonus.catch?'+'+s.bonus.catch+' on a catch':'a miss still holds')+'</p>'
  return html
 }
 const choices=(q,cut)=>'<div class="opts'+(q.opts.length===2?' two':'')+'">'+q.opts.map((o,i)=>cut.includes(i)?'<button type="button" class="opt gone" disabled aria-label="Removed">—</button>':btn(h(o),'answer:'+i,'opt')).join('')+'</div>'
 function resultView(s){
  const L=s.last,q=s.q,g=s.grade
  let html=field(s)
  const big=L.turnover?(s.phase==='dresult'?'TAKEAWAY':L.turnover==='int'?'INTERCEPTED':'FUMBLE'):L.td?'TOUCHDOWN':L.first?'FIRST DOWN':L.kick?'':L.yd>0?'+'+L.yd+' YD':''
  html+='<div class="verdict '+L.tone+'" role="status"><h2>'+h(L.title)+'</h2>'+(big?'<b class="big">'+big+'</b>':'')+'<p>'+h(L.text||'')+'</p></div>'
  if(q&&g&&!L.kick){
   if(!g.ok)html+='<p class="answer"><small>Correct answer</small><strong class="yes">'+h(Q.answerText(q))+'</strong></p>'
   html+='<p class="why">'+h(q.why)+'</p>'
   if(s.phase==='dresult'&&L.read!=null)html+='<p class="small">They ran a '+({run:'run',short:'short pass',deep:'deep shot'})[L.play]+'. Your call '+(L.read?'read it.':s.dcall==='blitz'?'sent the house.':'guessed wrong.')+'</p>'
  }
  if(host.card)html+='<div class="earn"><span class="card mini f'+Q.player(host.card.p).fam+'"><b>'+h(Q.player(host.card.p).name)+'</b><small>'+(host.card.n===1?'New card':'Level '+host.card.lvl+(host.card.up?' · level up!':' · ×'+host.card.n))+'</small></span></div>'
  html+=btn(nextLabel(s),'next','primary wide')
  return html
 }
 function nextLabel(s){
  const a=s.after
  if(a==='td')return 'Try for the extra point'
  if(['turnover','punt','downs','missfg','score','safety'].includes(a))return s.single||s.clock<=0?'Final score':s.poss==='us'?'Defense, take the field':'Offense, take the field'
  if(a==='clock')return 'Final score'
  return 'Next snap'
 }
 function patView(s){
  return field(s)+'<div class="verdict yes"><b class="big">TOUCHDOWN</b><p>'+scoreLine(s)+'</p></div>'+
   btn('Kick the extra point<small>'+Math.round(DRIVE_DATA.rates.pat*1000)/10+'% league rate since 2015</small>','xp','primary wide')+
   btn('Go for two<small>One short-pass question</small>','two','wide')
 }
 function dcallView(s){
  const o=s.opp_,a=E().actions(s),film=s.staff.dc==='film'&&o.odds
  let html=field(s)+'<div class="row spot"><strong>'+spot(s)+'</strong><span class="look">'+h(oppName(s))+' ball</span></div>'+
   '<section class="formation"><span class="tag">THEY SHOW</span><h2>'+E().FORMS[o.form]+'</h2>'+(film?'<p>Film room: run '+o.odds.run+'% · short '+o.odds.short+'% · deep '+o.odds.deep+'%</p>':'<p>Read the formation, down and distance.</p>')+'</section>'
  if(s.pending)html+='<p class="pending">Clock running · '+clock(Math.min(s.pending,s.clock))+' comes off before their snap.</p>'
  html+='<div class="plays">'+Object.entries(E().CALLS).map(([k,c])=>'<button type="button" class="play d'+k+'" data-a="d:'+k+'"><span class="pn">'+c.name+'</span><small>'+c.tell+'</small></button>').join('')+'</div>'
  if(a.includes('timeout'))html+='<div class="tools">'+btn('Timeout · '+s.to[0]+' left','timeout')+'</div>'
  return html+perkLine(s)
 }
 function finalView(s){
  const r=s.result,word={W:'Win',L:'Loss',T:'Tie'}[r.outcome]
  let html='<div class="verdict final '+({W:'yes',L:'no',T:'mid'})[r.outcome]+'"><span class="tag">FINAL</span><h1>'+word+'</h1><b class="big">'+h(scoreLine(s))+'</b><p>'+[r.correct+' of '+r.answered+' right',s.drives.map(d=>(d.poss==='us'?'Offense ':'Defense ')+({score:d.poss==='us'?'scored':'gave up a score',turnover:d.poss==='us'?'turned it over':'forced a takeaway',punt:'punt',downs:d.poss==='us'?'turned it over on downs':'stopped them on downs',missfg:'missed FG',clock:'ran out of clock',safety:'safety'})[d.why]).join(', ')].filter(Boolean).join(' · ')+'</p></div>'
  html+='<p class="gridline">'+h(grid(s))+'</p>'
  if(host.kind==='daily')html+=btn('Copy result','share','primary wide')
  if(host.extra)html+=host.extra
  if(host.kind!=='franchise')html+=btn('Run it back','again','wide'+(host.kind==='daily'?'':' primary'))+btn('Next situation','nextsit','wide')+btn('Back to lobby','lobby','wide')
  return html
 }
 function grid(s){
  let out=''
  for(const l of s.log){
   if(['spike','punt','opunt','kneel','xp'].includes(l.k))continue
   if(l.k==='fg')out+=l.ok?'🎯':'❌'
   else if(l.k==='ofg')out+=l.ok?'🧱':'🟥'
   else if(l.k[0]==='d')out+=l.to?'💥':l.ok?'🟦':'🟥'
   else if(l.to)out+='❌'
   else out+=l.ok?'🟩':l.partial?'🟨':'🟥'
   if(l.td)out+='🏈'
  }
  return out
 }
 function shareText(entry){
  return 'The Drive · Daily '+entry.date.slice(5).replace('-','/')+'\n'+entry.sit+' · '+entry.line+'\n'+entry.grid+'\nRatio · NFL trivia 2010–25'
 }
 function render(fresh){
  const s=host.s
  let body
  if(s.phase==='call')body=callView(s)
  else if(s.phase==='question'||s.phase==='dquestion')body=questionView(s)
  else if(s.phase==='pat')body=patView(s)
  else if(s.phase==='dcall')body=dcallView(s)
  else if(s.phase==='final')body=finalView(s)
  else body=resultView(s)
  main.innerHTML='<div id="play" class="phase-'+s.phase+'">'+header(s)+body+'</div>'
  animate(s,fresh)
 }
 function animate(s,fresh){
  const ball=$('#field .ball')
  if(ball&&s.last&&['result','dresult'].includes(s.phase)&&s.last.from!=null){
   const us=s.phase==='result',from=us?s.last.from:100-s.last.from
   glide(ball,{left:[X(Math.max(0,Math.min(100,from))),ball.style.left]},.5)
  }
  const v=$('#game .verdict')
  if(v){glide(v,{opacity:[0,1],transform:['scale(.94)','scale(1)']},.3);if(s.last?.td||s.phase==='pat')glide($('#field .ez.r'),{opacity:[1,.35,1]},.9)}
  if(s.phase==='question'||s.phase==='dquestion'){
   if(ui.fresh!==s.q.id){ui.fresh=s.q.id;document.querySelectorAll('#game .opts .opt,#game .clues li').forEach((el,i)=>glide(el,{opacity:[0,1],transform:['translateY(6px)','translateY(0)']},.22,i*.03))}
   else glide($('#game .clues li.new'),{opacity:[0,1],transform:['translateX(-6px)','translateX(0)']},.25)
  }
  if(fresh!==false&&s.phase!=='question'&&s.phase!=='dquestion')scrollTo(0,0)
 }
 // ---------- Actions ----------
 function act(a,arg){
  const s=host.s
  host.card=null
  const prevPhase=s.phase
  try{E().act(s,a,arg)}catch(e){console.error(e);return render()}
  if(a==='answer'||a.startsWith('answer')){
   const card=Profile.record(s.q,s.grade,{play:prevPhase==='dquestion'?'def':s.call,noCards:host.kind==='daily'})
   host.card=card
   if(s.grade.ok)pulse($('#game .board .side'))
  }
  if(s.phase==='final'&&!host.done){
   host.done=true
   Profile.recordGame(s,host.kind)
   if(host.kind==='daily'&&host.counted){
    const r=s.result,entry={date:today(),sit:host.title==='Daily drive'?E().SITUATIONS[dailySit(today())].name:host.title,line:({W:'Won',L:'Lost',T:'Tied'})[r.outcome]+' '+r.us+'–'+r.them,grid:grid(s),outcome:r.outcome}
    Profile.saveDaily(today(),entry)
   }
   if(s.result.outcome==='W')celebrate()
  }
  host.after?.(s)
  render(a!=='clue'&&a!=='half'&&!a.startsWith('card'))
 }
 function submit(){
  const q=host.s.q
  if(q.f==='pick'&&ui.pick.length===3)return act('answer',ui.pick.slice())
  if(q.f==='order'&&ui.order.length===4)return act('answer',ui.order.slice())
  if(q.f==='match'&&ui.match.filter(x=>x!=null).length===3)return act('answer',[0,1,2].map(i=>ui.match[i]))
 }
 async function share(){
  const entry=Profile.daily(today())
  if(!entry)return
  const text=shareText(entry)
  let copied=false
  try{await navigator.clipboard.writeText(text);copied=true}catch{}
  const box=document.createElement('div')
  box.className='shareBox'
  box.innerHTML='<p>'+(copied?'Copied. Paste it anywhere.':'Copy this text:')+'</p><textarea readonly rows="4" aria-label="Daily result">'+h(text)+'</textarea>'
  document.querySelector('#game .shareBox')?.remove()
  main.querySelector('[data-a="share"]')?.after(box)
  if(!copied)box.querySelector('textarea').select()
 }
 function handle(a){
  const [cmd,x,y]=a.split(':')
  if(host?.custom?.[cmd])return host.custom[cmd](x)
  switch(cmd){
   case 'mode':return +x===2?Franchise.open():lobby(+x===0)
   case 'lobby':return lobby(practice)
   case 'boot':return boot()
   case 'start':return start(practice?'practice':'regular')
   case 'surprise':sit=Math.floor(Math.random()*E().SITUATIONS.length);return start(practice?'practice':'regular')
   case 'daily':return start('daily')
   case 'resume':return render()
   case 'share':return share()
   case 'locker':return locker()
   case 'tab':return locker(x)
   case 'hand':Profile.toggleHand(+x);return locker('cards')
   case 'staff':Profile.setStaff(x,y);return locker('staff')
   case 'exit':return host.exit?host.exit():lobby(practice)
   case 'again':return host.kind==='daily'?start('daily'):start(host.kind)
   case 'nextsit':sit=(sit+1)%E().SITUATIONS.length;return start(host.kind==='daily'?(practice?'practice':'regular'):host.kind)
   case 'pick':{const i=+x,j=ui.pick.indexOf(i);if(j>=0)ui.pick.splice(j,1);else if(ui.pick.length<3)ui.pick.push(i);return render(false)}
   case 'order':{const i=+x,j=ui.order.indexOf(i);if(j>=0)ui.order.splice(j);else ui.order.push(i);return render(false)}
   case 'reset':ui.order=[];return render(false)
   case 'ml':ui.sel=ui.sel===+x?null:+x;if(ui.match[+x]!=null){ui.match[+x]=null}return render(false)
   case 'mr':{const j=+x,owner=ui.match.indexOf(j);if(owner>=0)ui.match[owner]=null;if(ui.sel!=null){ui.match[ui.sel]=j;ui.sel=null}return render(false)}
   case 'submit':return submit()
   case 'answer':return act('answer',+x)
   default:return act(a)
  }
 }
 main.addEventListener('click',e=>{
  const el=e.target.closest('[data-a]')
  if(!el||el.disabled||!main.contains(el))return
  handle(el.dataset.a)
 })
 main.addEventListener('change',e=>{
  const k=e.target.dataset?.change
  if(k==='sit'){sit=+e.target.value;lobby(practice)}
  if(k==='lean'){Profile.setLean(e.target.value);locker('report')}
 })
 // Used by Franchise to run a game inside the same screens.
 function host_(h){host=h;ui={};render(true)}
 return {boot,lobby,locker,start,render,host:host_,get current(){return host},grid,handle,modeNav,rules}
})()
function lobby(p){Drive.lobby(p)}
Drive.boot()

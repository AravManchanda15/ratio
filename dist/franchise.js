// Franchise: a 2025 season of fourth quarters. All writes go to one versioned key.
// The diary is read only at kickoff and in the hub, through getPerks. Old v1 saves load and migrate in place.
const Franchise=(()=>{
 const key='ratio.franchise.v1',main=document.querySelector('#game')
 const names={ARI:'Cardinals',ATL:'Falcons',BAL:'Ravens',BUF:'Bills',CAR:'Panthers',CHI:'Bears',CIN:'Bengals',CLE:'Browns',DAL:'Cowboys',DEN:'Broncos',DET:'Lions',GB:'Packers',HOU:'Texans',IND:'Colts',JAX:'Jaguars',KC:'Chiefs',LA:'Rams',LAC:'Chargers',LV:'Raiders',MIA:'Dolphins',MIN:'Vikings',NE:'Patriots',NO:'Saints',NYG:'Giants',NYJ:'Jets',PHI:'Eagles',PIT:'Steelers',SEA:'Seahawks',SF:'49ers',TB:'Buccaneers',TEN:'Titans',WAS:'Commanders'}
 const afc='BAL BUF CIN CLE DEN HOU IND JAX KC LAC LV MIA NE NYJ PIT TEN'.split(' ')
 const divisions=['BUF MIA NE NYJ','BAL CIN CLE PIT','HOU IND JAX TEN','DEN KC LAC LV','DAL NYG PHI WAS','CHI DET GB MIN','ATL CAR NO TB','ARI LA SF SEA'].map(d=>d.split(' '))
 const rounds=['Wild Card','Divisional','Conference final','Super Bowl']
 // Starting yard line and deficit for each game. Playoff games are tighter on the clock.
 const starts=[[40,2],[30,4],[20,5],[35,6],[25,4],[15,5],[30,3],[20,6],[45,7],[25,4],[35,5],[15,4],[30,6],[20,5],[40,4],[25,7],[20,6],[30,5],[25,6],[20,4],[25,7]]
 let data,raw
 const act=(label,action,style='')=>'<button type="button" class="wide '+style+'" data-play="'+action+'">'+label+'</button>'
 const card=(title,info)=>'<div class="row"><span>'+title+'</span><strong>'+info+'</strong></div>'
 const opponent=t=>(t.startsWith('@')?'at ':'vs ')+names[t.replace('@','')]
 const club=t=>t.replace('@','')
 const rival=(team,t)=>divisions.some(d=>d.includes(team)&&d.includes(club(t)))
 const rules='<details><summary>How the season works</summary><p>Play the real 2025 schedule in order. Each game is the last '+'4:30 of a fourth quarter, both ways: you call the offense and the defense. Division games are rivalries, and their defensive snaps quiz you on that rival. Playoff games get 3:30 and a hostile crowd, so no topic preview.</p><p>Wins count as one, ties as half. Nine earns a playoff berth and 13 skips the Wild Card. Playoffs are single elimination. A tied playoff game comes down to one deep question.</p><p>Play anytime. Bonuses lock at kickoff. Your season saves in this browser after every snap.</p></details>'
 function record(s){
   const games=s.results.slice(0,17),w=games.filter(r=>r.outcome==='W').length,t=games.filter(r=>r.outcome==='T').length
   return {label:[w,games.length-w-t,t].join('–'),points:w+t/2}
 }
 function stage(s){
   const n=s.results.length
   if(n<17)return n
   if(record(s).points<9||s.results.slice(17).some(r=>r.outcome==='L'))return -1
   return n+Number(record(s).points>=13)
 }
 const title=i=>i<17?'Game '+(i+1):rounds[i-17]
 const finish=s=>stage(s)===21?'Super Bowl champions':s.results.length===17?'Missed playoffs':'Eliminated · '+title(s.results.at(-1).i)
 function streak(s){let n=0,o=s.results.at(-1)?.outcome;for(let i=s.results.length-1;i>=0&&s.results[i].outcome===o;i--)n++;return {n,o}}
 function bonuses(){
   const {preview,audible,half,html}=getPerks(false)
   const dates=new Set(S.log.map(r=>r.d))
   return {preview,audible,half,html,boost:audible&&half,retry:[0,-1,-2].every(i=>dates.has(date(i)))&&data.used!==date(),today:date()}
 }
 function benefits(b){
   return '<details><summary>'+[b.preview,b.audible,b.half,b.boost,b.retry].filter(Boolean).length+' of 5 perks · '+b.today+'</summary>'+
   b.html.replace(' / 3 perks',' / 3 core perks')+
   card('Field position',b.boost?'+5 yards':'Locked')+'<p>Earn both Audible and 50/50.</p>'+
   card('Second possession',b.retry?'Ready':data.used===b.today?'Used':'Locked')+'<p>Log food three days in a row through today. Replay one loss per day with fresh questions and remaining perks.</p></details>'
 }
 function show(content){
   main.innerHTML='<div id="seasonHub">'+content+'</div>'
   main.firstElementChild.addEventListener('click',e=>{
     const el=e.target.closest('[data-play]')
     if(el&&el.isConnected)action(el.dataset.play)
   })
   if(page===4)scrollTo(0,0)
 }
 function warning(msg){
   show(Drive.modeNav(2)+'<section><h2>Season paused</h2><p>'+msg+'</p>'+act('Load saved season','back')+'</section>')
 }
 function save(){
   try{
     if(localStorage.getItem(key)!==raw){warning('Your season changed in another tab. Load the latest save to continue.');return false}
     const next=JSON.stringify(data)
     localStorage.setItem(key,next);raw=next;return true
   }catch{warning('Unable to save in this browser. Your last action was not saved.');return false}
 }
 async function open(){
   if(typeof Engine==='undefined')return Drive.boot()
   try{
     raw=localStorage.getItem(key)
     data=raw===null?{archive:[]}:JSON.parse(raw)
     data.archive||=[]
   }catch{return warning('Could not read your saved season. Your diary is untouched.')}
   if(typeof DRIVE_DATA==='undefined'){
     main.innerHTML='<h1>The Drive</h1><p>Loading the film room…</p>'
     try{await new Promise((ok,no)=>{const el=document.createElement('script');el.src='game/data.js';el.onload=ok;el.onerror=no;document.head.append(el)})}
     catch{return warning('Couldn’t load game data. Check your connection and try again.')}
   }
   migrate()
   hub()
 }
 // v1 games stored lanes, a yard line, snaps left and a phase. Convert them into an engine state once.
 function migrate(){
   const g=data.season?.game
   if(!g||g.s)return
   const gap=starts[g.i]?.[1]??3,seed=(Date.now()>>>0)^g.i
   const conv=g.phase==='conversion'||g.x===100
   const s=Engine.create({mode:'franchise',name:title(g.i),team:data.season.team,opp:club(data.season.schedule[g.i]),seed,
     ball:Math.min(99,g.x||25),clock:Math.max(20,(g.left||1)*20),down:Math.min(4,g.down||1),togo:10,score:[17+(conv?6:0),17+gap],to:2,single:true,overtimeQ:g.i>=17,
     perks:{preview:!!g.bonus?.preview,audible:!!g.audible,half:!!g.half}})
   if(conv)s.phase='pat'
   if(g.kind==='overtime'){s.score=[17+(g.base||0),17+gap];Engine.final(s)}
   data.season.game={i:g.i,bonus:g.bonus||{},second:!!g.second,s,migrated:true}
   save()
 }
 function records(){
   const r=data.records||(data.records={best:null,streak:0,points:null,comeback:null,titles:data.archive.filter(a=>a.result==='Super Bowl champions').length})
   return r
 }
 function hub(){
   const s=data.season
   let html=Drive.modeNav(2)
   if(!s){
     html+='<section class="seasonCard"><span class="tag">17 GAMES · ONE TITLE</span><h2>Pick your team</h2><p>Take over in the fourth quarter on offense and defense. Win nine to make the playoffs, then chase the Super Bowl.</p><label class="stack">Franchise<select id="club">'+Object.keys(names).sort((a,b)=>names[a].localeCompare(names[b])).map(t=>'<option value="'+t+'">'+names[t]+'</option>').join('')+'</select></label>'+act('Start season','create','primary')+'</section>'+benefits(bonuses())
   }else{
     const i=stage(s),done=i<0||i===21,r=record(s),g=s.game,st=streak(s)
     const goal=r.points>=13?'First-round bye secured':r.points>=9?'Playoffs secured · '+(13-r.points)+' more for a bye':r.points+17-s.results.length<9?'Out of playoff contention':(9-r.points)+' more wins to qualify'
     const next=!done&&s.schedule[i],isRival=next&&i<17&&rival(s.team,next)
     html+='<section class="seasonCard"><div class="row"><span class="tag">SEASON '+(data.archive.length+1)+' · '+names[s.team]+'</span><strong>'+r.label+'</strong></div>'+
     '<div class="recordStrip">'+Array.from({length:17},(_,j)=>'<i class="'+(s.results[j]?.outcome||'')+'"></i>').join('')+'</div>'+
     (st.n>=2?'<small>'+(st.o==='W'?'Won ':st.o==='L'?'Lost ':'Tied ')+st.n+' straight</small>':'')+
     (done?'<h2>'+finish(s)+'</h2>'+act('Choose team for next season','archive','primary'):
       '<small>'+(i<17?goal:record(s).points>=13?'Playoffs · Wild Card bye':'Playoffs · Single elimination')+'</small><h2>'+title(i)+' '+opponent(next)+'</h2>'+
       (isRival?'<p class="rival">RIVALRY · defensive snaps quiz you on the '+names[club(next)]+'</p>':'')+
       '<p>'+(g?'In progress · '+scoreText(s,g.s)+' · '+clockText(g.s.clock)+' left':'Down '+(starts[i][1])+' · '+(i>=17?'3:30':'4:30')+' left · Own '+(starts[i][0]+(bonuses().boost?5:0)))+'</p>'+
       act(g?'Resume game':'Kick off',g?'resume':'kick','primary'))+'</section>'
     if(s.feed?.length)html+='<section class="feed"><span class="tag">HEADLINES</span>'+s.feed.slice(-4).reverse().map(f=>'<p>'+esc(f)+'</p>').join('')+'</section>'
     if(!done)html+=benefits(g?.bonus?.html?g.bonus:bonuses())
     html+='<details><summary>Schedule & results</summary>'+s.schedule.map((team,j)=>{
       const result=s.results.find(x=>x.i===j)
       return card(title(j)+' '+(j>=17&&j>i?'':opponent(team))+(j<17&&rival(s.team,team)?' ·  rival':''),result?result.outcome+' '+result.us+'–'+result.them:j===17&&r.points>=13?'Bye':j===i?'Next':'—')
     }).join('')+'</details>'
   }
   const R=records()
   if(data.archive.length||R.best||R.points)html+='<details><summary>Record book</summary>'+
     card('Titles',R.titles)+(R.best?card('Best record',R.best.label+' · '+names[R.best.team]):'')+card('Longest win streak',R.streak)+
     (R.points?card('Most points',R.points.us+' vs '+names[R.points.opp]):'')+(R.comeback?card('Biggest comeback',R.comeback.n+' points vs '+names[R.comeback.opp]):'')+'</details>'
   if(data.archive.length)html+='<details><summary>Season history · '+data.archive.length+'</summary>'+data.archive.map((a,j)=>card('S'+(j+1)+' · '+names[a.team]+' '+a.record,a.result)).join('')+'</details>'
   show(html+rules)
 }
 const clockText=t=>Math.floor(t/60)+':'+String(t%60).padStart(2,'0')
 const scoreText=(s,e)=>names[s.team]+' '+e.score[0]+'–'+e.score[1]
 function create(){
   const team=$('#club').value,clubs=Object.keys(names).filter(t=>t!==team)
   const same=t=>afc.includes(t)===afc.includes(team)
   data.season={team,results:[],schedule:[...nflFixtures[team],...shuffle(clubs.filter(same)).slice(0,3),shuffle(clubs.filter(t=>!same(t)))[0]],seen:[],feed:[]}
 }
 function shuffle(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
 function kickoff(s,old){
   const i=stage(s),bonus=old?.bonus||bonuses(),opp=club(s.schedule[i]),gap=starts[i][1]
   const playoff=i>=17
   const e=Engine.create({mode:'franchise',name:title(i),team:s.team,opp,seed:(Math.random()*2**32)>>>0,
     ball:starts[i][0]+(bonus.boost?5:0),clock:playoff?210:270,score:[17,17+gap],to:3,oppTo:3,single:false,overtimeQ:playoff,rival:i<17&&rival(s.team,opp),
     perks:{preview:bonus.preview&&!playoff,audible:old?(old.s.audible):bonus.audible,half:old?(old.s.half):bonus.half},hand:Profile.hand(),staff:Profile.staff()})
   s.game={i,bonus,second:!!old,s:e}
 }
 function headline(s,g){
   const e=g.s,f=g.final,me=names[s.team],them=names[club(s.schedule[g.i])],us=f.us,op=f.them
   const late=e.drives.filter(d=>d.why==='score').at(-1),takeaways=e.log.filter(l=>l.k[0]==='d'&&l.to).length,giveaways=e.log.filter(l=>l.k[0]!=='d'&&l.to).length
   const trailed=e.start.score[0]<e.start.score[1]
   let line
   if(f.outcome==='W')line=trailed&&late?.poss==='us'?me+' rally past the '+them+' '+us+'–'+op:me+' hold off the '+them+' '+us+'–'+op
   else if(f.outcome==='T')line=me+' and '+them+' tie '+us+'–'+op
   else line='The '+them+' beat the '+me+' '+op+'–'+us
   const notes=[]
   if(takeaways)notes.push(takeaways+' takeaway'+(takeaways>1?'s':''))
   if(giveaways)notes.push(giveaways+' turnover'+(giveaways>1?'s':''))
   const fg=e.log.filter(l=>l.k==='fg'),miss=fg.filter(l=>!l.ok)
   if(miss.length)notes.push('missed '+miss[0].dist+'-yard kick')
   else if(fg.length&&f.outcome==='W')notes.push(fg.at(-1).dist+'-yard field goal')
   return title(g.i)+': '+line+(notes.length?' · '+notes.join(', '):'')
 }
 function commit(s,g){
   if(stage(s)!==g.i||s.game!==g)return
   s.results.push({i:g.final.i,outcome:g.final.outcome,us:g.final.us,them:g.final.them})
   ;(s.feed||=[]).push(headline(s,g))
   s.feed=s.feed.slice(-12)
   const R=records(),st=streak(s),opp=club(s.schedule[g.i])
   if(st.o==='W')R.streak=Math.max(R.streak,st.n)
   if(!R.points||g.final.us>R.points.us)R.points={us:g.final.us,opp}
   const deficit=Math.max(...[g.s.start.score[1]-g.s.start.score[0],...g.s.drives.map(d=>d.score[1]-d.score[0])])
   if(g.final.outcome==='W'&&deficit>0&&(!R.comeback||deficit>R.comeback.n))R.comeback={n:deficit,opp}
   if(stage(s)===21)R.titles++
   delete s.game
 }
 function finishGame(s,g){
   const r=g.s.result
   g.final={i:g.i,us:r.us,them:r.them,outcome:r.outcome}
   if(r.outcome==='L'&&g.bonus.retry&&!g.second){g.retry=true;return}
   commit(s,g)
 }
 function action(id){
   if(id==='back')return open()
   const s=data.season,g=s?.game
   switch(id){
     case 'create':create();break
     case 'archive':{
       if(![21,-1].includes(stage(s)))return
       const R=records(),rec=record(s)
       if(!R.best||rec.points>R.best.points)R.best={label:rec.label,points:rec.points,team:s.team}
       data.archive.push({team:s.team,record:rec.label,result:finish(s)})
       data.season=null;break}
     case 'resume':return play(s,g)
     case 'kick':kickoff(s);if(!save())return;return play(s,s.game)
     default:return
   }
   if(!save())return
   hub()
 }
 function play(s,g){
   if(!g)return hub()
   const opp=club(s.schedule[g.i])
   const host={kind:'franchise',s:g.s,title:title(g.i)+(g.second?' · SECOND CHANCE':'')+(g.i<17&&rival(s.team,s.schedule[g.i])?' · RIVALRY':''),
     exit:()=>open(),
     after:e=>{
       if(e.phase==='final'&&!g.final)finishGame(s,g)
       if(!save())return
       host.extra=e.phase==='final'?finalExtra(s,g):''
     },
     custom:{
       fhub:()=>open(),
       fredo:()=>{if(!g.retry)return;data.used=g.bonus.today;kickoff(s,g);if(save())play(s,s.game)},
       faccept:()=>{if(!g.retry)return;delete g.retry;commit(s,g);if(save())hub()}
     }}
   host.extra=g.s.phase==='final'?finalExtra(s,g):''
   Drive.host(host)
   if(g.s.phase==='final'&&stage(s)===21&&!g.retry)celebrate()
 }
 function finalExtra(s,g){
   if(g.retry)return '<section><h2>One more possession?</h2><p>Replay this game with new questions. Used perks stay spent. You can use this once today.</p>'+
     '<button type="button" class="wide primary" data-a="fredo">Use second possession</button><button type="button" class="wide" data-a="faccept">Accept loss</button></section>'
   const champ=stage(s)===21
   return '<section class="seasonCard"><span class="tag">'+title(g.i)+' · FINAL</span><h2>'+(champ?'Super Bowl champions':({W:'Win',T:'Tie',L:'Loss'})[g.final.outcome])+'</h2><p>'+esc(s.feed?.at(-1)||'')+'</p><p>Regular season · '+record(s).label+'</p>'+
     '<button type="button" class="wide primary" data-a="fhub">Season overview</button></section>'
 }
 return {open,divisions,starts,rival}
})()

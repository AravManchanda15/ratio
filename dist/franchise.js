// All writes are confined to one versioned key. The diary is read only at kickoff and in the lobby.
const Franchise=(()=>{
 const key='ratio.franchise.v1'
 const names={ARI:'Cardinals',ATL:'Falcons',BAL:'Ravens',BUF:'Bills',CAR:'Panthers',CHI:'Bears',CIN:'Bengals',CLE:'Browns',DAL:'Cowboys',DEN:'Broncos',DET:'Lions',GB:'Packers',HOU:'Texans',IND:'Colts',JAX:'Jaguars',KC:'Chiefs',LA:'Rams',LAC:'Chargers',LV:'Raiders',MIA:'Dolphins',MIN:'Vikings',NE:'Patriots',NO:'Saints',NYG:'Giants',NYJ:'Jets',PHI:'Eagles',PIT:'Steelers',SEA:'Seahawks',SF:'49ers',TB:'Buccaneers',TEN:'Titans',WAS:'Commanders'}
 const afc='BAL BUF CIN CLE DEN HOU IND JAX KC LAC LV MIA NE NYJ PIT TEN'.split(' ')
 const rounds=['Wild Card','Divisional','Conference final','Super Bowl']
 // Starting yard line and deficit. All opponents can be beaten without boosts.
 const starts=[[40,2],[30,4],[20,5],[35,6],[25,4],[15,5],[30,3],[20,6],[45,7],[25,4],[35,5],[15,4],[30,6],[20,5],[40,4],[25,7],[20,6],[30,5],[25,6],[20,4],[25,7]]
 let data,raw
 const act=(label,action,style='')=>'<button class="wide '+style+'" data-play="'+action+'">'+label+'</button>'
 const card=(title,info)=>'<div class="row"><span>'+title+'</span><strong>'+info+'</strong></div>'
 const opponent=t=>(t.startsWith('@')?'at ':'vs ')+names[t.replace('@','')]
 const rules='<details><summary>How the season works</summary><p>Play the 2025 schedule in order, skipping bye weeks. Scores and playoff matchups are simulated. Each game starts in the fourth quarter with six plays. A correct answer earns yards and resets downs. Four straight misses end possession. Kick from the gold line or closer with time left.</p><p>Wins count as one, ties as half. Nine earns a playoff berth and 13 skips the Wild Card. Playoffs are single elimination. A tied playoff game comes down to one deep question for three points.</p><p>Play anytime. Bonuses lock at kickoff. Your season saves in this browser.</p></details>'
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
 function show(content,hub=false){
   main.innerHTML='<div id="'+(hub?'seasonHub':'seasonPlay')+'">'+content+'</div>'
   main.firstElementChild.addEventListener('click',e=>{
     const el=e.target.closest('[data-play]')
     if(el&&el.isConnected)action(el.dataset.play)
   })
   if(page===4)scrollTo(0,0)
 }
 function warning(msg){
   show(modeNav(2)+'<section><h2>Season paused</h2><p>'+msg+'</p>'+act('Load saved season','back')+'</section>')
 }
 function save(){
   try{
     if(localStorage.getItem(key)!==raw){warning('Your season changed in another tab. Load the latest save to continue.');return false}
     const next=JSON.stringify(data)
     localStorage.setItem(key,next);raw=next;return true
   }catch{warning('Unable to save in this browser. Your last action was not saved.');return false}
 }
 function open(){
   try{
     raw=localStorage.getItem(key)
     data=raw===null?{archive:[]}:JSON.parse(raw)
     hub()
   }catch{warning('Could not read your saved season. Your diary is untouched.')}
 }
 function hub(){
   const s=data.season
   let html=modeNav(2)
   if(!s){
     html+='<section class="seasonCard"><span class="tag">17 GAMES · ONE TITLE</span><h2>Pick your team</h2><p>Take over in the fourth quarter. Win nine games to make the playoffs, then chase the Super Bowl.</p><label>Franchise<select id="club">'+Object.keys(names).sort((a,b)=>names[a].localeCompare(names[b])).map(t=>'<option value="'+t+'">'+names[t]+'</option>').join('')+'</select></label>'+act('Start season','create','primary')+'</section>'+benefits(bonuses())
   }else{
     const i=stage(s),done=i<0||i===21,r=record(s),g=s.game
     const goal=r.points>=13?'First-round bye secured':r.points>=9?'Playoffs secured · '+(13-r.points)+' more for a bye':r.points+17-s.results.length<9?'Out of playoff contention':(9-r.points)+' more wins to qualify'
     html+='<section class="seasonCard"><div class="row"><span class="tag">SEASON '+(data.archive.length+1)+' · '+names[s.team]+'</span><strong>'+r.label+'</strong></div>'+
     '<div class="recordStrip">'+Array.from({length:17},(_,j)=>'<i class="'+(s.results[j]?.outcome||'')+'"></i>').join('')+'</div>'+
     (done?'<h2>'+finish(s)+'</h2>'+act('Choose team for next season','archive','primary'):
       '<small>'+(i<17?goal:record(s).points>=13?'Playoffs · Wild Card bye':'Playoffs · Single elimination')+'</small><h2>'+title(i)+' '+opponent(s.schedule[i])+'</h2>'+
       '<p>'+(g?'In progress · '+g.left+' snaps left':'Down '+starts[i][1]+' · 2:00 · Own '+(starts[i][0]+(bonuses().boost?5:0)))+'</p>'+
       act(g?'Resume game':'Kick off',g?'resume':'kick','primary'))+'</section>'
     const last=s.results.at(-1)
     if(last)html+=card('Last · '+opponent(s.schedule[last.i]),last.outcome+' '+last.us+'–'+last.them)
     if(!done)html+=benefits(g?.bonus||bonuses())
     html+='<details><summary>Schedule & results</summary>'+s.schedule.map((team,j)=>{
       const result=s.results.find(x=>x.i===j)
       return card(title(j)+' '+(j>=17&&j>i?'':opponent(team)),result?result.outcome+' '+result.us+'–'+result.them:j===17&&r.points>=13?'Bye':j===i?'Next':'—')
     }).join('')+'</details>'
   }
   if(data.archive.length)html+='<details><summary>Season history · '+data.archive.length+'</summary>'+data.archive.map((a,j)=>card('S'+(j+1)+' · '+names[a.team]+' '+a.record,a.result)).join('')+'</details>'
   show(html+rules,true)
 }
 function create(){
   const team=$('#club').value,clubs=Object.keys(names).filter(t=>t!==team)
   const same=t=>afc.includes(t)===afc.includes(team)
   data.season={team,results:[],schedule:[...nflFixtures[team],...shuffle(clubs.filter(same)).slice(0,3),shuffle(clubs.filter(t=>!same(t)))[0]],seen:[]}
 }
 function kickoff(s,old){
   const i=stage(s),bonus=old?.bonus||bonuses()
   const decks=bank.map((a,k)=>shuffle(a.map((_,j)=>j).filter(j=>!s.seen.includes(k+':'+j))).slice(0,10))
   s.game={i,bonus,decks,x:starts[i][0]+(bonus.boost?5:0),left:6,down:1,phase:'routes',half:old?.half??bonus.half,audible:old?.audible??bonus.audible,second:!!old}
 }
 function ask(s,g,lane,kind='normal'){
   g.lane=lane;g.kind=kind;g.phase='question'
   const id=g.decks[lane].shift()
   s.seen.push(lane+':'+id)
   g.q=bank[lane][id].split('|')
   g.opts=shuffle([2,3,4,5])
 }
 function resolve(s,g,points){
   const tie=points===starts[g.i][1]
   if(tie&&g.i>=17){g.base=points;ask(s,g,2,'overtime');return}
   complete(s,g,points,0)
 }
 function complete(s,g,points,extra){
   const us=17+points,them=17+starts[g.i][1]+extra
   g.final={us,them,i:g.i,outcome:us>them?'W':us<them?'L':'T'}
   if(us<them&&g.bonus.retry&&!g.second){g.phase='retry';return}
   commit(s,g)
 }
 function commit(s,g){
   if(stage(s)!==g.i||s.game!==g)return
   s.results.push(g.final);delete s.game
 }
 function next(s,g){
   if(g.kind==='overtime')return complete(s,g,g.base+(g.hit?3:0),g.hit?0:3)
   if(g.kind==='conversion')return resolve(s,g,g.hit?8:6)
   if(g.x===100)g.phase='conversion'
   else if(!g.left||g.down>4)resolve(s,g,0)
   else g.phase='routes'
 }
 function action(id){
   if(id==='back')return open()
   const s=data.season,g=s?.game
   const [cmd,arg]=id.split(':')
   switch(cmd){
     case 'create':create();break
     case 'archive':
       if(![21,-1].includes(stage(s)))return
       data.archive.push({team:s.team,record:record(s).label,result:finish(s)})
       data.season=null;break
     case 'resume':return play(s,g)
     case 'kick':kickoff(s);break
     case 'route':ask(s,g,+arg);break
     case 'kickFG':resolve(s,g,3);break
     case 'extra':resolve(s,g,7);break
     case 'two':ask(s,g,2,'conversion');break
     case 'redo':data.used=g.bonus.today;kickoff(s,g);break
     case 'accept':commit(s,g);break
     case 'swap':g.audible=false;g.phase='routes';break
     case 'half':
       g.half=false;g.opts=shuffle([2,g.opts.find(x=>x!==2)]);break
     case 'answer':
       g.pick=+arg;g.hit=g.pick===2
       if(g.kind==='normal'){
         g.left--
         if(g.hit){g.x=Math.min(100,g.x+[10,20,35][g.lane]);g.down=1}
         else g.down++
       }
       g.phase='feedback';break
     case 'next':next(s,g);break
     default:return
   }
   if(!save())return
   if(data.season?.game)return play(s,s.game)
   if(g){
     const r=g.final,champ=stage(s)===21
     show('<section class="seasonCard"><span class="tag">'+title(r.i)+' · FINAL</span><h1>'+(champ?'Super Bowl champions':({W:'Win',T:'Tie',L:'Loss'})[r.outcome])+'</h1>'+card(names[s.team]+' '+opponent(s.schedule[r.i]),r.us+'–'+r.them)+'<p>Regular season · '+record(s).label+'</p>'+act('Season overview','back','primary')+'</section>')
   if(champ)celebrate()
   }else hub()
 }
 function play(s,g){
   const gap=starts[g.i][1]
   const points=g.kind==='overtime'?g.base:g.x===100?6:0
   let html='<div class="row"><span class="tag">'+title(g.i)+(g.second?' · SECOND CHANCE':'')+'</span><button class="textButton" data-play="back">Save & exit</button></div>'+
    '<div class="row"><strong>'+names[s.team]+' '+opponent(s.schedule[g.i])+'</strong><b>'+(17+points)+'–'+(17+gap)+'</b></div>'
   if(g.phase==='routes'){
     html+='<div id="field"><i style="left:65%"></i><b style="left:'+g.x+'%"></b></div>'+
       card(['','1st','2nd','3rd','4th'][g.down]+' & '+(g.x>=90?'goal':'10')+' · '+(g.x<50?'Own '+g.x:g.x===50?'Midfield':'Opp '+(100-g.x)),g.left+' snaps')+
       g.decks.map((d,i)=>act('<span>'+['Short','Medium','Deep'][i]+'<small>'+(g.bonus.preview?bank[i][d[0]].split('|')[0]:'Topic hidden')+'</small></span><strong>+'+Math.min(100-g.x,[10,20,35][i])+' yd</strong>','route:'+i)).join('')+
       (g.x>=65&&gap<=3?act('Kick for the '+(gap===3?'tie':'win'),'kickFG','primary'):'')+
       '<p>Audible · '+(g.audible?'Ready':g.bonus.audible?'Used':'Locked')+' &nbsp; 50/50 · '+(g.half?'Ready':g.bonus.half?'Used':'Locked')+'</p>'
   }else if(g.phase==='question'){
     html+='<p class="tag">'+g.q[0]+'</p><h2>'+g.q[1]+'</h2>'+
       (g.kind==='overtime'?'<p>Playoff overtime · Correct wins by three. Miss and your opponent wins.</p>':g.kind==='conversion'?'<p>Two-point conversion</p>':'')+
       g.opts.map(j=>act(g.q[j],'answer:'+j)).join('')+
       (g.half?act('50/50 · Remove two','half'):'')+(g.audible&&g.kind==='normal'?act('Audible · Change play','swap'):'')
   }else if(g.phase==='feedback'){
     html+='<h2 class="'+(g.hit?'yes':'no')+'">'+(g.hit?'Correct':'Incorrect')+'</h2><p>Your answer · '+g.q[g.pick]+'</p>'+
       (g.hit?'':'<strong>Correct answer · '+g.q[2]+'</strong>')+'<p>'+g.q[6]+'</p>'+act('Continue','next','primary')
   }else if(g.phase==='conversion'){
     html+='<h2>Touchdown</h2>'+act('Kick extra point · '+(gap===7?'Tie':'Win'),'extra','primary')+act('Go for two · Deep question','two')
   }else{
     html+='<h2>One more possession?</h2><p>Restart this drive with new questions. Used perks stay spent. You can use this once today.</p>'+act('Use second possession','redo','primary')+act('Accept loss','accept')
   }
   show(html)
   if(g.phase==='routes')glide($('#field b'),{left:[Math.max(0,g.x-(g.hit?[10,20,35][g.lane]:0))+'%',g.x+'%']},.42)
 }
 return {open}
})()

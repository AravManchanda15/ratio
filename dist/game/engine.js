// The Drive game engine. Pure rules over a JSON state, so a game can be saved and resumed mid-snap.
// Randomness comes from a seeded generator stored in the state. Questions come from Q (questions.js).
var Engine=(()=>{
 const LOOKS={
  base:{name:'Base defense',tell:'Balanced. No edge either way.',run:0,short:0,deep:0},
  blitz:{name:'Blitz',tell:'Six rushers. Deep +10, runs −2.',run:-2,short:-1,deep:10},
  two:{name:'Two-high safeties',tell:'Short +3. A missed deep ball is intercepted.',run:1,short:3,deep:-5,pick:true},
  box:{name:'Stacked box',tell:'Eight in the box. Runs −3, deep +8.',run:-3,short:0,deep:8},
  prevent:{name:'Prevent',tell:'Soft shell. Runs and short +4, deep −12.',run:4,short:4,deep:-12},
  goal:{name:'Goal-line front',tell:'Heavy front. Runs −2.',run:-2,short:0,deep:0}
 }
 const PLAYS={
  run:{name:'Run',fmt:'Over/Under · Stat duel',gain:'4–7 yd',risk:'Miss: stuffed'},
  short:{name:'Short pass',fmt:'4 choices',gain:'8–13 yd',risk:'Miss: incomplete'},
  deep:{name:'Deep shot',fmt:'Who am I · Name 3 · Match',gain:'18–45 yd',risk:'Miss: incomplete'},
  trick:{name:'Trick play',fmt:'Put in order',gain:'30+ yd',risk:'Miss: fumble',once:true}
 }
 const CALLS={
  fit:{name:'Run fit',beats:'run',tell:'Fill the gaps'},
  zone:{name:'Zone',beats:'short',tell:'Rally underneath'},
  deep:{name:'Deep help',beats:'deep',tell:'Cap the top'},
  blitz:{name:'Blitz',beats:null,tell:'Right answer = sack. Wrong = big play'}
 }
 const FORMS={heavy:'Under center · 2 TE',i:'I-formation',gun:'Shotgun · 3 WR',empty:'Empty backfield'}
 const FORM_GIVEN={run:{heavy:.55,i:.3,gun:.15,empty:0},short:{heavy:.05,i:.2,gun:.5,empty:.25},deep:{heavy:.1,i:.25,gun:.4,empty:.25}}
 const STAFF={
  oc:{balanced:{name:'Balanced',text:'No modifier.'},air:{name:'Air Raid',text:'Deep shots +5 yd.'},ground:{name:'Ground & Pound',text:'Runs never lose yards. +1 yd.'},
   clock:{name:'Clock Manager',text:'Four timeouts. Spikes save more time.'},west:{name:'West Coast',text:'Short passes +2 yd and stop the clock.'}},
  dc:{base:{name:'Base',text:'No modifier.'},blitz:{name:'Blitz Lab',text:'A sack forces a fumble 35% of the time.'},film:{name:'Film Room',text:'See the offense’s play odds from its formation.'},
   bend:{name:'Bend, Don’t Break',text:'Inside your 20, any right answer holds them to no gain.'}}
 }
 const yardText=b=>b>=100?'Goal':b===50?'Midfield':b<50?'Own '+b:'Opp '+(100-b)
 const rates=()=>DRIVE_DATA.rates
 function fgRate(dist){
  if(dist>66)return 0
  const row=rates().fg.slice().reverse().find(r=>dist>=r[0])
  return row?row[1]:1
 }
 function rand(s){let t=s.r=s.r+0x6D2B79F5>>>0;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}
 const roll=(s,a,b)=>a+Math.floor(rand(s)*(b-a+1))
 function weighted(s,w){let x=rand(s)*Object.values(w).reduce((a,b)=>a+b,0);for(const [k,v] of Object.entries(w)){x-=v;if(x<0)return k}return Object.keys(w)[0]}
 const lead=s=>s.score[0]-s.score[1]
 // ---------- Setup ----------
 function create(o){
  const s={v:2,mode:o.mode||'practice',seed:o.seed>>>0,r:o.seed>>>0,name:o.name||'Drive',team:o.team||null,opp:o.opp||null,
   score:(o.score||[0,0]).slice(),clock:o.clock??120,poss:o.poss||'us',ball:o.ball??25,down:o.down||1,togo:o.togo||10,
   to:[o.to??3,o.oppTo??3],pending:0,single:!!o.single,overtimeQ:!!o.overtimeQ,twoMin:(o.clock??120)<=120,
   perks:Object.assign({preview:true,audible:true,half:true},o.perks||{}),audible:false,half:false,
   hand:(o.hand||[]).map(c=>({...c,used:false})),staff:Object.assign({oc:'balanced',dc:'base'},o.staff||{}),
   lean:o.lean||null,rival:!!o.rival,count:{},calls:{},log:[],drives:[],phase:'call',trickUsed:false,events:[],start:{score:(o.score||[0,0]).slice(),ball:o.ball??25}}
  if(s.staff.oc==='clock')s.to[0]++
  s.audible=!!s.perks.audible;s.half=!!s.perks.half
  s.drive={start:s.ball,plays:0,poss:s.poss}
  if(s.poss==='them')beginDefense(s);else beginOffense(s)
  return s
 }
 // ---------- Offense ----------
 function pickLook(s){
  if(s.ball>=95)return 'goal'
  const late=s.clock<=120&&lead(s)<0,w={base:3,blitz:2,two:2,box:1}
  if(s.togo<=2)w.box=4
  if(s.togo>=8){w.two=3;w.blitz=3}
  if(late)w.prevent=lead(s)>=-8?1:3
  if(s.ball>=80){w.two=1;w.box=3}
  return weighted(s,w)
 }
 function beginOffense(s){
  s.poss='us';s.phase='call';s.look=pickLook(s);s.offer=offers(s)
 }
 const qseed=(s,k)=>Q.hash(s.seed,k,s.count[k]||0)
 function teamFor(s,side){
  const r=rand(s)
  if(side==='def')return s.opp&&r<(s.rival?.9:.65)?s.opp:null
  return (s.team||s.lean)&&r<.3?(s.team||s.lean):null
 }
 // Pre-draw the next question for each play so Topic preview can show it. Counters make daily drives reproducible.
 function offers(s){
  const out={},team=teamFor(s,'off')
  for(const call of Object.keys(PLAYS)){
   const kinds=Q.KINDS[call],f=kinds[Q.hash(s.seed,'call',call,s.calls[call]||0)%kinds.length]
   out[call]=Q.make(f,qseed(s,f),{team})
  }
  return out
 }
 function fourth(s){
  const dist=100-s.ball+17,make=fgRate(dist)
  return {dist,make,ep:+(make*3).toFixed(2),punt:Math.round(rates().punt)}
 }
 function actions(s){
  const a=[]
  if(s.phase==='call'){
   for(const k of Object.keys(PLAYS))if(!(k==='trick'&&s.trickUsed))a.push('play:'+k)
   if(s.pending&&s.to[0]>0)a.push('timeout')
   if(s.pending&&s.down<4)a.push('spike')
   if(s.down===4||s.clock<=40){const f=fourth(s);if(f.make>0)a.push('fg')}
   if(s.down===4&&!s.single)a.push('punt')
  }else if(s.phase==='question'||s.phase==='dquestion'){
   a.push('answer')
   if(s.audible&&s.phase==='question')a.push('audible')
   if(s.half&&[4].includes(s.q.opts.length)&&s.q.f!=='order'&&s.q.f!=='match'&&!s.q.cut)a.push('half')
   if(s.q.f==='who'&&!s.whoOpen)a.push('clue','open')
   s.hand.forEach((c,i)=>{if(!c.used&&cardFits(s,c))a.push('card:'+i)})
  }else if(s.phase==='pat')a.push('xp','two')
  else if(s.phase==='dcall'){for(const k of Object.keys(CALLS))a.push('d:'+k);if(s.pending&&s.to[0]>0&&lead(s)<=0)a.push('timeout')}
  else if(['result','dresult','kick'].includes(s.phase))a.push('next')
  return a
 }
 function cardFits(s,c){
  const def=s.phase==='dquestion',f=s.q.f
  if(c.fam==='D')return def
  if(def)return false
  if(c.fam==='QB')return ['mc','team','score','box','who','pick'].includes(f)&&(!(f==='who')||s.whoOpen)
  if(c.fam==='RB')return s.call==='run'
  return s.call==='short'||s.call==='deep'
 }
 function tick(s,sec){
  const before=s.clock
  s.clock=Math.max(0,s.clock-sec)
  if(!s.twoMin&&before>120&&s.clock<=120){s.clock=120;s.twoMin=true;s.pending=0;s.events.push('two-minute')}
 }
 function runoff(s,running){
  if(!running||s.events.includes('two-minute')){s.pending=0;return}
  const ahead=(s.poss==='us'?lead(s):-lead(s))>0
  s.pending=s.clock<=120?(ahead?38:20):(ahead?38:30)
 }
 function act(s,action,arg){
  s.events=[]
  const [cmd,val]=action.split(':')
  if(!actions(s).includes(action)&&!(cmd==='answer'&&actions(s).includes('answer')))throw Error('illegal '+action+' in '+s.phase)
  switch(cmd){
   case 'play':return call(s,val)
   case 'timeout':s.to[0]--;s.pending=0;s.events.push('timeout');return s
   case 'spike':tick(s,Math.min(s.pending,s.staff.oc==='clock'?6:9)+1);s.pending=0;s.down++;s.log.push({k:'spike'});s.events.push('spike');if(s.clock<=0)return endPossession(s,'clock');return s
   case 'fg':return kick(s)
   case 'punt':return punt(s)
   case 'audible':s.audible=false;s.calls[s.call]=(s.calls[s.call]||0)+1;s.offer=offers(s);s.q=s.offer[s.call];s.count[s.q.f]=(s.count[s.q.f]||0)+1;s.clue=1;s.whoOpen=s.q.f!=='who';s.events.push('audible');return s
   case 'half':{s.half=false;cut(s,2);return s}
   case 'clue':s.clue++;if(s.clue>=s.q.clues.length)s.whoOpen=true;return s
   case 'open':s.whoOpen=true;return s
   case 'card':return playCard(s,+val)
   case 'answer':return s.phase==='dquestion'?defend(s,arg):resolve(s,arg)
   case 'xp':{const good=rand(s)<rates().pat;if(good)s.score[0]++;s.log.push({k:'xp',ok:good});s.last={title:good?'Extra point good':'Extra point missed',tone:good?'yes':'no',text:'League PAT rate '+Math.round(rates().pat*1000)/10+'% ('+rates().span+')',kick:true};s.phase='kick';s.after='score';return s}
   case 'two':s.call='two';s.q=Q.make(Q.KINDS.short[Q.hash(s.seed,'two',s.count.two||0)%4],qseed(s,'two'),{});s.count.two=(s.count.two||0)+1;s.phase='question';s.clue=1;return s
   case 'd':return dcall(s,val)
   case 'next':return advance(s)
  }
  return s
 }
 function cut(s,n){
  const q=s.q,wrong=q.opts.map((_,i)=>i).filter(i=>q.f==='pick'?!q.a.includes(i):i!==q.a)
  q.cut=(q.cut||[]).concat(wrong.filter(i=>!(q.cut||[]).includes(i)).slice(0,n))
 }
 function call(s,k){
  if(s.pending){tick(s,s.pending);s.pending=0;if(s.clock<=0)return endPossession(s,'clock')}
  s.call=k;s.q=s.offer[k];s.calls[k]=(s.calls[k]||0)+1;s.count[s.q.f]=(s.count[s.q.f]||0)+1
  s.phase='question';s.clue=1;s.whoOpen=s.q.f!=='who';s.bonus={}
  if(k==='trick')s.trickUsed=true
  return s
 }
 function playCard(s,i){
  const c=s.hand[i];c.used=true
  const lv=c.lvl||1
  if(c.fam==='QB')cut(s,lv>=3?2:1)
  else if(c.fam==='RB')s.bonus.run=3+2*lv
  else if(c.fam==='D')s.bonus.stop=true
  else s.bonus.catch=6+3*lv
  s.events.push('card')
  return s
 }
 function resolve(s,resp){
  if(s.call==='ot')return overtime(s,resp)
  const g=Q.grade(s.q,resp),look=LOOKS[s.look],oc=s.staff.oc,k=s.call
  s.grade=g;s.resp=resp
  s.drive.plays++
  if(k==='two'){
   if(g.ok)s.score[0]+=2
   s.log.push({k:'two',ok:g.ok})
   s.last={title:g.ok?'Two-point try good':'Two-point try fails',tone:g.ok?'yes':'no'}
   s.phase='result';s.after='score';return s
  }
  let yd=0,stop=true,turnover=null,text=''
  if(k==='run'){
   if(g.ok){yd=roll(s,4,7)+look.run+(s.bonus.run||0)+(oc==='ground'?1:0);yd=Math.max(yd,s.bonus.run?s.bonus.run:1);text='Run for '+yd}
   else{yd=s.bonus.run?2:roll(s,-2,1);if(oc==='ground')yd=Math.max(0,yd);text=yd<0?'Stuffed for a loss of '+-yd:yd?'Stuffed after '+yd:'Stuffed at the line'}
   stop=false;tick(s,5)
  }else if(k==='short'){
   if(g.ok){yd=roll(s,8,13)+look.short+(s.bonus.catch||0)+(oc==='west'?2:0);text='Complete for '+yd;stop=oc==='west'}
   else text='Incomplete'
   tick(s,g.ok?6:5)
  }else if(k==='deep'){
   if(g.ok||g.partial){
    const full=s.q.f==='who'?[45,35,26,18][s.clue-1]:s.q.f==='match'?40:38
    yd=g.ok?full+look.deep+(oc==='air'?5:0):s.q.f==='match'?10:14
    yd+=s.bonus.catch||0;yd=Math.max(yd,6)
    text=g.ok?'Deep ball for '+yd:'Partial credit · short gain of '+yd
   }else if(look.pick){turnover='int';text='Intercepted. Two-high safety reads it'}
   else text='Incomplete deep'
   tick(s,g.ok?7:5)
  }else if(k==='trick'){
   if(g.ok){yd=roll(s,30,40);text='Trick play works for '+yd}
   else{turnover='fumble';text='Fumble on the trick play'}
   tick(s,8)
  }
  const from=s.ball
  s.ball=Math.min(100,s.ball+yd)
  const td=s.ball>=100
  s.log.push({k,ok:g.ok,partial:!!g.partial,yd:s.ball-from,f:s.q.f,to:turnover,td})
  s.last={title:g.ok?'Correct':g.partial?'Partly right':'Incorrect',tone:g.ok?'yes':g.partial?'mid':'no',text,yd:s.ball-from,from,turnover,td}
  if(turnover){s.phase='result';s.after='turnover';return s}
  if(s.ball<=0){s.score[1]+=2;s.last.text+='. Safety';s.phase='result';s.after='safety';return s}
  if(td){s.score[0]+=6;s.last.text='Touchdown!';s.phase='result';s.after='td';s.pending=0;return s}
  const first=s.ball-from>=s.togo
  if(first){s.down=1;s.togo=Math.min(10,100-s.ball);s.last.first=true}
  else{s.togo-=s.ball-from;s.down++}
  runoff(s,!stop&&(g.ok||k==='run'))
  s.phase='result'
  s.after=s.down>4?'downs':s.clock<=0?'clock':'next'
  return s
 }
 function kick(s){
  const f=fourth(s),good=rand(s)<f.make
  if(s.pending){tick(s,s.pending);s.pending=0}
  tick(s,5)
  s.log.push({k:'fg',ok:good,dist:f.dist})
  if(good)s.score[0]+=3
  s.last={title:good?'Field goal is good':'Field goal no good',tone:good?'yes':'no',text:f.dist+' yards · league make rate '+Math.round(f.make*100)+'% from there ('+rates().span+')',kick:true}
  s.phase='kick';s.after=good?'score':'missfg';s.missSpot=s.ball
  return s
 }
 function punt(s){
  if(s.pending){tick(s,s.pending);s.pending=0}
  tick(s,6)
  const land=s.ball+Math.round(rates().punt)
  s.log.push({k:'punt'})
  s.last={title:'Punt',tone:'mid',text:'Net '+Math.round(rates().punt)+' yards, the league average ('+rates().span+')',kick:true}
  s.phase='kick';s.after='punt';s.puntTo=land>=100?20:100-land
  return s
 }
 // After a result screen: decide what comes next.
 function advance(s){
  const a=s.after
  if(s.poss==='them')return advanceDefense(s)
  if(a==='td'){s.phase='pat';return s}
  if(a==='next'){
   if(s.clock<=0)return endPossession(s,'clock')
   s.look=pickLook(s);s.offer=offers(s);s.phase='call';return s
  }
  if(a==='score')return endPossession(s,'score')
  if(a==='turnover')return endPossession(s,'turnover',100-Math.min(99,s.ball+(s.log.at(-1).to==='int'?20:0)))
  if(a==='missfg')return endPossession(s,'missfg',Math.max(20,100-(s.missSpot-7)))
  if(a==='punt')return endPossession(s,'punt',s.puntTo)
  if(a==='downs')return endPossession(s,'downs',100-s.ball)
  if(a==='safety')return endPossession(s,'safety',35)
  if(a==='clock')return endPossession(s,'clock')
  return s
 }
 function endPossession(s,why,oppBall){
  s.drives.push({poss:s.poss,start:s.drive.start,end:s.ball,plays:s.drive.plays,why,score:s.score.slice()})
  if(s.single||s.clock<=0)return final(s)
  s.trickUsed=false
  if(s.poss==='us'){s.ball=why==='score'?35:why==='safety'?40:oppBall;s.down=1;s.togo=10;beginDefense(s)}
  else{s.ball=why==='score'?35:oppBall;s.down=1;s.togo=10;s.drive={start:s.ball,plays:0,poss:'us'};beginOffense(s)}
  s.drive={start:s.ball,plays:0,poss:s.poss}
  s.pending=0
  return s
 }
 // ---------- Defense ----------
 function oppPlan(s){
  const them=-lead(s),late=s.clock<=150
  let w={run:.45,short:.4,deep:.15}
  if(s.togo>=8)w={run:.15,short:.5,deep:.35}
  if(s.togo<=2)w={run:.65,short:.3,deep:.05}
  if(late&&them<0)w={run:.1,short:.55,deep:.35}
  if(late&&them>0)w={run:.8,short:.2,deep:0}
  return w
 }
 function beginDefense(s){
  s.poss='them'
  // Victory formation when the clock can't be stopped.
  if(-lead(s)>0&&s.clock<=(5-s.down)*40-s.to[0]*38){s.last={title:'Victory formation',tone:'no',text:'They kneel out the clock.',kick:true};s.log.push({k:'kneel'});s.clock=0;s.phase='dresult';s.after='clock';return s}
  if(s.down===4)return oppFourth(s)
  const w=oppPlan(s),play=weighted(s,w)
  const form=weighted(s,FORM_GIVEN[play])
  const odds={},tot=Object.keys(w).reduce((a,k)=>a+w[k]*FORM_GIVEN[k][form],0)
  for(const k of Object.keys(w))odds[k]=Math.round(w[k]*FORM_GIVEN[k][form]/tot*100)
  s.opp_={play,form,odds}
  s.phase='dcall'
  return s
 }
 function oppFourth(s){
  const dist=100-s.ball+17,them=-lead(s),late=s.clock<=240
  let choice='punt'
  if(dist<=55&&!(late&&them<-3))choice='fg'
  else if((late&&them<0)||(s.togo<=1&&s.ball>=50))choice='go'
  if(choice==='go'){s.down=4;const w=oppPlan(s),play=weighted(s,w),form=weighted(s,FORM_GIVEN[play]);s.opp_={play,form,odds:null,fourth:true};s.phase='dcall';return s}
  if(s.pending){tick(s,s.pending);s.pending=0}
  if(choice==='fg'){
   const good=rand(s)<fgRate(dist);tick(s,5)
   if(good)s.score[1]+=3
   s.log.push({k:'ofg',ok:!good})
   s.last={title:good?'They kick it through':'They miss the kick',tone:good?'no':'yes',text:dist+' yards · league make rate '+Math.round(fgRate(dist)*100)+'%',kick:true}
   s.phase='dresult';s.after=good?'score':'missfg';s.missSpot=s.ball;return s
  }
  tick(s,6)
  const land=s.ball+Math.round(rates().punt)
  s.log.push({k:'opunt'})
  s.last={title:'They punt',tone:'yes',text:'Net '+Math.round(rates().punt)+' yards',kick:true};s.phase='dresult';s.after='punt';s.puntTo=land>=100?20:100-land
  return s
 }
 function dcall(s,k){
  if(s.pending){tick(s,s.pending);s.pending=0;if(s.clock<=0){s.phase='dresult';s.after='clock';s.last={title:'Clock expires',tone:'mid',kick:true};return s}}
  s.dcall=k
  const play=s.opp_.play,kinds=Q.KINDS[play],team=teamFor(s,'def')
  const f=kinds[Q.hash(s.seed,'d',play,s.calls['d'+play]||0)%kinds.length]
  s.calls['d'+play]=(s.calls['d'+play]||0)+1
  s.q=Q.make(f,qseed(s,f),{team});s.count[f]=(s.count[f]||0)+1
  s.phase='dquestion';s.clue=1;s.whoOpen=f!=='who';s.bonus={};s.call=play
  return s
 }
 const DEF={run:[-2,2,4,7],short:[0,4,7,12],deep:[0,0,16,32]}
 function defend(s,resp){
  const g=Q.grade(s.q,resp),play=s.opp_.play,k=s.dcall,match=CALLS[k].beats===play
  let ok=g.ok||(g.partial&&k!=='blitz'),turnover=null,yd,text
  s.grade=g;s.resp=resp
  if(!ok&&s.bonus.stop){ok=true}
  const bend=s.staff.dc==='bend'&&s.ball>=80
  if(k==='blitz'){
   if(ok){yd=-7;text='Sack!';if(s.staff.dc==='blitz'&&rand(s)<.35){turnover='strip';text='Strip-sack! Ball is ours'}}
   else{yd={run:9,short:14,deep:40}[play];text='The blitz gets burned'}
  }else{
   const row=DEF[play],i=ok?(match?0:1):(match?2:3)
   yd=row[i]+(i?roll(s,-1,2):0)
   if(ok&&match&&play==='short'&&rand(s)<.2){turnover='int';text='Jumped the route. Interception!'}
   else if(ok&&match&&play==='deep'&&rand(s)<.45){turnover='int';text='Picked off deep!'}
   else if(bend&&ok){yd=0}
   text=text||(yd<=0?(play==='run'?'Stopped'+(yd<0?' for a loss of '+-yd:' at the line'):'Pass broken up'):(play==='run'?'Run':'Completion')+' for '+yd)
  }
  const from=s.ball
  s.ball=Math.max(1,Math.min(100,s.ball+yd))
  tick(s,play==='run'||yd>0?6:5)
  s.drive.plays++
  s.log.push({k:'d'+k,ok,play,yd:s.ball-from,to:turnover,f:s.q.f})
  s.last={title:ok?'Correct':g.partial?'Partly right':'Incorrect',tone:ok?'yes':'no',text,yd:s.ball-from,from,turnover,read:match,play}
  if(turnover){s.phase='dresult';s.after='turnover';return s}
  if(s.ball>=100){s.score[1]+=6;const xp=rand(s)<rates().pat;if(xp)s.score[1]++;s.last.text='Touchdown, '+(s.opp?Q.NAMES[s.opp]:'opponent')+(xp?'. Extra point good':'. Extra point missed');s.last.td=true;s.phase='dresult';s.after='score';return s}
  if(s.ball-from>=s.togo){s.down=1;s.togo=Math.min(10,100-s.ball);s.last.first=true}
  else{s.togo-=s.ball-from;s.down++}
  runoff(s,play==='run'||yd>0)
  s.phase='dresult'
  s.after=s.down>4?'downs':s.clock<=0?'clock':'next'
  return s
 }
 function advanceDefense(s){
  const a=s.after
  if(a==='next'){if(s.clock<=0)return endPossession(s,'clock');return beginDefense(s)}
  if(a==='score')return endPossession(s,'score')
  if(a==='turnover')return endPossession(s,'turnover',Math.max(1,100-s.ball))
  if(a==='missfg')return endPossession(s,'missfg',Math.max(20,100-(s.missSpot-7)))
  if(a==='punt')return endPossession(s,'punt',s.puntTo)
  if(a==='downs')return endPossession(s,'downs',100-s.ball)
  return endPossession(s,'clock')
 }
 // ---------- End ----------
 function final(s){
  if(s.overtimeQ&&s.score[0]===s.score[1]&&!s.otDone){
   s.otDone=true;s.call='ot';s.q=Q.make(Q.KINDS.deep[Q.hash(s.seed,'ot')%3],qseed(s,'ot'),{});s.phase='question';s.poss='us';s.clue=1;s.whoOpen=s.q.f!=='who';s.bonus={};s.ot=true
   return s
  }
  s.phase='final'
  const m=lead(s)
  s.result={outcome:m>0?'W':m<0?'L':'T',us:s.score[0],them:s.score[1],plays:s.log.length,
   correct:s.log.filter(l=>l.ok).length,answered:s.log.filter(l=>'ok' in l&&!['xp','fg','ofg'].includes(l.k)).length}
  return s
 }
 // Playoff overtime: one decisive deep question.
 function overtime(s,resp){
  const g=Q.grade(s.q,resp)
  s.grade=g;s.resp=resp
  if(g.ok)s.score[0]+=3;else s.score[1]+=3
  s.log.push({k:'ot',ok:g.ok,f:s.q.f})
  s.last={title:g.ok?'Correct · Walk-off field goal':'Incorrect · They win it in overtime',tone:g.ok?'yes':'no',text:'Playoff overtime'}
  s.phase='result';s.after='clock';s.single=true
  return s
 }
 // ---------- Situations ----------
 const SITUATIONS=[
  {name:'Two-minute drill',ball:25,clock:120,down:1,togo:10,score:[20,24],to:3,blurb:'Down 4. Need a touchdown.'},
  {name:'Backed up',ball:5,clock:150,down:1,togo:10,score:[17,23],to:2,blurb:'Own 5, down 6. Long field.'},
  {name:'Must have two',ball:45,clock:100,down:1,togo:10,score:[14,21],to:1,blurb:'Down 7. Touchdown plus two wins.'},
  {name:'Stolen possession',ball:55,clock:60,down:2,togo:10,score:[21,23],to:1,blurb:'Down 2. A field goal wins.'},
  {name:'Fourth and long',ball:30,clock:80,down:4,togo:12,score:[16,21],to:0,blurb:'4th and 12. Convert or lose.'},
  {name:'Last gasp',ball:65,clock:6,down:1,togo:10,score:[27,31],to:0,blurb:'Six seconds, 35 yards. One shot.'},
  {name:'Red zone',ball:80,clock:40,down:3,togo:6,score:[10,16],to:1,blurb:'3rd and 6 at the 20. Down 6.'},
  {name:'Sudden death',ball:40,clock:90,down:1,togo:10,score:[24,24],to:1,blurb:'Tied. Any score wins.'},
  {name:'No timeouts',ball:15,clock:80,down:1,togo:10,score:[13,16],to:0,blurb:'Down 3. No way to stop the clock.'},
  {name:'Goal line stand',ball:92,clock:40,down:1,togo:8,score:[24,20],to:2,oppTo:1,poss:'them',blurb:'You lead by 4. 1st and goal at your 8.'},
  {name:'Ice the kicker',ball:35,clock:60,down:3,togo:7,score:[23,24],to:2,blurb:'Down 1. Get into range.'},
  {name:'Field position',ball:60,clock:40,down:2,togo:10,score:[19,24],to:0,blurb:'Opp 40, down 5. Forty seconds.'},
  {name:'Protect the lead',ball:25,clock:110,down:1,togo:10,score:[27,24],to:2,oppTo:2,poss:'them',blurb:'Up 3. Their ball at the 25.'},
  {name:'Fourth quarter',ball:35,clock:420,down:1,togo:10,score:[17,20],to:3,oppTo:3,full:true,blurb:'Full quarter, both ways. Down 3.'}
 ]
 function situation(i,extra={}){
  const t=SITUATIONS[i]
  return Object.assign({name:t.name,ball:t.ball,clock:t.clock,down:t.down,togo:t.togo,score:t.score,to:t.to,oppTo:t.oppTo??3,poss:t.poss||'us',single:!t.full},extra)
 }
 return {create,act,actions,final,fourth,fgRate,yardText,lead,situation,SITUATIONS,LOOKS,PLAYS,CALLS,FORMS,STAFF}
})()

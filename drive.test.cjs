const test=require('node:test'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom'),fs=require('fs'),vm=require('vm')
const read=f=>fs.readFileSync('dist/'+f,'utf8')
const GAME=['game/data.js','game/questions.js','game/engine.js','game/profile.js']
// Pure context for generators and engine.
function pure(){
 const ctx={console};vm.createContext(ctx)
 for(const f of ['bank.js',...GAME.slice(0,3)])vm.runInContext(read(f).replace(/^const bank=/,'var bank='),ctx)
 return ctx
}
const right=q=>q.f==='pick'||q.f==='order'||q.f==='match'?q.a.slice():q.a
const wrong=q=>q.f==='pick'?[0,1,2,3,4,5].filter(i=>!q.a.includes(i)).slice(0,3):q.f==='order'?q.a.slice().reverse():q.f==='match'?[q.a[1],q.a[2],q.a[0]]:(q.a+1)%q.opts.length

test('legacy bank keeps its shape and order',()=>{
 const {bank}=pure()
 const rows=bank.flat()
 assert.ok(rows.length>6000)
 assert.equal(new Set(rows).size,rows.length)
 for(const row of rows){const p=row.split('|');assert.equal(p.length,7);assert.equal(new Set(p.slice(2,6)).size,4)}
})

test('every generated format is valid and its answer checks out against the data',()=>{
 const {Q,DRIVE_DATA:D}=pure()
 Q.index()
 const seasons=D.seasons,stat=(fam,k)=>D.stats[fam].indexOf(k)
 for(const f of Object.keys(Q.FORMAT_NAMES)){
  const ids=new Set()
  for(let i=0;i<400;i++){
   const q=Q.make(f,i*977+13)
   ids.add(q.q+q.opts.join())
   assert.ok(q.q&&q.why&&q.tag,f)
   assert.equal(new Set(q.opts).size,q.opts.length,f+' duplicate options')
   if(q.year)assert.ok(q.year>=2010&&q.year<=2025,f+' year '+q.year)
   for(const s of [q.q,q.why,...q.opts,...(q.clues||[]),...(q.right||[])])assert.doesNotMatch(s,/undefined|NaN|null|\[object/,f+': '+s)
   assert.equal(Q.grade(q,right(q)).ok,true,f)
   assert.equal(Q.grade(q,wrong(q)).ok,false,f)
  }
  assert.ok(ids.size>300,f+' should vary, got '+ids.size)
 }
 // Over/under: the line is never the value and the side is right.
 for(let i=0;i<300;i++){
  const q=Q.make('ou',i)
  const line=+q.opts[0].replace(/[^\d.]/g,''),actual=+q.why.match(/Actual: ([\d,.]+)/)[1].replace(/,/g,'')
  assert.notEqual(line,actual)
  assert.equal(q.a,actual>line?0:1,q.q)
 }
 // Duels: the answer really is larger, and never tied.
 for(let i=0;i<300;i++){
  const q=Q.make('duel',i),vals=q.why.split(' · ').filter(x=>x.includes(': ')).map(x=>+x.split(': ').at(-1).replace(/,/g,''))
  assert.equal(vals.length,2);assert.notEqual(vals[0],vals[1]);assert.ok(vals[q.a]>vals[1-q.a])
 }
 // Name 3 of 6: exactly the three right picks clear the threshold.
 for(let i=0;i<200;i++){
  const q=Q.make('pick',i),T=+q.q.match(/had ([\d,.]+)\+/)[1].replace(/,/g,''),vals=q.why.split(' · ').map(x=>+x.split(' ').at(-1).replace(/,/g,''))
  vals.forEach((v,j)=>assert.equal(v>=T,q.a.includes(j),q.why))
 }
 // Scout reports: the line identifies exactly one team-season.
 for(let i=0;i<200;i++){
  const q=Q.make('team',i),[y,rec,pf,pa]=q.q.split(' · ')
  const [w,l]=rec.split('–').map(Number)
  const hits=D.teams.filter(t=>t[0]===+y&&t[2]===w&&t[3]===l&&t[5]===parseInt(pf)&&t[6]===parseInt(pa))
  assert.equal(hits.length,1)
  assert.equal(q.team,hits[0][1])
 }
 assert.ok(seasons.length>4000&&stat('QB','py')>=0)
})

test('seeds are deterministic and team filters theme questions',()=>{
 const a=pure(),b=pure()
 for(const f of ['who','ou','box','score','team'])assert.equal(JSON.stringify(a.Q.make(f,42)),JSON.stringify(b.Q.make(f,42)))
 let themed=0
 for(let i=0;i<60;i++){const q=a.Q.make('who',i,{team:'SEA'});if(a.Q.player(q.card).teams.includes('SEA'))themed++}
 assert.ok(themed>=55,'who-am-I themed '+themed)
})

test('engine: downs, first downs, clock, timeouts and the two-minute warning',()=>{
 const {Engine,Q}=pure()
 const s=Engine.create({...Engine.situation(13),seed:7})
 assert.equal(s.phase,'call');assert.equal(s.down,1);assert.equal(s.togo,10)
 Engine.act(s,'play:run');Engine.act(s,'answer',wrong(s.q))
 assert.ok(s.down===2&&s.ball<=36&&s.ball>=33)
 Engine.act(s,'next')
 assert.ok(s.pending>0,'a run keeps the clock running')
 const before=s.clock;Engine.act(s,'timeout')
 assert.equal(s.pending,0);assert.equal(s.to[0],2);assert.equal(s.clock,before)
 Engine.act(s,'play:short');Engine.act(s,'answer',right(s.q))
 assert.equal(s.last.first,true);assert.equal(s.down,1)
 // Crossing 2:00 stops the clock once.
 const t=Engine.create({...Engine.situation(13),seed:9,clock:123})
 Engine.act(t,'play:run');Engine.act(t,'answer',right(t.q))
 assert.equal(t.clock,120);assert.equal(t.pending,0)
})

test('engine: look-driven risk, turnovers, kicks and scoring',()=>{
 const {Engine,Q}=pure()
 // A missed deep ball against two-high safeties is intercepted.
 let s=Engine.create({...Engine.situation(13),seed:3});s.look='two'
 Engine.act(s,'play:deep');if(s.q.f==='who')Engine.act(s,'open');Engine.act(s,'answer',wrong(s.q))
 assert.equal(s.last.turnover,'int');Engine.act(s,'next');assert.equal(s.poss,'them')
 // Trick play misses are fumbles and the trick is once per possession.
 s=Engine.create({...Engine.situation(0),seed:5})
 Engine.act(s,'play:trick');Engine.act(s,'answer',right(s.q))
 assert.ok(s.ball>=55);Engine.act(s,'next')
 assert.ok(!Engine.actions(s).includes('play:trick'))
 // Who am I pays more for fewer clues.
 const gains=[]
 for(const clues of [1,4]){
  const t=Engine.create({...Engine.situation(13),seed:11,ball:20});t.look='base'
  t.offer.deep=Q.make('who',5)
  Engine.act(t,'play:deep');for(let i=1;i<clues;i++)Engine.act(t,'clue');if(!t.whoOpen)Engine.act(t,'open')
  Engine.act(t,'answer',right(t.q));gains.push(t.last.yd)
 }
 assert.deepEqual(gains,[45,18])
 // Field goal odds follow the real distance table, and a touchdown leads to a PAT choice.
 assert.equal(Engine.fgRate(35),.939);assert.equal(Engine.fgRate(52),.694);assert.equal(Engine.fgRate(70),0)
 s=Engine.create({...Engine.situation(6),seed:2,ball:97,down:1,togo:3})
 Engine.act(s,'play:short');Engine.act(s,'answer',right(s.q))
 assert.equal(s.last.td,true);assert.equal(s.score[0],16)
 Engine.act(s,'next');assert.equal(s.phase,'pat')
 Engine.act(s,'two');Engine.act(s,'answer',right(s.q))
 assert.equal(s.score[0],18);Engine.act(s,'next')
 assert.equal(s.phase,'final');assert.equal(s.result.outcome,'W')
 // Fourth down shows FG and punt in a full game.
 s=Engine.create({...Engine.situation(13),seed:4,ball:70,down:4,togo:6})
 assert.ok(Engine.actions(s).includes('fg')&&Engine.actions(s).includes('punt'))
 Engine.act(s,'punt');Engine.act(s,'next');assert.equal(s.poss,'them');assert.equal(s.phase,'dcall')
})

test('engine: defense reads, stops and full games always finish',()=>{
 const {Engine}=pure()
 const s=Engine.create({...Engine.situation(9),seed:21})
 assert.equal(s.phase,'dcall')
 const play=s.opp_.play,call={run:'fit',short:'zone',deep:'deep'}[play]
 Engine.act(s,'d:'+call);if(s.q.f==='who')Engine.act(s,'open');Engine.act(s,'answer',right(s.q))
 assert.equal(s.last.read,true);assert.ok(s.last.yd<=0)
 // Bots of different skill finish every situation without getting stuck.
 const out={}
 for(const skill of [.3,.9])for(let g=0;g<140;g++){
  const t=Engine.create({...Engine.situation(g%14),seed:g*31+1,opp:'KC'})
  let n=0
  while(t.phase!=='final'&&n++<500){
   const a=Engine.actions(t)
   if(t.phase==='call'){const p=a.includes('fg')&&Engine.fourth(t).make>.6?'fg':a.includes('punt')&&t.togo>4?'punt':a.filter(x=>x.startsWith('play:'))[g%3];Engine.act(t,p)}
   else if(t.phase.endsWith('question')){if(t.q.f==='who'&&!t.whoOpen)Engine.act(t,'open');else Engine.act(t,'answer',(g*7+n)%10<skill*10?right(t.q):wrong(t.q))}
   else if(t.phase==='dcall')Engine.act(t,a[n%4])
   else if(t.phase==='pat')Engine.act(t,'xp')
   else Engine.act(t,'next')
  }
  assert.equal(t.phase,'final','stuck in '+t.name)
  ;(out[skill]||=[]).push(t.result.outcome)
 }
 const wins=k=>out[k].filter(x=>x==='W').length
 assert.ok(wins(.9)>wins(.3)+30,'knowledge should matter: '+wins(.9)+' vs '+wins(.3))
})

test('app: lobby, a played drive, tab retention, locker room and daily share',async()=>{
 const html=read('index.html').replace(/<script src="(\w+.js)"><\/script>/g,(_,f)=>'<script>'+read(f)+'</script>')
 const w=new JSDOM(html,{runScripts:'dangerously',url:'https://example.org',beforeParse(w){w.scrollTo=()=>{}}}).window
 const clickTab=i=>w.document.querySelector('nav [data-page="'+i+'"]').click()
 clickTab(4)
 assert.equal(w.document.querySelector('nav [aria-current]').textContent,'Drive')
 for(const f of ['bank.js','perks.js','fixtures.js','franchise.js',...GAME,'drive.js']){const el=w.document.createElement('script');el.textContent=read(f).replace(/^const bank=/,'var bank=');w.document.head.append(el)}
 const run=s=>w.eval(s),text=()=>w.document.querySelector('#game').textContent,tap=a=>{const el=w.document.querySelector('[data-a="'+a+'"]');assert.ok(el,a+' missing: '+text().slice(0,300));el.click()}
 await new Promise(r=>setTimeout(r,20))
 assert.match(text(),/Daily drive/i)
 assert.match(text(),/Kick off/)
 tap('start');await new Promise(r=>setTimeout(r,10))
 assert.ok(w.document.querySelector('.board'))
 assert.equal(w.document.querySelectorAll('.plays .play').length,4)
 tap('play:short')
 const prompt=w.document.querySelector('.prompt').textContent
 clickTab(0);assert.ok(w.document.querySelector('#game').hidden)
 clickTab(4);assert.equal(w.document.querySelector('.prompt').textContent,prompt)
 const q=run('Drive.current.s.q')
 tap('answer:'+((q.a+1)%4))
 assert.match(text(),/Incorrect/);assert.match(text(),/Correct answer/)
 assert.ok(text().includes(q.opts[q.a]))
 tap('next')
 // Multi-step widgets: pick then lock in.
 let s=run('Drive.current.s')
 s.offer.deep=run('Q.make("pick",5)');tap('play:deep')
 const pq=run('Drive.current.s.q')
 for(const i of pq.a)tap('pick:'+i)
 tap('submit');assert.match(text(),/Correct/)
 assert.ok(run('Profile.data.answered')>=2)
 assert.ok(JSON.parse(w.localStorage.getItem('ratio.drive.v1')).stats.f.pick)
 tap('exit');tap('locker');assert.match(text(),/By format/)
 tap('tab:staff');assert.match(text(),/Air Raid/)
 tap('tab:film');assert.ok(text().includes(q.opts[q.a]))
 tap('lobby')
 // Daily drive: play to the end, then the grid is saved and shareable as text.
 tap('daily')
 let n=0
 while(run('Drive.current.s.phase')!=='final'&&n++<200){
  const ph=run('Drive.current.s.phase'),a=run('Engine.actions(Drive.current.s)')
  if(ph==='call')tap(a.find(x=>x.startsWith('play:')))
  else if(ph.endsWith('question')){
   const cq=run('Drive.current.s.q')
   if(cq.f==='who'&&!run('Drive.current.s.whoOpen'))tap('open')
   else if(typeof cq.a==='number')tap('answer:'+cq.a)
   else run('(()=>{const q=Drive.current.s.q;Engine.act(Drive.current.s,"answer",q.a.slice());Drive.render()})()')
  }
  else if(ph==='dcall')tap(a[0])
  else if(ph==='pat')tap('xp')
  else tap('next')
 }
 assert.match(text(),/FINAL/)
 const day=run('Profile.daily(date())')
 assert.ok(day&&day.grid.length>0)
 tap('lobby');assert.match(text(),/Copy result/)
 assert.equal(w.localStorage.getItem('ratio'),null,'the game never writes the diary')
 w.close()
})

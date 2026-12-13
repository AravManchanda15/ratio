const test=require('node:test'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom'),fs=require('fs')
const read=f=>fs.readFileSync('dist/'+f,'utf8')
const key='ratio.franchise.v1'
const html=read('index.html').replace(/<script src="(\w+.js)"><\/script>/g,(_,f)=>'<script>'+read(f)+'</script>')
const FILES=['bank.js','perks.js','fixtures.js','franchise.js','game/data.js','game/questions.js','game/engine.js','game/profile.js','drive.js']
const tick=()=>new Promise(r=>setTimeout(r,5))
async function launch(t,saved,diary){
 const w=new JSDOM(html,{runScripts:'dangerously',url:'https://example.org',beforeParse(w){
   w.scrollTo=()=>{}
   if(saved)w.localStorage.setItem(key,saved)
   if(diary)w.localStorage.ratio=diary
 }}).window
 t.after(()=>w.close())
 w.go(4)
 for(const f of FILES){const el=w.document.createElement('script');el.textContent=read(f).replace(/^const bank=/,'var bank=');w.document.head.append(el)}
 await tick()
 const text=()=>w.document.querySelector('#game').textContent
 const tap=id=>{
   const el=w.document.querySelector('[data-play="'+id+'"],[data-a="'+id+'"]')
   assert.ok(el,id+' missing in '+text().slice(-320))
   el.click()
 }
 const save=()=>w.localStorage.getItem(key)
 const season=()=>JSON.parse(save()).season
 w.document.querySelector('#game [data-a="mode:2"]').click()
 await tick()
 if(!saved)tap('create')
 // Play the live game screen with perfect answers and correct defensive reads.
 const finishGame=(skill=1)=>{
   let n=0
   while(w.eval('Drive.current.s.phase')!=='final'&&n++<400){
     const s=w.eval('Drive.current.s'),a=w.eval('Engine.actions(Drive.current.s)')
     if(s.phase==='call'){
       const look=s.look,p=a.includes('fg')&&s.down===4?'fg':look==='two'||s.ball>=88?'play:short':'play:deep'
       tap(a.includes(p)?p:'play:short')
     }else if(s.phase.endsWith('question')){
       if(s.q.f==='who'&&!s.whoOpen){tap('open');continue}
       const ok=(n%10)<skill*10
       w.eval('(()=>{const q=Drive.current.s.q;Drive.current.s.q.f;})()')
       if(typeof s.q.a==='number')tap('answer:'+(ok?s.q.a:(s.q.a+1)%s.q.opts.length))
       else w.eval('Engine.act(Drive.current.s,"answer",'+JSON.stringify(ok?s.q.a:s.q.a.slice().reverse())+');Drive.current.after(Drive.current.s);Drive.render()')
     }else if(s.phase==='dcall')tap('d:'+(skill?{run:'fit',short:'zone',deep:'deep'}[s.opp_.play]:'blitz'))
     else if(s.phase==='pat')tap(w.eval('Drive.current.s.score[0]-Drive.current.s.score[1]')===-1?'two':'xp')
     else tap('next')
   }
   assert.equal(w.eval('Drive.current.s.phase'),'final')
 }
 return {w,tap,season,save,text,finishGame}
}
const fakeResults=(n,w=n)=>Array.from({length:n},(_,i)=>({i,outcome:i<w||i>=17?'W':'L',us:24,them:21}))

test('play real fourth quarters, record headlines and keep the diary untouched',async t=>{
 const {tap,season,finishGame,text,w}=await launch(t)
 for(let g=0;g<3;g++){
   tap('kick')
   assert.ok(w.document.querySelector('.board'))
   assert.ok(season().game.s.v===2,'engine state saved')
   finishGame()
   const done=season().results.length
   if(text().includes('One more possession'))tap('faccept')
   else tap('fhub')
   assert.equal(season().results.length,g+1,'game '+g+' committed ('+done+')')
 }
 assert.equal(season().feed.length,3)
 assert.match(text(),/HEADLINES/)
 assert.match(season().feed[0],/^Game 1: /)
 assert.equal(w.localStorage.ratio,undefined)
 assert.ok(JSON.parse(w.localStorage.getItem('ratio.drive.v1')).answered>5)
})

test('rivals, bye, playoff overtime and elimination',async t=>{
 const a=await launch(t)
 const data=JSON.parse(a.save())
 data.season.results=fakeResults(17,13)
 const b=await launch(t,JSON.stringify(data))
 assert.match(b.text(),/Wild Card bye/)
 b.tap('kick')
 assert.equal(b.season().game.i,18)
 assert.equal(b.season().game.s.perks.preview,false,'hostile crowd hides topics')
 b.w.eval('(()=>{const s=Drive.current.s;s.score=[s.score[1],s.score[1]];Engine.final(s);Drive.current.after(s);Drive.render()})()')
 assert.match(b.text(),/PLAYOFF OVERTIME/)
 const q=b.w.eval('Drive.current.s.q')
 b.w.eval('(()=>{const q=Drive.current.s.q;Engine.act(Drive.current.s,"answer",'+JSON.stringify(q.f==='pick'?[0,1,2,3,4,5].filter(i=>!q.a.includes(i)).slice(0,3):q.f==='match'?[q.a[1],q.a[2],q.a[0]]:q.a+1)+');Drive.current.after(Drive.current.s);Drive.render()})()')
 b.tap('next')
 assert.equal(b.season().results.at(-1).outcome,'L')
 b.tap('fhub')
 assert.match(b.text(),/Eliminated/)
 // Division opponents are flagged as rivals.
 const F=b.w.eval('Franchise')
 assert.equal(F.rival('BUF','@MIA'),true);assert.equal(F.rival('BUF','KC'),false)
})

test('v1 saves migrate mid-game and second possession works once',async t=>{
 const diary=JSON.stringify({saved:[],log:[0,1,2].map(i=>{let d=new Date();d.setDate(d.getDate()-i);return {d:new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10),s:1,p:150,c:1400}})})
 const legacy={archive:[{team:'KC',record:'12–5–0',result:'Eliminated · Divisional'}],season:{team:'BUF',results:fakeResults(2),schedule:['@MIA','NYJ','@TB','@MIA','NE','@ATL','@NE','CAR','KC','@MIA','TB','PIT','@HOU','@NE','CIN','@CLE','PHI','NYJ','KC','BAL','PHI'],seen:['0:1'],
  game:{i:2,bonus:{preview:true,audible:true,half:true,boost:true,retry:true,today:'2000-01-01'},decks:[[1,2],[3],[4]],x:45,left:3,down:2,phase:'question',half:false,audible:true,second:false,lane:1,kind:'normal',q:['x'],opts:[2,3,4,5]}}}
 const a=await launch(t,JSON.stringify(legacy),diary)
 assert.match(a.text(),/In progress/)
 const g=a.season().game
 assert.ok(g.s&&g.s.ball===45&&g.s.down===2&&g.s.clock===60&&g.s.single)
 assert.equal(g.s.half,false)
 a.tap('resume')
 a.finishGame(0)
 if(a.season().game?.retry){
   a.tap('fredo')
   assert.equal(a.season().game.second,true)
   a.finishGame(0)
   assert.equal(a.w.document.querySelector('[data-a="fredo"]'),null,'only one retry')
 }
 assert.ok(a.season().results.length===3||a.season().game?.retry===undefined)
 assert.equal(a.w.localStorage.ratio,diary)
 assert.match(a.save(),/Eliminated · Divisional/)
})

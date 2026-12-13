const test=require('node:test'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom'),fs=require('fs')
const read=f=>fs.readFileSync('dist/'+f,'utf8')
const key='ratio.franchise.v1'
const html=read('index.html').replace(/<script src="(\w+.js)"><\/script>/g,(_,f)=>'<script>'+read(f)+'</script>')
function launch(t,saved,diary){
 const w=new JSDOM(html,{runScripts:'dangerously',url:'https://example.org',beforeParse(w){
   w.scrollTo=()=>{}
   if(saved)w.localStorage.setItem(key,saved)
   if(diary)w.localStorage.ratio=diary
 }}).window
 t.after(()=>w.close())
 w.go(4)
 for(const f of ['bank.js','perks.js','fixtures.js','franchise.js','drive.js']){
   const el=w.document.createElement('script');el.textContent=read(f);w.document.head.append(el)
 }
 const text=()=>w.document.querySelector('#game').textContent
 const tap=id=>{
   const el=w.document.querySelector('[data-play="'+id+'"]')
   assert.ok(el,id+' missing in '+text().slice(-320))
   el.click()
 }
 const save=()=>w.localStorage.getItem(key)
 const season=()=>JSON.parse(save()).season
 w.document.querySelector('#game .split button:last-child').click()
 if(!saved)tap('create')
 const answer=(yes=true)=>{
   tap('answer:'+(yes?2:season().game.opts.find(j=>j!==2)))
   assert.match(text(),yes?/Correct/:/Incorrect/)
   tap('next')
 }
 const win=()=>{
   tap('kick')
   while(season().game.phase==='routes'){tap('route:2');answer()}
   tap('two');answer()
   tap('back')
 }
 const lose=()=>{
   tap('kick')
   for(let j=0;j<4;j++){tap('route:1');answer(false)}
 }
 return {w,tap,season,save,text,win,lose,answer}
}
test('play a season with bye, win championship and retain history',t=>{
 const {tap,season,win,text,w}=launch(t)
 for(let j=0;j<20;j++)win()
 assert.equal(season().results[17].i,18)
 assert.match(text(),/Super Bowl champions/)
 tap('archive');tap('create')
 assert.match(text(),/Season history · 1/)
 assert.equal(w.localStorage.ratio,undefined)
})
test('nine wins, wild card, overtime and elimination',t=>{
 const {win,lose,tap,answer,season,text}=launch(t)
 for(let j=0;j<9;j++)win()
 for(let j=0;j<8;j++){lose();tap('back')}
 tap('kick')
 assert.equal(season().game.i,17)
 for(let j=0;j<2;j++){tap('route:2');answer()}
 tap('extra');tap('back')
 lose();tap('back')
 assert.match(text(),/Eliminated/)
})
test('reload after narrowing, preserve questions, retry only once, diary unchanged',t=>{
 const diary=JSON.stringify({saved:[],log:[0,1,2].map(i=>{let d=new Date();d.setDate(d.getDate()-i);return {d:new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10),s:1,p:150,c:1400}})})
 const a=launch(t,null,diary)
 a.tap('kick');a.tap('route:0');a.tap('half')
 const b=launch(t,a.save(),diary)
 b.tap('resume');assert.equal(a.text(),b.text())
 b.answer(false)
 for(let i=0;i<3;i++){b.tap('route:0');b.answer(false)}
 b.tap('redo')
 assert.equal(b.season().game.half,false)
 for(let i=0;i<4;i++){b.tap('route:0');b.answer(false)}
 b.tap('back');b.lose()
 assert.equal(b.season().results.length,2)
 assert.equal(b.w.localStorage.ratio,diary)
})
test('playoff tie goes to a decisive question',t=>{
 const a=launch(t)
 const data=JSON.parse(a.save())
 data.season.results=Array.from({length:19},(_,i)=>({i,outcome:i<10||i>=17?'W':'L',us:24,them:21}))
 const b=launch(t,JSON.stringify(data))
 b.win()
 b.tap('kick')
 for(let j=0;j<3;j++){b.tap('route:2');b.answer()}
 b.tap('extra')
 assert.match(b.text(),/Playoff overtime/)
 b.answer(false)
 assert.equal(b.season().results.at(-1).outcome,'L')
})

const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const {JSDOM}=require('jsdom')
const file=n=>fs.readFileSync('dist/'+n,'utf8')
const html=file('index.html').replace(/<script src="([\w.-]+\.js)"><\/script>/g,(_,n)=>'<script>'+file(n)+'</script>')
const first={n:'Tofu',s:1,d:'2026-10-20',m:'Dinner',c:80,p:9,h:null,f:4,parts:[[2,3]]}
function app(t){
 const requests=[]
 let remote={version:0,log:[]}
 const errors=[]
 const w=new JSDOM(html,{url:'https://ratioapp-lemon.vercel.app/#connect',runScripts:'dangerously',beforeParse(w){
   w.localStorage.ratio=JSON.stringify({log:[first],saved:[first],weights:{'2026-10-20':160}})
   w.localStorage['ratio.onboarded']='1'
   w.scrollTo=()=>{}
   w.addEventListener('error',e=>errors.push(e.message))
   w.HTMLDialogElement.prototype.showModal=function(){this.open=true}
   w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))}
   w.fetch=async(url,options)=>{
     if(url!=='/api/diary')return {ok:false}
     const body=options.body&&JSON.parse(options.body)
     requests.push({method:options.method,body})
     if(options.method==='PUT'){
       assert.equal(body.version,remote.version)
       remote.log=body.log;remote.version++
     }
     return {ok:true,json:async()=>structuredClone(remote)}
   }
 }}).window
 t.after(()=>{w.close();assert.deepEqual(errors,[])})
 return {w,requests,remote,get:sel=>w.document.querySelector(sel),local:()=>JSON.parse(w.localStorage.ratio)}
}
test('opt-in diary sync uploads only food records, merges offline logs and detects conflicting edits',async t=>{
 const {w,get,remote,requests,local}=app(t)
 assert.equal(requests.length,0)
 get('#cloudCode').value='a'.repeat(32)
 await get('#cloudAction').onclick()
 assert.equal(remote.log.length,1,get('[data-cloud-status]').textContent)
 assert.deepEqual(remote.log[0].parts,[[2,3]])
 assert.ok(!('weights' in (requests.find(x=>x.method==='PUT').body||{})))
 assert.equal(remote.log[0].h,null)
 assert.match(remote.log[0].id,/^e/)
 const id=remote.log[0].id
 remote.log[0].m='Breakfast';remote.version++
 remote.log.push({...remote.log[0],id:'eadd',n:'Banana'})
 w.eval('S.log.push({...S.log[0],id:"enew",n:"Egg"});save()')
 await w.eval('diaryCloud.sync()')
 assert.equal(local().log.length,3)
 assert.equal(remote.log.length,3)
 assert.ok(local().log.find(x=>x.id===id).parts)
 await w.eval('diaryCloud.sync()')
 assert.equal(remote.log.length,3)
 remote.log[0].c=150;remote.version++
 w.eval('S.log[0].c=131;save()')
 await w.eval('diaryCloud.sync()')
 assert.equal(remote.log[0].c,150)
 assert.equal(local().log[0].c,131)
 await get('#cloudRemote').onclick()
 assert.equal(local().log[0].c,150)
 assert.deepEqual(local().log[0].parts,[[2,3]])
 remote.log.splice(0,1);remote.version++
 await w.eval('diaryCloud.sync()')
 assert.equal(local().log.length,2)
})

// The wire format carries food entries only (see dist/dish.js). No settings,
// credentials, game state, watch activity, profile or weights travel with it.
const diaryCloud=(()=>{
 const storage='ratio.connection.v1'
 const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')
 // Whole dishes travel: base, extra, ingredient lines and sources (dist/dish.js).
 const row=x=>ratioDish.wire(x)
 // Read-only copy of dated goals and day plans for the MCP connector's progress.
 const num=v=>Number.isFinite(+v)&&v!==null&&v!==''&&+v>=0&&+v<=1e5?+v:null
 function goalsCopy(){
   const goalLog=(S.goalLog||[]).filter(g=>/^\d{4}-\d{2}-\d{2}$/.test(g.from)).slice(-500).map(g=>({from:g.from,goal:num(g.goal),cal:num(g.cal),low:num(g.low),high:num(g.high)}))
   const plans={}
   for(const [d,v] of Object.entries(S.plans||{}).slice(-3000)){
     if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!v||typeof v!=='object')continue
     const p={}
     if(v.type===0||v.type===1)p.type=v.type
     for(const k of ['burn','gap','proteinGoal'])if(num(v[k])!=null)p[k]=num(v[k])
     plans[d]=p
   }
   return {goalLog,plans}
 }
 function identify(log,legacy=false){
   const ids=new Set()
   for(const x of log){
     if(!/^e[A-Za-z0-9_-]{1,127}$/.test(x.id)||ids.has(x.id)){
       x.id='e'+token().slice(0,24)
       x.t=legacy?0:Date.now()
     }
     ids.add(x.id)
   }
 }
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
 const index=log=>new Map(log.map(x=>[x.id,x]))
 function reconcile(base,local,remote,choice){
   const prev=index(base.map(row)),here=index(local),there=index(remote.map(row))
   const result=[],conflicts=[]
   for(const id of new Set([...here.keys(),...there.keys()])){
     const before=prev.get(id),x=here.get(id),a=x&&row(x),b=there.get(id)
     if(same(a,b)||same(b,before)){if(x)result.push(x);continue}
     if(!same(a,before)){
       conflicts.push({local:a,remote:b})
       if(choice!=='remote'){if(x)result.push(x);continue}
     }
     if(!b)continue
     // A change to date or category retains rich local portions. A remote
     // replacement of the nutrition must not silently restore the old recipe.
     if(x&&['n','c','p','h','f','u','s'].every(k=>a[k]===b[k])){
       const copy={...x,...b}
       for(const k of ['planned','edited','estimated','src',...ratioDish.RICH])if(b[k]==null)delete copy[k]
       result.push(copy)
     }else result.push(b)
   }
   return {result,conflicts}
 }
 function load(){
   try{return JSON.parse(localStorage.getItem(storage)||'null')}catch{return null}
 }
 let session=load(),busy=false,applying=false,timer,problem='',review=null
 function status(){
   if(!session)return 'Only on this device'
   if(problem)return problem
   if(busy)return 'Syncing…'
   return session.last?'Synced '+new Date(session.last).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'Waiting to sync'
 }
 function notify(text=''){
   problem=text
   for(const node of document.querySelectorAll('[data-cloud-status]'))node.textContent=status()
   const badge=$('#cloudIssue')
   if(badge){badge.hidden=!text;badge.textContent=text}
 }
 function store(data){
   localStorage.setItem(storage,JSON.stringify(data))
   session=data
 }
 async function call(method,body,device=session?.device){
   const headers={'Content-Type':'application/json'}
   if(device)headers.Authorization='Bearer '+device
   const res=await fetch('/api/diary',{method,headers,body:body&&JSON.stringify(body),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(16000)})
   if(!res.ok)throw Object.assign(new Error('Sync request failed'),{status:res.status})
   return res.json()
 }
 function error(e){
   if(e.status===401)return 'Access expired. Request a new code.'
   if(e.status===409)return 'A newer edit arrived. Sync again.'
   if(e.status===400)return 'Check your code or diary values.'
   if(e.status===413)return 'Diary exceeds the cloud size limit.'
   if(e.name==='QuotaExceededError')return 'Device storage full. Back up before retrying.'
   return 'Sync unavailable. Check your connection and retry.'
 }
 function queue(delay=850){
   if(!session||applying||blocked||review)return
   clearTimeout(timer)
   timer=setTimeout(()=>sync(),delay)
 }
 function canApply(){
   return !blocked&&(!D.open||!!$('#cloudPanel'))&&localStorage.getItem('ratio')===lastRead&&load()?.device===session?.device
 }
 async function sync(choice){
   if(busy){queue(1200);return}
   if(!session||blocked||D.open&&!$('#cloudPanel'))return
   busy=true;notify()
   try{
     if(!canApply())throw Error()
     const current=await call('GET')
     if(!canApply())return
     const before=JSON.stringify(S.log)
     if(review&&(review.version!==current.version||review.before!==before))choice=null
     const {result,conflicts}=reconcile(session.base,S.log,current.log,choice)
     if(conflicts.length&&!choice){
       review={version:current.version,before,conflicts}
       notify('Conflicting edits · review in Cloud diary')
       if($('#cloudPanel'))showConflicts()
       return
     }
     const log=result.map(row)
     const goals=goalsCopy()
     const remote=same(log,current.log.map(row))&&same(goals,session.goals)?current:await call('PUT',{version:current.version,log,goals})
     if(!canApply()||before!==JSON.stringify(S.log)){queue();return}
     // The server recomputes dish totals. Adopt its copy so the next sync sees no change.
     const stored=index(remote.log)
     for(const [i,x] of result.entries()){
       const b=stored.get(x.id)
       if(b&&!same(row(x),b))result[i]=b
     }
     if(!same(S.log,result)){
       applying=true
       const old=S.log
       S.log=result
       if(!save()){S.log=old;throw Error()}
       prev=null
       $('aside').textContent=''
       if(page===0||page===2)render()
     }
     store({device:session.device,base:remote.log,version:remote.version,last:Date.now(),goals})
     review=null
     if($('#cloudConflict'))$('#cloudConflict').replaceChildren()
     notify()
   }catch(e){notify(error(e))}
   finally{applying=false;busy=false;notify(problem)}
 }
 function showConflicts(){
   const box=$('#cloudConflict')
   if(!box||!review)return
   const desc=x=>x?esc(x.d+' · '+x.m+' · '+x.n+' · '+fmt(x.c*x.s)+' kcal · '+fmt(x.p*x.s)+' g P'):'Deleted'
   box.innerHTML='<h3>Choose which edits to keep</h3>'+review.conflicts.map(c=>'<p>Phone · '+desc(c.local)+'<br>Cloud · '+desc(c.remote)+'</p>').join('')+
     '<p>Applies to these conflicts only. Other changes are kept.</p><button class="wide" id="cloudLocal">Keep phone versions</button><button class="wide" id="cloudRemote">Keep cloud versions</button>'
   $('#cloudLocal').onclick=()=>sync('local')
   $('#cloudRemote').onclick=()=>sync('remote')
 }
 function settings(){
   return '<p data-cloud-status>'+esc(status())+'</p><button class="wide" type="button" onclick="diaryCloud.open()">'+(session?'Manage cloud diary':'Connect cloud diary')+'</button>'
 }
 function open(repair=false){
   const pair=!session||repair
   sheet('Cloud diary','<div id="cloudPanel"><p data-cloud-status role="status">'+esc(status())+'</p>'+
    (pair?'<h2>Connect this diary</h2><p>This shares '+S.log.length+' existing entries and future food logs with the owner of this Ratio workspace. The owner can read, add, change and delete entries. Only use a code from your own workspace.</p>'+
      '<p>Nutrition, portions, ingredient lines, food names, sources and dates sync through private Vercel storage. Weight, settings, saved foods and watch data remain local. Keep a backup. Reconnecting replaces the previous device connection.</p>'+
      '<label>Single-use pairing code<input id="cloudCode" type="password" autocomplete="off" autocapitalize="off" placeholder="Paste code"></label>':
      '<p>Food log changes sync when you open Ratio, return online or save. Keep logging offline on this device. Whole dishes sync with their ingredient lines.</p>'+
      '<div id="cloudConflict"></div><h3>Connected AI apps</h3><div id="cloudGrants"><p>Checking…</p></div><button class="wide" id="cloudRepair">Use a new pairing code</button><button class="wide" id="cloudOff">Disconnect this device</button><p>Disconnecting stops sync. Both copies remain.</p>')+
     '</div>', '<button class="primary wide" id="cloudAction">'+(pair?'Connect and sync food log':'Sync now')+'</button>')
   if(!pair){
     showConflicts()
     grants()
     $('#cloudRepair').onclick=()=>open(true)
     $('#cloudOff').onclick=async e=>{
       if(busy)return
       const b=e.currentTarget
       if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Tap again to disconnect';return}
       busy=true
       try{
         try{await call('POST',{action:'disconnect'})}catch(err){if(err.status!==401)throw err}
         localStorage.removeItem(storage);session=null;review=null;notify();D.close();render()
       }catch(err){notify(error(err))}
       finally{busy=false}
     }
   }
   $('#cloudAction').onclick=async()=>{
     if(busy||blocked)return notify(blocked?'Reload and check local storage before connecting.':problem)
     if(!pair)return sync()
     const code=V('cloudCode').toLowerCase()
     if(!/^[a-f0-9]{32}$/.test(code))return notify('Paste the full 32-character code.')
     busy=true;notify()
     try{
       const device=token()
       identify(S.log,true)
       if(!save())throw Error()
       await call('POST',{action:'pair',code,device},null)
       store({device,base:session?.base||[]})
       review=null;notify()
       if($('#cloudPanel'))open()
     }catch(err){notify(error(err));return}
     finally{busy=false}
     await sync()
   }
 }
 // MCP connectors (Claude custom connector) authorized with the owner key.
 async function grants(post){
   const box=$('#cloudGrants')
   if(!box||!session)return
   try{
     const headers={'Content-Type':'application/json',Authorization:'Bearer '+session.device}
     const res=await fetch('/api/oauth?op=grants',{method:post?'POST':'GET',headers,body:post&&JSON.stringify(post),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(16000)})
     if(!res.ok)throw Error()
     const {grants:list}=await res.json()
     if(!box.isConnected)return
     box.innerHTML=list.length?list.map(g=>'<p>'+esc(g.name)+' · connected '+esc(new Date(g.created).toLocaleDateString())+(g.lastUsed?' · used '+esc(new Date(g.lastUsed).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})):'')+
       '<br><button class="wide" data-revoke="'+esc(g.client_id)+'">Revoke '+esc(g.name)+'</button></p>').join('')+(list.length>1?'<button class="wide" id="revokeAll">Revoke all</button>':''):
       '<p>None. Add https://ratioapp-lemon.vercel.app/api/mcp as a custom connector in Claude, then sign in with your owner key.</p>'
     for(const b of box.querySelectorAll('[data-revoke]'))b.onclick=()=>grants({client_id:b.dataset.revoke})
     if($('#revokeAll'))$('#revokeAll').onclick=()=>grants({all:true})
   }catch{if(box.isConnected)box.innerHTML='<p>Could not load connected apps.</p>'}
 }
 function start(){
   const badge=document.createElement('button')
   badge.id='cloudIssue';badge.hidden=true;badge.onclick=()=>open()
   document.body.append(badge)
   if(location.hash==='#connect'){history.replaceState(null,'',location.pathname);open()}
   if(session&&!blocked){
     identify(S.log,true)
     queue(0)
   }
   window.addEventListener('online',()=>queue(0))
   window.addEventListener('focus',()=>queue(0))
   document.addEventListener('visibilitychange',()=>{if(!document.hidden)queue(0)})
   D.addEventListener('close',()=>queue(100))
   setInterval(()=>{if(!document.hidden&&!D.open)queue(0)},90000)
 }
 return {start,settings,open,sync,queue,reconcile,row,identify:()=>{if(session)identify(S.log)},connected:()=>!!session}
})()

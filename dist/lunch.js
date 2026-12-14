const lunchAlerts=(()=>{
 const offsets=[0,40,65,85,100]
 const labels=['Log lunch','Still need to log lunch?','Add lunch now','Two reminders left · Log lunch','Final reminder · Log lunch']
 const key='ratio.lunch.device'
 const clock=t=>{const [h,m]=t.split(':');return Number(h)*60+Number(m)}
 const human=min=>((Math.floor(min/60)%12)||12)+':'+String(min%60).padStart(2,'0')+(min<720?' AM':' PM')
 const stop=m=>list(date()).some(x=>{
   if(x.planned)return false
   const t=new Date(x.t)
   const minute=x.t?(t.toDateString()===new Date().toDateString()?t.getHours()*60+t.getMinutes():-1):x.loggedMinute
   return x.m==='Lunch'||(!S.alerts?.strict&&minute>=m)
 })
 const completed=()=>{
   const kinds=meals.slice(0,4).map((m,i)=>i===1?stop(start()):list(date()).some(x=>!x.planned&&x.m===m)).map((b,i)=>b?i:'').join('')
   return kinds?date()+':'+kinds:''
 }
 const cadence=a=>!a.follow?[0]:a.pace==='short'?[0,30,60]:a.pace==='spread'?[0,60,105,140,165]:a.pace==='fast'?[0,20,35,45,55]:offsets
 function schedule(a){
   const events=[]
   a.times.forEach((t,kind)=>{
     if(!t)return
     const slots=kind===1?cadence(a):[0]
     slots.forEach((n,stage)=>events.push({at:clock(t)+n,kind,stage,last:stage===slots.length-1}))
   })
   return events.sort((a,b)=>a.at-b.at)
 }
 const start=()=>clock(S.alerts?.times[1]||'12:00')
 let sending=Promise.resolve()
 function device(){try{return JSON.parse(localStorage.getItem(key)||'null')}catch{return null}}
 function enabled(){return !!device()?.active}
 function slot(delta){
   if(!S.alerts?.follow)return delta>=0&&delta<30?0:-1
   const offsets=cadence(S.alerts);let index=-1;offsets.forEach((n,i)=>{if(delta>=n)index=i})
   return index>=0&&delta<offsets[index]+30?index:-1
 }
 function settings(){
   const a=S.alerts||{}
   const select=(id,label,options,value)=>'<label>'+label+'<select id="'+id+'">'+Object.entries(options).map(([k,v])=>'<option value="'+k+'" '+(value===k?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'

   return '<button type="button" id="followLunch" role="switch" aria-checked="'+!!S.alerts?.follow+'" class="switch">Lunch follow-ups<i></i></button>'+
   select('pace','Lunch schedule',{rising:'5 alerts · 1 h 40 min',short:'3 alerts · 1 hour',fast:'5 alerts · 55 min',spread:'5 alerts · 2 h 45 min'},a.pace)+
   '<p id="lunchTimes" aria-live="polite"></p>'+
   select('stopMode','Stop lunch reminders after',{any:'Lunch or any log after start',strict:'Only a Lunch entry'},a.strict?'strict':'any')+
   select('tone','Lock screen text',{rising:'Increasing urgency at lunch',gentle:'Gentle reminders',private:'Private · hide details'},a.tone)+
   '<button type="button" class="switch" role="switch" id="pauseDay" aria-checked="'+(a.pause===date())+'">Pause all today<i></i></button>'+
   '<h3>Background delivery</h3><p>Applies to every enabled row above. If none are on, enabling push starts five lunch reminders at the selected lunch time. Schedule follows '+esc(Intl.DateTimeFormat().resolvedOptions().timeZone||'device time')+'.</p>'+
   '<button type="button" class="wide" id="testPush" '+(enabled()?'':'hidden')+'>Send a test alert</button>'+
   '<button type="button" class="wide" id="pushLunch">'+(enabled()?'Turn off push':'Enable push')+'</button>'+
   '<p id="pushStatus" role="status">On iPhone, add this page to your Home Screen from Safari, then open it there to enable push. Requires iOS 16.4 or newer. Use that same app to log meals.</p>'+
   '<small>Push saves a device subscription, time zone, schedule and daily completion flags on Vercel. No food or macro values are sent.</small>'
 }
 function status(t){const node=$('#pushStatus');if(node)node.textContent=t}
 function setup(){
   const button=$('#followLunch')
   if(!button)return
   const row=document.querySelectorAll('.notifyRow')[1],input=row.querySelector('input')
   const display=()=>{
     const m=clock(input.value||'12:00')
     const slots=cadence({follow:button.getAttribute('aria-checked')==='true',pace:$('#pace').value})
     $('#lunchTimes').textContent=row.querySelector('button').getAttribute('aria-checked')!=='true'?'Lunch is off':m+slots.at(-1)>1439?'Choose an earlier start.':slots.map(n=>human(m+n)).join(' · ')
     $('#pace').disabled=slots.length===1

   }
   input.oninput=display;display()
   row.querySelector('button').addEventListener('click',display)
   $('#pace').onchange=display
   $('#pauseDay').onclick=function(){this.setAttribute('aria-checked',this.getAttribute('aria-checked')!=='true')}
   $('#testPush').onclick=async()=>{
     try{await post({action:'test',token:device().token});status('Test sent. Check your notifications.')}
     catch{status('Could not send test. Try turning push off and on again.')}
   }
  if(!enabled())fetchAvailability()
  async function fetchAvailability(){
    if(typeof fetch==='undefined')return
    try{
      const r=await fetch('/api/lunch')
      if(!r.ok||!(await r.json()).key)throw Error()
    }catch{
      if(!button.isConnected)return
      $('#pushLunch').disabled=true
      status('Background delivery unavailable. Save Lunch follow-ups for in-app alerts while Ratio is open.')
    }
  }
   button.onclick=()=>{
     const on=button.getAttribute('aria-checked')!=='true'
     button.setAttribute('aria-checked',on)
     if(on)row.querySelector('button').setAttribute('aria-checked','true')
     display()
   }
   $('#pushLunch').onclick=async e=>{
     const btn=e.currentTarget
     btn.disabled=true
     try{
       if(enabled()){
         await disable()
         btn.textContent='Enable push';status('Push off. Your open-app reminders are unchanged.');return
       }
       if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window)){
         status('Push unavailable here. On iPhone, open Ratio from the Home Screen.');return
       }
       const permission=await Notification.requestPermission()
       if(permission!=='granted'){status('Notification permission is off. Check your device settings.');return}
       if(!$('.notifyRow button[aria-checked=true]')){
         row.querySelector('button').setAttribute('aria-checked','true')
         button.setAttribute('aria-checked','true');display()
       }
       if(!saveReminders())return
       $('#pushLunch').disabled=true
       status('Connecting push…')
       const registration=await navigator.serviceWorker.register('/sw.js')
       await navigator.serviceWorker.ready
       const res=await fetch('/api/lunch')
       if(!res.ok)throw Error()
       const {key:publicKey}=await res.json()
       const sub=await registration.pushManager.getSubscription()||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:publicKey})
       const token=device()?.token||Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('')
       localStorage.setItem(key,JSON.stringify({token}))
       await connect(sub,token)
       btn.textContent='Turn off push'
     }catch{status('Could not change push. Check your connection and Home Screen permissions. In-app reminders work independently.')}
     finally{btn.disabled=false;if($('#pushLunch'))$('#pushLunch').disabled=false}
   }
 }
 function config(){
   const zone=Intl.DateTimeFormat().resolvedOptions().timeZone
   return {days:S.alerts.days.map(d=>weekdays.indexOf(d)),start:start(),zone,events:schedule(S.alerts),tone:S.alerts.tone||"rising",pause:S.alerts.pause||""}
 }
 async function post(data){
   const r=await fetch('/api/lunch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),keepalive:true})
   if(!r.ok)throw Error()
 }
 async function connect(sub,token){
   if(!sub)throw Error()
   const c=config(),done=completed()
   await post({action:'on',update:enabled(),sub,token,...c,done})
   localStorage.setItem(key,JSON.stringify({active:true,token,done,signature:JSON.stringify(c)}))
   if($('#testPush'))$('#testPush').hidden=false
   if($('#pushLunch'))$('#pushLunch').textContent='Turn off push'
   status('Push enabled. Schedule synced.')
   sync()
 }
 async function disable(){
   const {token}=device()
   await post({action:'off',token})
   localStorage.removeItem(key)
   const btn=$('#pushLunch');if(btn)btn.textContent='Enable push'
   if($('#testPush'))$('#testPush').hidden=true
   status('Push off.')
   const reg=await navigator.serviceWorker.getRegistration()
   const sub=await reg?.pushManager.getSubscription()
   await sub?.unsubscribe()
 }
 function sync(){
   if(!enabled())return
   sending=sending.then(async()=>{
     const d=device()
     if(!d?.active)return
     if(!S.alerts?.times.some(Boolean))return disable()
     const c=config()
     if(JSON.stringify(c)!==d.signature){
       const reg=await navigator.serviceWorker.getRegistration()
       return connect(await reg?.pushManager.getSubscription(),d.token)
     }
     const done=completed()
     if(d.done===done)return
     await post({action:'sync',token:d.token,done})
     if(device()?.token===d.token)localStorage.setItem(key,JSON.stringify({...d,done}))
   }).catch(()=>status('Push update pending. Reopen Ratio when online.'))
 }
 window.addEventListener('online',sync)
 window.addEventListener('focus',sync)
 setInterval(sync,60000)
 return {schedule,slot,labels,stop,start,settings,setup,sync,enabled,clock}
})()

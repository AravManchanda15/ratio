const lunchAlerts=(()=>{
 const offsets=[0,40,65,85,100]
 const labels=['Log lunch','Still need to log lunch?','Add lunch now','Two reminders left · Log lunch','Final reminder · Log lunch']
 const key='ratio.lunch.device'
 const clock=t=>{const [h,m]=t.split(':');return Number(h)*60+Number(m)}
 const human=min=>((Math.floor(min/60)%12)||12)+':'+String(min%60).padStart(2,'0')+(min<720?' AM':' PM')
 const stop=(m)=>list(date()).some(x=>x.m==='Lunch'||x.loggedMinute>=m)
 const start=()=>clock(S.alerts?.times[1]||'12:00')
 let sending=Promise.resolve()
 function device(){try{return JSON.parse(localStorage.getItem(key)||'null')}catch{return null}}
 function enabled(){return !!device()?.active}
 function slot(delta){
   if(!S.alerts?.follow)return delta>=0&&delta<30?0:-1
   let index=-1;offsets.forEach((n,i)=>{if(delta>=n)index=i})
   return index>=0&&delta<offsets[index]+30?index:-1
 }
 function settings(){
   return '<button type="button" id="followLunch" role="switch" aria-checked="'+!!S.alerts?.follow+'" class="switch">Lunch follow-ups<i></i></button>'+
   '<p id="lunchTimes"></p><p>Stops for the day when you log Lunch or add food after the start time on this device. Maximum five alerts.</p>'+
   '<button type="button" class="wide" id="pushLunch">'+(enabled()?'Turn off lunch push':'Enable lunch push')+'</button>'+
   '<p id="pushStatus" role="status">On iPhone, add this page to your Home Screen from Safari, then open it there to enable push. Requires iOS 16.4 or newer. Use that same app to log meals.</p>'+
   '<small>Push saves a device subscription, time zone, schedule and completion date on Vercel. No food or macro values are sent.</small>'
 }
 function status(t){const node=$('#pushStatus');if(node)node.textContent=t}
 function setup(){
   const button=$('#followLunch')
   if(!button)return
   const row=document.querySelectorAll('.notifyRow')[1],input=row.querySelector('input')
   const display=()=>{
     const m=clock(input.value||'12:00')
     $('#lunchTimes').textContent=m>1339?'Choose a start before 10:20 PM for follow-ups.':offsets.map(n=>human(m+n)).join(' · ')
   }
   input.oninput=display;display()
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
   }
   $('#pushLunch').onclick=async e=>{
     const btn=e.currentTarget
     btn.disabled=true
     try{
       if(enabled()){
         await disable()
         btn.textContent='Enable lunch push';status('Push off. Your open-app reminders are unchanged.');return
       }
       if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window)){
         status('Push unavailable here. On iPhone, open Ratio from the Home Screen.');return
       }
       const permission=await Notification.requestPermission()
       if(permission!=='granted'){status('Notification permission is off. Check your device settings.');return}
       row.querySelector('button').setAttribute('aria-checked','true')
       button.setAttribute('aria-checked','true')
       if(!saveReminders())return
       status('Connecting lunch push…')
       const registration=await navigator.serviceWorker.register('/sw.js')
       await navigator.serviceWorker.ready
       const res=await fetch('/api/lunch')
       if(!res.ok)throw Error()
       const {key:publicKey}=await res.json()
       const sub=await registration.pushManager.getSubscription()||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:publicKey})
       const token=device()?.token||Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('')
       localStorage.setItem(key,JSON.stringify({token}))
       await connect(sub,token)
       btn.textContent='Turn off lunch push'
     }catch{status('Could not change push. Check your connection and Home Screen permissions. In-app reminders work independently.')}
     finally{btn.disabled=false}
   }
 }
 function config(){
   const zone=Intl.DateTimeFormat().resolvedOptions().timeZone
   return {days:S.alerts.days.map(d=>weekdays.indexOf(d)),start:start(),zone}
 }
 async function post(data){
   const r=await fetch('/api/lunch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),keepalive:true})
   if(!r.ok)throw Error()
 }
 async function connect(sub,token){
   if(!sub)throw Error()
   const c=config(),done=stop(c.start)?date():''
   await post({action:'on',sub,token,...c,done})
   localStorage.setItem(key,JSON.stringify({active:true,token,done,signature:JSON.stringify(c)}))
   status('Lunch push enabled. Check for a confirmation alert.')
   sync()
 }
 async function disable(){
   const {token}=device()
   await post({action:'off',token})
   localStorage.removeItem(key)
   const btn=$('#pushLunch');if(btn)btn.textContent='Enable lunch push'
   status('Lunch push off.')
   const reg=await navigator.serviceWorker.getRegistration()
   const sub=await reg?.pushManager.getSubscription()
   await sub?.unsubscribe()
 }
 function sync(){
   if(!enabled())return
   sending=sending.then(async()=>{
     const d=device()
     if(!d?.active)return
     if(!S.alerts?.times[1]||!S.alerts?.follow)return disable()
     const c=config()
     if(JSON.stringify(c)!==d.signature){
       const reg=await navigator.serviceWorker.getRegistration()
       return connect(await reg?.pushManager.getSubscription(),d.token)
     }
     const done=stop(c.start)?date():''
     if(d.done===done)return
     await post({action:'sync',token:d.token,done})
     if(device()?.token===d.token)localStorage.setItem(key,JSON.stringify({...d,done}))
   }).catch(()=>status('Push update pending. Reopen Ratio when online.'))
 }
 window.addEventListener('online',sync)
 window.addEventListener('focus',sync)
 setInterval(sync,60000)
 return {slot,labels,stop,start,settings,setup,sync,enabled,clock}
})()

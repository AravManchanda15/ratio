const reminders=['Breakfast','Lunch','Dinner','Snacks','Daily review','Franchise']
const alertDefaults=['08:00','12:00','19:00','16:00','21:00','20:00']
const weekdays=['SU','MO','TU','WE','TH','FR','SA']
const dismissed=new Set()
function reminderSettings(){
 const plan=S.alerts||{times:[],days:weekdays}
 return '<form id="reminderSettings" onsubmit="return false"><p>Pick your reminders. They appear in Ratio while open. Enable push below for lock screen alerts. Meal reminders skip meals you’ve already logged today.</p>'+
 reminders.map((label,i)=>'<div class="notifyRow"><button type="button" role="switch" aria-checked="'+!!plan.times[i]+'" class="switch" onclick="this.setAttribute(\'aria-checked\',this.getAttribute(\'aria-checked\')!==\'true\')">'+label+'<i></i></button><input type="time" required aria-label="'+label+' reminder time" value="'+esc(plan.times[i]||plan.custom?.[i]||alertDefaults[i])+'"></div>').join('')+
 lunchAlerts.settings()+
 '<p>Repeat on</p><div class="notifyDays">'+[1,2,3,4,5,6,0].map(i=>'<button type="button" data-day="'+weekdays[i]+'" aria-label="'+['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][i]+'" aria-pressed="'+plan.days.includes(weekdays[i])+'" onclick="this.setAttribute(\'aria-pressed\',this.getAttribute(\'aria-pressed\')!==\'true\')">'+weekdays[i][0]+'</button>').join('')+'</div>'+
 '<p id="notifyStatus" role="status"></p><button type="button" id="saveAlerts" onclick="ready(&quot;reminderSettings&quot;)&amp;&amp;saveReminders()" class="primary wide">Save reminders</button>'+
 '<h3>Calendar backup</h3><p>Import your schedule into Calendar and enable Calendar alerts. These repeat even after logging. Manage or delete imported events in Calendar before importing a new schedule.</p>'+
 B(icon('calendar',18)+'Export to Calendar','exportReminders()','wide')+'</form>'
}
function saveReminders(){
 const rows=[...document.querySelectorAll('.notifyRow')]
 const custom=rows.map(r=>r.querySelector('input').value)
 const times=rows.map((r,i)=>r.querySelector('button').getAttribute('aria-checked')==='true'?custom[i]:null)
 const days=[...document.querySelectorAll('.notifyDays [aria-pressed=true]')].map(b=>b.dataset.day)
 const output=$('#notifyStatus')
 if(times.some(Boolean)&&!days.length){output.textContent='Select at least one day.';return false}
 if(!ready("reminderSettings"))return false
 const follow=!!times[1]&&$('#followLunch').getAttribute('aria-checked')==='true'
 const plan={times,days,custom,follow,pace:V('pace'),tone:V('tone'),strict:V('stopMode')==='strict',pause:$('#pauseDay').getAttribute('aria-checked')==='true'?date():''}
 const events=lunchAlerts.schedule(plan)
 if(events.some(e=>e.at>=1440)){output.textContent='Start earlier so lunch reminders end before midnight.';return false}
 if(events.some((e,i)=>i&&e.at===events[i-1].at)){output.textContent='Two alerts overlap. Pick different times.';return false}
 if(!change(()=>S.alerts=plan,'Reminders saved'))return false
 const panel=$('#reminderSettings').closest('details')
 panel.open=true
 $('#notifyStatus').textContent=times.some(Boolean)?'Saved on this device.':'In-app reminders off.'
 remind()
 return true
}
function remind(now=new Date()){
 const box=$('#reminder'),a=S.alerts
 if(!box)return
 box.hidden=true
 if(a?.pause===date()||!a?.days.includes(weekdays[now.getDay()])||D.open||document.visibilityState==='hidden')return
 const today=date()
 for(const [i,t] of a.times.entries()){
   if(!t)continue
   const [hour,minute]=t.split(':').map(Number)
   const elapsed=60*(now.getHours()-hour)+now.getMinutes()-minute
   const slot=i===1?lunchAlerts.slot(elapsed):0
   if(i===1&&(slot<0||lunchAlerts.stop(hour*60+minute)))continue
   const id=[today,i,t,slot].join('-')
   if(elapsed<0||(i!==1&&elapsed>=30)||dismissed.has(id)||i<4&&list(today).some(x=>!x.planned&&x.m===meals[i]))continue
   box.hidden=false
   if(box.dataset.key===id)return
   box.dataset.key=id
   box.innerHTML='<button class="textButton">'+icon('clock',18)+(i===1?(a.tone==='gentle'?'Lunch check-in':lunchAlerts.labels[a.pace==='short'&&slot===2?4:slot]):i<4?'Log '+meals[i].toLowerCase():i===4?'Review today’s diary':'Play Franchise')+'</button><button class="tool" aria-label="Dismiss reminder">'+icon('close')+'</button>'
   box.lastElementChild.onclick=()=>{dismissed.add(id);remind()}
   box.firstElementChild.onclick=()=>{
     dismissed.add(id)
     day=today
     if(i===5){location.hash='franchise';go(4);if(typeof Franchise!=='undefined')Franchise.open()}
     else{go(0);if(i<4)add(i)}
   }
   return
 }
}
function calendarText(plan,now=new Date()){
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Ratio//Daily reminders//EN','CALSCALE:GREGORIAN']
 const stamp=now.toISOString().replace(/[-:]/g,'').split('.')[0]+'Z'
 plan.times.forEach((time,i)=>{
   if(!time||!plan.days.length)return
   const start=new Date(now)
   const [h,m]=time.split(':').map(Number)
   start.setHours(h,m,0,0)
   while(start<=now||!plan.days.includes(weekdays[start.getDay()]))start.setDate(start.getDate()+1)
   const dayStamp=[start.getFullYear(),String(start.getMonth()+1).padStart(2,'0'),String(start.getDate()).padStart(2,'0')].join('')
   const label='Ratio · '+reminders[i]
   lines.push('BEGIN:VEVENT','UID:ratio-'+i+'@'+location.hostname,'DTSTAMP:'+stamp,'DTSTART:'+dayStamp+'T'+time.replace(':','')+'00','DURATION:PT5M','RRULE:FREQ=WEEKLY;BYDAY='+plan.days.join(','),'SUMMARY:'+label,'TRANSP:TRANSPARENT','URL:'+new URL('./'+(i===5?'#franchise':''),location.href).href,'BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:PT0S','DESCRIPTION:'+label,'END:VALARM','END:VEVENT')
 })
 return [...lines,'END:VCALENDAR',''].join('\r\n')
}
function exportReminders(){
 if(!saveReminders())return
 if(!S.alerts.times.some(Boolean)){$('#notifyStatus').textContent='Turn on at least one reminder first.';return}
 const text=calendarText(S.alerts)
 download('Ratio-reminders.ics',text,'text/calendar;charset=utf-8')
 showText('Calendar reminders',text,'Ratio-reminders.ics','text/calendar;charset=utf-8')
}
setInterval(()=>remind(),20000)
document.addEventListener('visibilitychange',()=>remind())
D.addEventListener('close',()=>remind())

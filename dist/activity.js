function activityLine(row){
 const parts=[]
 if(row.steps!=null)parts.push(Math.round(row.steps).toLocaleString()+' steps')
 if(row.active_kcal!=null)parts.push(Math.round(row.active_kcal)+' active kcal')
 if(row.distance_m!=null)parts.push(exact(row.distance_m/1000)+' km')
 if(row.active_minutes!=null)parts.push(Math.round(row.active_minutes)+' min')
 return parts.join(' · ')
}
function watchSummary(){
 const row=S.activity?.[day]
 if(!row)return ''
 return '<details class="watchCard"><summary>'+icon('watch',18)+' '+esc(row.source)+' · '+(row.steps!=null?Math.round(row.steps).toLocaleString()+' steps':Math.round(row.active_kcal||0)+' active kcal')+'</summary><p>'+activityLine(row)+'</p><small>Imported activity. Daily burn and food goals are unchanged.</small></details>'
}
function watchSettings(){
 const count=Object.keys(S.activity||{}).length
 return '<p>Import Mi Fitness readings from Apple Health or a Mi Fitness MCP summary. Processing stays on this device. No automatic sync.</p>'+
   B(icon('watch')+'Import activity','watchImport()','wide')+
   (count?'<p>'+count+' days imported</p>'+B('Remove imported activity','removeActivity()','textButton'):'')
}
function removeActivity(){
 sheet('Remove activity?','<p>Removes imported watch summaries only. Your meals and goals will stay in place.</p>',B('Remove activity','clearActivity()','wide danger'))
}
function clearActivity(){change(()=>delete S.activity,'Activity removed')}
function watchImport(){
 sheet('Watch activity','<h2>Mi Fitness</h2><p>Allow Mi Fitness to write to Apple Health, then sync your watch. In Health, tap your profile → Export All Health Data. Save the ZIP in Files and choose it here.</p>'+
   '<p>You can also use export.xml or JSON from the unofficial Mi Fitness MCP get_daily_summary tool.</p>'+
   '<label>Choose an export<input id="watchFile" type="file" accept=".zip,.xml,.json"></label><p id="watchProgress" role="status"></p><div id="watchPreview"></div>',
   '<button disabled id="watchConfirm" class="wide primary">Review a file first</button>')
 const confirm=$('#watchConfirm'),out=$('#watchProgress'),preview=$('#watchPreview')
 let worker
 D.addEventListener('close',()=>worker?.terminate(),{once:true})
 $('#watchFile').onchange=e=>{
   const file=e.target.files[0]
   worker?.terminate();confirm.disabled=true;preview.textContent=''
   if(!file)return
   out.textContent='Reading on this device…'
   function failure(){out.textContent='No compatible records found. Check Mi Fitness sharing in Health or try a daily summary JSON.';worker?.terminate()}
   try{worker=new Worker('activity-worker.js')}catch{return failure()}
   worker.onerror=failure
   worker.onmessage=({data})=>{
     if(data.progress!=null){out.textContent='Reading on this device · '+data.progress+'%';return}
     if(!data.sources?.length)return failure()
     worker.terminate()
     out.textContent='Choose one source to avoid counting steps twice. Only daily activity totals are kept.'
     preview.innerHTML='<label>Source<select id="watchSource">'+data.sources.map((s,i)=>'<option value="'+i+'">'+esc(s.source)+'</option>').join('')+'</select></label><div id="watchDetails"></div>'
     const select=$('#watchSource')
     function review(){
       const {source,days}=data.sources[+select.value]
       const dates=Object.keys(days).sort()
       const overlap=dates.filter(d=>S.activity?.[d]).length
       $('#watchDetails').innerHTML='<h3>'+dates.length+' days · '+friendly(dates[0])+' – '+friendly(dates.at(-1))+'</h3>'+
         dates.slice(-3).reverse().map(d=>'<p>'+friendly(d)+' · '+activityLine(days[d])+'</p>').join('')+
         '<small>'+overlap+' previously imported days will be replaced. Active calories are separate from estimated daily burn.</small>'
       confirm.disabled=false;confirm.textContent='Import '+dates.length+' days'
       confirm.onclick=()=>{
         if(!change(()=>{
           S.activity??={}
           for(const d of dates)S.activity[d]={...days[d],source}
         },'Activity imported'))return
       }
     }
     select.onchange=review;review()
   }
   worker.postMessage(file)
 }
}

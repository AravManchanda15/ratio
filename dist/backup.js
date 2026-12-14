// Backup, restore and export. Every export opens a sheet with the text and a Copy
// button too, because downloads are blocked in sandboxed hosts (claude.ai artifacts).
const DRIVE_KEY='ratio.drive.v1'
const FRANCHISE='ratio.franchise.v1'
function stamp(){return date()}
function download(name,text,type){
  try{
    if(/^text\/csv/.test(type)&&text[0]!=='\uFEFF')text='\uFEFF'+text
    const a=document.createElement('a'),url=URL.createObjectURL(new Blob([text],{type}))
    a.href=url;a.download=name;a.rel='noopener';a.click()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
  }catch{}
}
function showText(title,text,name,type='application/json'){
  sheet(title,'<p>If the download didn’t start, copy the text below and keep it somewhere safe.</p>'+
    '<textarea id="exportText" readonly rows="9" aria-label="'+esc(title)+'" spellcheck="false"></textarea><p id="copyNote" aria-live="polite"></p>',
    B(icon('data')+'Download','download('+esc(JSON.stringify(name)).replaceAll("'","&#39;")+',$(&quot;#exportText&quot;).value,'+esc(JSON.stringify(type))+')','wide')+B('Copy','copyText()','wide primary'))
  $('#exportText').value=text
}
async function copyText(){
  const box=$('#exportText'),note=$('#copyNote')
  try{await navigator.clipboard.writeText(box.value);note.textContent='Copied';return}catch{}
  box.focus();box.select()
  let ok=false
  try{ok=document.execCommand('copy')}catch{}
  note.textContent=ok?'Copied':'Text selected. Use your device’s Copy.'
}
function backupText(){
  prepare()
  let franchise=null,drive=null
  try{drive=JSON.parse(localStorage.getItem(DRIVE_KEY))}catch{}
  try{const raw=localStorage.getItem(FRANCHISE);franchise=raw?JSON.parse(raw):null}catch{}
  return JSON.stringify({app:'ratio',v:VERSION,exported:new Date().toISOString(),data:S,drive,franchise})
}
function backup(){
  const text=backupText(),name='ratio-backup-'+stamp()+'.json'
  download(name,text,'application/json')
  showText('Back up your diary',text,name)
  $('.sheetBody p').textContent='Your full diary, saved foods, goals and season. If the download didn’t start, copy the text and keep it somewhere safe.'
  S.backedUp=date();save()
}
// Accepts a Ratio backup ({app:'ratio',data}) or a raw stored diary ({log,saved}).
function readBackup(text){
  let parsed
  try{parsed=JSON.parse(String(text).replace(/^﻿/,'').trim())}catch{throw Error('This isn’t valid backup text.')}
  const raw=parsed?.app==='ratio'?parsed.data:parsed
  let data
  try{data=migrate(raw)}catch{throw Error('This doesn’t look like a Ratio backup.')}
  if(!Array.isArray(raw?.log))throw Error('This backup has no diary entries list.')
  return {data,drive:parsed?.app==='ratio'&&typeof parsed.drive==='object'?parsed.drive:null,franchise:parsed?.app==='ratio'&&parsed.franchise&&typeof parsed.franchise==='object'?parsed.franchise:null}
}
const sameFood=(a,b)=>a.d===b.d&&a.m===b.m&&a.n===b.n&&a.s===b.s&&keys.every(k=>a[k]===b[k])
function mergeBackup(into,from){
  const ids=new Set(into.log.map(x=>x.id)),savedIds=new Set(into.saved.map(x=>x.id))
  const log=from.log.filter(x=>!ids.has(x.id)&&!into.log.some(y=>sameFood(x,y)))
  const saved=from.saved.filter(x=>!savedIds.has(x.id)&&!into.saved.some(y=>y.n===x.n&&y.s===x.s&&keys.every(k=>x[k]===y[k])))
  into.log.push(...log);into.saved.push(...saved)
  into.dayMarks={...from.dayMarks,...into.dayMarks}
  into.activity={...from.activity,...into.activity}
  into.plans={...(from.plans||{}),...(into.plans||{})}
  const before=Object.keys(into.weights||{}).length
  into.weights={...from.weights,...into.weights}
  return log.length+saved.length+Object.keys(into.weights).length-before
}
function restore(){
  sheet('Restore a backup','<p>Choose a backup file or paste its text. Nothing changes until you confirm.</p>'+
    '<label class="fileButton">Choose file<input type="file" id="restoreFile" accept=".json,application/json,text/plain"></label>'+
    '<textarea id="restoreText" rows="6" aria-label="Backup text" placeholder="Paste backup text" spellcheck="false"></textarea>'+
    '<p id="restoreInfo" aria-live="polite"></p>',
    '<div class="submitRow">'+B('Merge','applyRestore(false,this)','wide primary" disabled id="restoreMerge')+B('Replace all','applyRestore(true,this)','wide danger" disabled id="restoreReplace')+'</div>')
  const box=$('#restoreText')
  box.oninput=checkRestore
  $('#restoreFile').onchange=async e=>{
    const file=e.target.files?.[0]
    if(!file)return
    try{box.value=await file.text()}catch{$('#restoreInfo').textContent='Couldn’t read that file. Paste its text instead.';return}
    checkRestore()
  }
}
let pending=null
function checkRestore(){
  const info=$('#restoreInfo'),text=V('restoreText')
  pending=null
  $('#restoreMerge').disabled=$('#restoreReplace').disabled=true
  $('#restoreReplace').textContent='Replace all';delete $('#restoreReplace').dataset.sure
  if(!text){info.textContent='';return}
  try{pending=readBackup(text)}catch(e){info.textContent=e.message;return}
  const days=pending.data.log.map(x=>x.d).sort()
  info.textContent=pending.data.log.length+' entries'+(days.length?' · '+days[0]+' → '+days.at(-1):'')+' · '+pending.data.saved.length+' saved foods · '+Object.keys(pending.data.weights).length+' weights'+(pending.franchise?' · Drive season':'')+'. Merge adds what’s missing. Replace swaps everything on this device.'
  $('#restoreMerge').disabled=$('#restoreReplace').disabled=false
}
function applyRestore(replace,btn){
  if(!pending)return
  if(replace&&!btn.dataset.sure){btn.dataset.sure=1;btn.textContent='Tap again to replace everything';return}
  const {data,franchise,drive}=pending
  let added=0
  const ok=change(()=>{
    if(replace)S=Object.assign(defaults(),data)
    else added=mergeBackup(S,data)
  },replace?'Backup restored':'Merged · '+added+' new')
  if(!ok)return
  try{if(franchise&&(replace||localStorage.getItem(FRANCHISE)===null))localStorage.setItem(FRANCHISE,JSON.stringify(franchise))}catch{}
  try{if(drive&&(replace||localStorage.getItem(DRIVE_KEY)===null))localStorage.setItem(DRIVE_KEY,JSON.stringify(drive))}catch{toast('Diary restored. Drive progress could not be saved.')}
  pending=null
}
// Excel opens a CSV as UTF-8 only with a byte-order mark. Cells that start like a
// formula are prefixed with ' (OWASP CSV injection list, including tab and CR).
const csvCell=v=>'"'+String(v??'').replace(/^(?=[=+\-@\t\r])|^(?=\s+[=+\-@])/,"'").replaceAll('"','""')+'"'
function csvText(){
  const order=x=>meals.indexOf(x.m)
  const seen=new Set(S.log.map(x=>x.d))
  const extra=Object.keys(S.weights||{}).filter(d=>!seen.has(d)).map(d=>({d}))
  const rows=S.log.concat(extra).sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:order(a)-order(b)||(a.t||0)-(b.t||0))
  return ['Date,Meal,Name,Servings,Unit,Calories,Protein,Carbs,Fat,CTP,Source,Weight (lb)',...rows.map((x,i)=>{
    const values=x.m?[x.d,x.m,x.n,x.s,x.u,...total([x]).map(exact),x.p?exact(x.c/x.p):'no protein',hydrate(x).src]:[x.d,...Array(10).fill('')]
    values.push(rows[i-1]?.d===x.d?'':exact(S.weights?.[x.d]))
    return values.map(csvCell).join(',')
  })].join('\n')
}
function csv(){
  const text=csvText()
  download('ratio.csv','﻿'+text,'text/csv;charset=utf-8')
  showText('Export CSV',text,'ratio.csv','text/csv;charset=utf-8')
}

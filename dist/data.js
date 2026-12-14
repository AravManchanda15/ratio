const $=s=>document.querySelector(s),D=$('dialog'),V=k=>$('#'+k).value.trim(),esc=t=>String(t??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),B=(t,f,c='')=>'<button type=button class="'+c+'" onclick="'+f+'">'+t+'</button>',F=(k,l,v='',t='number',a='')=>'<label>'+l+'<input id="'+k+'" type="'+t+'" value="'+esc(v)+'" '+(t==='number'?'step=any min=0 inputmode=decimal ':'')+a+'></label>',date=(i=0)=>{let d=new Date;d.setDate(d.getDate()+i);return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)},fmt=n=>n==null?'':String(+n.toFixed(2)),meals=['Breakfast','Lunch','Dinner','Snacks'],meal=()=>meals[[11,15,21,24].findIndex(h=>new Date().getHours()<h)],keys=['c','p','h','f'],labels=['Calories','Protein','Carbs','Fat'],total=a=>keys.map(k=>a.some(x=>x[k]==null)?null:a.reduce((n,x)=>n+x[k]*x.s,0)),list=d=>S.log.filter(x=>x.d===d),ctp=(c,p)=>!p?'no protein':'<span style="color:'+(c/p<=S.low?'#92efb9':c/p<=S.high?'#ffd275':'#ff8888')+'">'+ctpText(c/p)+'</span>',pick=(k,a,v,f='')=>'<select id='+k+' onchange="'+f+'">'+a.map(t=>'<option '+(t===v?'selected':'')+'>'+t+'</option>').join('')+'</select>'
let targetMeal=null
let S={log:[],saved:[],goal:130,cal:null,low:10,high:15,groups:true,bars:true,motion:true,extra:false,review:false,accent:'#95f5ca'},day=date(),page=0,pool=[],prev,timer,span=7,metric=1
let lastRead=null, blocked=false, lastDay=date()
function dateCheck(){
  const today=date()
  if(today!==lastDay && !D.open){
    if(day===lastDay)day=today
    targetMeal=null
    lastDay=today
    render()
  }
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)dateCheck()})
window.addEventListener('focus',dateCheck)
D.addEventListener('close',dateCheck)
setInterval(dateCheck,30000)
function targetDate(){
  return day===date()?'':'<div class="row"><small>Logging to '+day+'</small>'+B('Use today','day=date();D.close();render()')+'</div>'
}
function ctpText(value){
  const label=fmt(value)
  for(const cutoff of [S.low,S.high]){
    if(value>cutoff && +label<=cutoff)return '&gt;'+cutoff
    if(value<=cutoff && +label>cutoff)return '≤'+cutoff
  }
  return label
}
function storageWarning(t){
  $('#statusMsg').innerHTML='<p>'+t+'</p>'
}
try{
  lastRead=localStorage.getItem('ratio')
  if(lastRead!==null){
    const stored=JSON.parse(lastRead)
    if(!Array.isArray(stored?.saved)||!Array.isArray(stored?.log))throw Error()
    Object.assign(S,stored)
  }
}catch{
  blocked=true
  storageWarning('Could not read your diary. Existing storage is untouched. New entries are session only.')
}
function changedElsewhere(){
  blocked=true
  $('aside').innerHTML=''
  storageWarning('Diary changed in another tab. Reload before editing. Changes in this tab are unsaved.')
}
window.addEventListener('storage',e=>{
  if((e.key==='ratio'||e.key===null)&&e.newValue!==lastRead)changedElsewhere()
})
function save(){
  if(blocked)return false
  try{
    if(localStorage.getItem('ratio')!==lastRead){changedElsewhere();return false}
    if(typeof diaryCloud!=='undefined')diaryCloud.identify()
    const next=JSON.stringify(S)
    localStorage.setItem('ratio',next)
    lastRead=next
    lunchAlerts.sync()
    if(typeof diaryCloud!=='undefined')diaryCloud.queue()
    return true
  }catch{
    storageWarning('Storage unavailable. Export before leaving.')
    return false
  }
}
function change(fn,message='Updated'){
  const hit=goalMet()
  prev=JSON.stringify(S)
  fn()
  const ok=save()
  if(D.open)D.close()
  render()
  clearTimeout(timer)
  $('aside').innerHTML=(ok?esc(message):'Unsaved')+' '+B('Undo','undo()')
  timer=setTimeout(()=>$('aside').innerHTML='',4200)
  glide($('aside'),{opacity:[.4,1],transform:['translate(-50%,14px)','translate(-50%,0)']})
  if(ok&&!hit&&day===date()&&goalMet()&&/^(Added|Entry updated)/.test(message))celebrate()
}
function undo(){S=JSON.parse(prev);save();render();$('aside').innerHTML=''}
const foods=['Chicken breast cooked|165|31|0|3.6','Greek yogurt nonfat|59|10|3.6|0.4','Egg boiled|155|13|1.1|11','Salmon cooked|206|22|0|12','Rice cooked|130|2.7|28|0.3','Avocado|160|2|8.5|15','Banana|89|1.1|23|0.3','Tofu firm|144|17|3|9','Oats dry|389|17|66|7','Lentils cooked|116|9|20|0.4','Peanut butter|588|25|20|50','Broccoli|34|2.8|7|0.4'].map(t=>{let [n,c,p,h,f]=t.split('|');return {n,c:+c,p:+p,h:+h,f:+f,s:1,u:'100 g · Estimate',src:'Estimate'}});
async function online(){let q=V('query'),r=$('#packaged');if(!q)return;r.textContent='Searching…';try{let data=await(await fetch('https://world.openfoodfacts.org/cgi/search.pl?search_simple=1&action=process&json=1&page_size=16&search_terms='+encodeURIComponent(q))).json();if(!r.isConnected||V('query')!==q)return;r.innerHTML=data.products.map(y=>{let z=y.nutriments,c=z?.['energy-kcal_100g'],p=z?.proteins_100g;if(!y.product_name||!Number.isFinite(c)||!Number.isFinite(p))return '';let src='https://world.openfoodfacts.org/product/'+encodeURIComponent(y.code);return row({n:String(y.product_name),c,p,h:Number.isFinite(z.carbohydrates_100g)?z.carbohydrates_100g:null,f:Number.isFinite(z.fat_100g)?z.fat_100g:null,s:1,u:'100 g/ml',src})+'<a target=_blank rel=noopener href="'+src+'">Open Food Facts ↗</a>'}).join('')||'No matching label.'}catch{r.textContent='Search unavailable. Try manual entry.'}}
function goals(){if(+V('goal')<=0||!V('low')||+V('high')<=+V('low'))return $('#warning').textContent='Set positive protein and increasing cutoffs';change(()=>Object.assign(S,{goal:+V('goal'),cal:+V('cal')||null,low:+V('low'),high:+V('high')}))}
function csv(){let t=['Date,Meal,Name,Servings,Unit,Calories,Protein,Carbs,Fat,CTP,Source',...S.log.map(x=>[x.d,x.m,x.n,x.s,x.u,...total([x]).map(fmt),x.p?fmt(x.c/x.p):'no protein',x.src].map(v=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(','))].join('\n'),a=document.createElement('a');a.href=URL.createObjectURL(new Blob([t],{type:'text/csv'}));a.download='ratio.csv';a.click()}

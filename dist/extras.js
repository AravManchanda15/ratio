// Main-menu recipes determine the default add-on. Portion nutrition is secondary data.
const primaryProteins={
  chicken:['Harvest Bowl','Chicken Pesto Parm','Kale Caesar','Guacamole Greens','Chicken Sesame Crunch','Classic Chicken Caesar','Cali Chicken Club','Chicky Chicky Parm Parm',"JJ's Diner"],
  blackened:['Crispy Rice Bowl','Chicken Avocado Ranch','Chicken Jalapeño Ranch','Buffalo Chicken'],
  steak:['Steak Honey Crunch'],salmon:['Omega Glow'],tofu:['Shroomami','Literally The Best Ever']
}
function mainProtein(x){
  if(x.brand==='Sweetgreen')return Object.keys(primaryProteins).find(id=>primaryProteins[id].includes(x.title))
}
function canCustomize(x){
  return x.brand==='Sweetgreen'&&['Salads','Bowls','Warm Plates','Wraps','Featured'].includes(x.category)&&!x.title.includes('Cookie')
}
function extraRequest(q){
  let request=''
  const base=q.replace(/[-–—]+/g,' ').replace(/\b(?:double|extra|2\s*x|add)\s+(roasted chicken|blackened chicken|chicken|protein|salmon|steak|tofu|egg)\b/i,(_,type)=>{
    request=type.toLowerCase()
    return ''
  }).trim()
  return {request,base}
}
function requestedProtein(x,request){
  if(!canCustomize(x)||!request)return ''
  const main=mainProtein(x)
  if(request==='protein')return main||''
  if(request==='chicken')return ['chicken','blackened'].includes(main)?main:''
  return proteinPortions.find(a=>a.name.toLowerCase().includes(request))?.id||''
}
function extraControls(x,id){
  const main=mainProtein(x),p=proteinPortions.find(z=>z.id===main)
  const label=p?'Double '+(p.name.includes('chicken')?'chicken':main):'Extra protein'
  return '<div class="extras">'+(main?B(icon('add',17)+label,'toggleDouble()','double'):'')+
    '<select id="extra" aria-label="Extra protein">'+
    '<option value="">'+(id?'No extra':main?'Other protein':'Add protein')+'</option>'+
    proteinPortions.map(o=>'<option value="'+o.id+'" '+(id===o.id?'selected':'')+'>'+o.name+'</option>').join('')+
    '</select></div><div id="extraInfo" aria-live="polite"></div>'
}
function toggleDouble(){
  const select=$('#extra')
  select.value=select.value===select.dataset.main?'':select.dataset.main
  select.dispatchEvent(new Event('input',{bubbles:true}))
}
function extraInfo(x,y){
  const p=y.extra,button=$('.double')
  if(button){
    const on=p?.id===mainProtein(x)
    button.setAttribute('aria-pressed',String(on))
    button.querySelector('svg').outerHTML=icon(on?'ok':'add',17)
  }
  $('#extra option').textContent=p?'No extra':button?'Other protein':'Add protein'
  $('#extraInfo').innerHTML=p?'<div class="extraBreakdown"><strong>+ '+esc(p.name)+' · '+esc(p.unit)+'</strong>'+
    '<span>+'+p.c+' kcal · +'+p.p+'g protein per order</span><a href="'+esc(p.source)+'" target="_blank" rel="noopener noreferrer">Estimate · FatSecret</a>'+
    tool('close','Remove protein','clearExtra()')+'</div>':(x.request&&!requestedProtein(x,x.request)?'<small>Choose which protein to add above.</small>':'')
}
function clearExtra(){
  $('#extra').value=''
  $('#extra').dispatchEvent(new Event('input',{bubbles:true}))
}
function withExtra(y,x){
  const id=V('extra')
  const p=id&&id===x.extra?.id?x.extra:proteinPortions.find(o=>o.id===id)
  delete y.request
  delete y.extra
  delete y.base
  if(!p)return y
  const base={n:y.n}
  for(const k of keys){
    base[k]=y[k]
    if(y[k]!=null)y[k]+=p[k]
  }
  y.base=base
  y.extra={...p}
  y.n+=' + '+p.name
  return y
}

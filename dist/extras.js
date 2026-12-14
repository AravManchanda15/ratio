// Main-menu recipes determine the default add-on. Portion nutrition is secondary data.
const primaryProteins={
  chicken:['RANCHY CHICKEN + RICE','LITTLE HARVEST','Mini Mezze','Harvest Bowl','Chicken Pesto Parm','Kale Caesar','Guacamole Greens','Chicken Sesame Crunch','Classic Chicken Caesar','Cali Chicken Club','Chicky Chicky Parm Parm',"JJ's Diner"],
  blackened:['Hot Honey Chicken','Crispy Rice Bowl','Chicken Avocado Ranch','Chicken Jalapeño Ranch','Buffalo Chicken'],
  steak:['Steak Honey Crunch','Caramelized Garlic Steak'],salmon:['Omega Glow','Miso Glazed Salmon'],tofu:['Shroomami','Literally The Best Ever']
}
const types={poultry:'chicken',blackened:'chicken',seasoned:'beef',sirloin:'steak',pulled:'pork',fish:'salmon',firm:'tofu',boiled:'egg'}
function mainProtein(x){
  const known=x.brand==='Sweetgreen'&&Object.keys(primaryProteins).find(id=>primaryProteins[id].includes(x.title))
  if(known)return known
  const name=normalize(x.protein_source||x.title||x.base?.n||x.n||'')
  if(/\b(vegan|meatless|vegetarian|plant based|no meat|without meat)\b/.test(name))return ''
  const options=[
    ['poultry',/\b(chicken|nuggets?)\b/],['sirloin',/\bsteak\b/],
    ['pulled',/\b(pork|carnitas)\b/],['shrimp',/\b(shrimp|prawn)\b/],
    ['fish',/\bsalmon\b/],['turkey',/\bturkey\b/],['firm',/\btofu\b/],
    [x.brand==='Taco Bell'?'seasoned':'beef',/\b(beef|burgers?|hamburgers?|cheeseburgers?|big mac)\b/],
    ['sausage',/\bsausage\b/],['bacon',/\bbacon\b/],['boiled',/\beggs?\b/],['beans',/\bblack beans?\b/]]
  return options.find(([,pattern])=>pattern.test(name))?.[0]||''
}
function available(x){
  return x.brand==='Sweetgreen'?[...proteinPortions,...generalPortions.filter(p=>p.id===mainProtein(x)||!['poultry','fish','firm','sirloin','boiled'].includes(p.id))]:generalPortions
}
function portion(id){return [...generalPortions,...proteinPortions].find(o=>o.id===id)}
function extraRequest(q){
  let request=''
  const base=q.replace(/[-–—]+/g,' ').replace(/\b(?:double|extra|2\s*x|add)\s+(roasted chicken|blackened chicken|chicken|protein|meat|beef|pork|turkey|shrimp|bacon|sausage|beans|salmon|steak|tofu|egg)\b/i,(_,type)=>{
    request=type.toLowerCase()
    return ''
  }).trim()
  return {request,base}
}
function requestedProtein(x,request){
  if(!request)return ''
  const main=mainProtein(x)
  if(request==='protein'||request==='meat'||request===(types[main]||main))return main
  if(x.brand==='Sweetgreen'&&request.includes('chicken')&&request!=='chicken')return proteinPortions.find(o=>o.name.toLowerCase()===request)?.id||''
  return ''
}
function extraControls(x,id){
  const main=mainProtein(x)
  const label=main?'Double '+(types[main]||main):'Double protein'
  const options=available(x)
  if(id&&!options.some(o=>o.id===id)&&portion(id))options.unshift(portion(id))
  return '<div class="extras">'+(main?B(icon('add',17)+label,'toggleDouble()','double'):'')+
    '<select id="extra" aria-label="Double protein">'+
    '<option value="">'+(id?'No extra':main?'Other protein':'Double protein · Choose ingredient')+'</option>'+
    options.map(o=>'<option value="'+o.id+'" '+(id===o.id?'selected':'')+'>'+o.name+'</option>').join('')+
    '</select></div><div id="extraInfo" aria-live="polite"></div><label id="weightBox" hidden>Extra grams<input type="text" data-num autocomplete="off" inputmode="decimal" id="extraGrams" min="1" max="2000"></label>'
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
  $('#extra option').textContent=p?'No extra':button?'Other protein':'Double protein · Choose ingredient'
  $('#extraInfo').innerHTML=p?'<div class="extraBreakdown"><strong>+ '+esc(p.name)+' · '+esc(p.unit)+'</strong>'+
    '<span>+'+p.c+' kcal · +'+p.p+'g protein '+(byWeight(y)?'total':'per serving')+'</span><a href="'+esc(p.source)+'" target="_blank" rel="noopener noreferrer">Estimate · '+(p.source.includes('usda.gov')?'USDA':'FatSecret')+'</a>'+
    tool('close','Remove protein','clearExtra()')+'</div>':''
}
function clearExtra(){
  $('#extra').value=''
  $('#extra').dispatchEvent(new Event('input',{bubbles:true}))
}
// An add-on is one portion for the whole entry, except discrete restaurant items
// (2 bowls with double chicken = 2 portions). USDA foods and any weight unit count it once.
function byWeight(y){return !!y.fdc||/^(Grams|Ounces|100 g\b)|^\d+(\.\d+)? ?(g|oz)\b/.test(y.u||'')}
function withExtra(y,x){
  const id=V('extra'),input=$('#extraGrams')
  const ref=id&&id===x.extra?.id?x.extra:portion(id)
  if(input.dataset.id!==id){
    input.dataset.id=id
    input.value=ref?parseFloat(ref.unit):''
  }
  input.disabled=!ref
  input.required=!!ref
  $('#weightBox').hidden=!ref
  delete y.request
  delete y.extra
  delete y.base
  if(!ref)return y
  const grams=+decimal(input.value)||parseFloat(ref.unit)
  const p={...ref,grams,unit:grams+' g'}
  const base={n:y.n}
  for(const k of keys){
    base[k]=y[k]
    p[k]=+(ref.per100?ref.per100[k]*grams/100:ref[k]*grams/parseFloat(ref.unit)).toFixed(2)
    if(y[k]!=null)y[k]+=p[k]/(byWeight(y)&&y.s?y.s:1)
  }
  y.base=base
  y.extra=p
  y.n+=' + '+p.name
  return y
}

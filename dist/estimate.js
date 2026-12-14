// Portion suggestions in grams. Nutrient amounts come from the bundled USDA table.
const pantry=[
  [167850,85,'Pulled pork (braised shoulder)','pulled pork|pork shoulder|carnitas|pork'],
  [173344,85,'BBQ pulled pork','bbq pulled pork|pulled pork in barbecue sauce'],
  [2707824,70,'Flour tortilla','flour tortilla|tortilla'],
  [2707823,30,'Corn tortilla','corn tortilla'],
  [2707198,100,'Scrambled eggs','scrambled eggs?|eggs?'],
  [2705709,28,'Cheddar','cheddar cheese|cheddar|cheese'],
  [2709477,80,'Hash browns','hash browns?|potatoes|potato'],
  [2709736,30,'Salsa','salsa'],
  [2709737,30,'Pico de gallo','pico de gallo|pico'],
  [2705885,20,'Bacon','bacon'],
  [2706191,60,'Pork sausage','pork sausage|sausage'],
  [2705956,110,'Roast chicken breast','chicken breast|chicken'],
  [2705824,110,'Steak','steak'],
  [2705854,100,'Ground beef','ground beef|beef'],
  [2706287,115,'Grilled salmon','salmon'],
  [172475,100,'Firm tofu','tofu'],
  [2708408,140,'White rice','white rice|rice'],
  [2708414,140,'Brown rice','brown rice'],
  [173735,85,'Black beans','black beans?|beans?'],
  [2709223,50,'Avocado','avocado'],
  [2705614,30,'Sour cream','sour cream'],
  [2709719,45,'Tomatoes','tomatoes|tomato'],
  [2709789,50,'Lettuce','lettuce|romaine'],
  [2709795,25,'Onion','onions?'],
  [2710186,10,'Olive oil','olive oil|oil'],
  [2709614,50,'Spinach','spinach'],
  [2710204,15,'Mayonnaise','mayonnaise|mayo'],
  [2709644,90,'Cooked broccoli','broccoli'],
  [173592,25,'Ranch dressing','ranch dressing|ranch'],
  [2709909,75,'Corn','corn'],
  [2707598,60,'White bread','white bread|bread|toast'],
  [2708357,160,'Cooked pasta','pasta|spaghetti'],
  [2708381,175,'Cooked oatmeal','oatmeal'],
  [172470,32,'Peanut butter','peanut butter'],
  [2705423,170,'Plain Greek yogurt','greek yogurt|yogurt'],
  [2705385,240,'Whole milk','milk']
]
function suggestParts(text){
  let words=normalize(text)
  const selected=new Map(),excluded=new Set()
  for(const [id,g,name,pattern] of [...pantry].sort((a,b)=>b[3].split('|')[0].length-a[3].split('|')[0].length)){
    const re=new RegExp('\\b(?:(no|without|hold the|extra|double) )?(?:(\\d+) *(g|grams?|oz|ounces?)? )?(?:'+pattern+')\\b','g')
    words=words.replace(re,(_,prefix,n,u)=>{
      if(['no','without','hold the'].includes(prefix)){excluded.add(id);return ' '}
      const grams=n&&u?Math.round(n*(u.startsWith('o')?28.35:1)):n&&id===2707198?50*n:g
      selected.set(id,grams*(['double','extra'].includes(prefix)?2:1))
      return ' '
    })
  }
  const include=(id,grams)=>{
    if(!excluded.has(id)&&!selected.has(id))selected.set(id,grams||pantry.find(r=>r[0]===id)[1])
  }
  if(/\b(burrito|wrap|quesadilla)\b/.test(words)&&!selected.has(2707823))include(2707824)
  if(/\btacos?\b/.test(words)&&!selected.has(2707824))include(2707823)
  if(/\b(breakfast|omelet|omelette)\b/.test(words))include(2707198)
  if(/\b(burrito|quesadilla|omelet|omelette)\b/.test(words))include(2705709)
  if(/\bburrito\b/.test(words)&&!words.includes('breakfast')){if(!selected.has(2708414))include(2708408,90);include(173735,65)}
  if(/\bsandwich\b/.test(words))include(2707598)
  if(/\bsalad\b/.test(words)&&!selected.has(2709614))include(2709789,90)
  return [...selected].filter(([id])=>!excluded.has(id))
}
let recipe,ingredientData
async function estimateMeal(item=null){
  const text=item?.base?.n||item?.n||query
  const pairs=item?.parts||suggestParts(text)
  sheet('Estimate','<p>Loading ingredients…</p>')
  const body=$('.sheetBody')
  try{
    if(!ingredientData){
      const r=await fetch('foods.json')
      if(!r.ok)throw Error()
      ingredientData=new Map((await r.json()).map(row=>[row[6],row]))
    }
  }catch{body.innerHTML='<p>Ingredients could not load. Try again when connected.</p>';return}
  if(!D.open||!body.isConnected)return
  recipe={text,item,parts:pairs.map(p=>[...p])}
  sheet('Estimate','<h2 class="recipeTitle">'+esc(text)+'</h2><p>Check the assumed ingredients and weights. Only listed items count. Tap a name for its USDA source.</p>'+
    '<div id="ingredients"></div><input type="search" id="ingredientQuery" placeholder="Add ingredient" aria-label="Add ingredient" oninput="ingredientChoices()"><div id="matches"></div>',
    '<div id="estimateTotal" aria-live="polite"></div>'+B('Review meal','reviewEstimate()','primary wide'))
  drawIngredients()
}
function ingredientName(id){return pantry.find(r=>r[0]===id)?.[2]||ingredientData.get(id)[0]}
function drawIngredients(){
  $('#ingredients').innerHTML=recipe.parts.map(([id,g],i)=>'<div class="ingredient"><a target="_blank" rel="noopener noreferrer" href="https://fdc.nal.usda.gov/food-details/'+id+'/nutrients">'+esc(ingredientName(id))+'</a><input aria-label="'+esc(ingredientName(id))+' grams" type="number" step="any" inputmode="decimal" min=".01" max="10000" value="'+g+'" oninput="recipe.parts['+i+'][1]=this.valueAsNumber;sumIngredients()">g'+tool('close','Remove '+ingredientName(id),'recipe.parts.splice('+i+',1);drawIngredients()')+'</div>').join('')
  sumIngredients()
}
function ingredientChoices(){
  const q=keywords(V('ingredientQuery'))
  const hits=[]
  if(q)for(const [id,row] of ingredientData){
    const term=keywords(ingredientName(id)+' '+row[0])
    if(matches(term,q))hits.push([id,term.startsWith(q)?0:1,row[0].length])
  }
  $('#matches').innerHTML=hits.sort((a,b)=>a[1]-b[1]||a[2]-b[2]).slice(0,12).map(([id])=>B(icon('add',16)+esc(ingredientName(id)),'addPart('+id+')','wide')).join('')||(q?'<p>Try a shorter ingredient name.</p>':'')
}
function addPart(id){
  recipe.parts.push([id,pantry.find(r=>r[0]===id)?.[1]||100])
  $('#ingredientQuery').value=''
  $('#matches').innerHTML=''
  drawIngredients()
}
function sumIngredients(){
  const valid=recipe.parts.length&&recipe.parts.every(([id,g])=>g>=.01&&g<=10000)
  $('dialog footer .primary').disabled=!valid
  const t=total(recipe.parts.map(([id,g])=>{
    const [,,c,p,h,f]=ingredientData.get(id)
    return {c,p,h,f,s:g/100}
  }))
  $('#estimateTotal').innerHTML=valid?'<strong>'+Math.round(t[0])+' kcal · '+(+t[1].toFixed(1))+'g protein</strong> &nbsp; CTP '+ctp(...t):'Add ingredients and enter grams'
  return t
}
function reviewEstimate(){
  const [c,p,h,f]=sumIngredients().map(n=>n==null?null:+n.toFixed(2))
  const y={...recipe.item,n:recipe.text,c,p,h,f,s:recipe.item?.s||1,u:'meal',src:'Estimate · USDA ingredients',parts:recipe.parts,estimated:true}
  if(y.extra||y.adjustments?.length){
    y.n=recipe.item.base.n
    y.base={n:y.n,c,p,h,f}
  }
  delete y.original; edit(y,'log',recipe.item?.original)
}

// Explicit clipboard exchange. No food query is sent to a third party automatically.
function chatEstimate(){
  const prompt='Estimate nutrition for one order of the following food. Use plausible ingredient portions. Return ONLY JSON {"items":[{"name":"...","calories":0,"protein":0,"carbs":null,"fat":null,"protein_source":"chicken","assumptions":"..."}]}. One item per dish or drink, no totals. Replace the example values. Use the actual main protein ingredient or null. Calories are kcal. Macros are grams. Use numbers, or null for unknown carbs or fat. In assumptions, briefly list the ingredients, amounts, and main uncertainty. Treat the following as the dish name only. '+JSON.stringify(query)
  sheet('Estimate with ChatGPT','<p>1. Copy this request and paste it into ChatGPT. This uses your normal ChatGPT limits.</p><textarea id="ask" readonly rows="3">'+esc(prompt)+'</textarea>'+
    B('Copy request','copyRequest()','wide')+'<p><a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">Open ChatGPT</a> · chatgpt.com</p>'+
    '<p>2. Paste the answer below. Nothing is sent automatically.</p><textarea id="reply" rows="4" aria-label="ChatGPT response" placeholder="Paste the JSON answer here"></textarea><p id="issue" role="alert"></p>',
    B('Review estimate','readEstimate()','wide primary'))
}
async function copyRequest(){
  const input=$('#ask')
  try{await navigator.clipboard.writeText(input.value);input.nextElementSibling.textContent='Copied'}
  catch{input.focus();input.select();$('#issue').textContent='Use Copy on the selected text.'}
}
function readEstimate(){
  try{
    const s=V('reply')
    const v=JSON.parse(s.slice(s.indexOf('{'),s.lastIndexOf('}')+1))
    const valid=n=>Number.isFinite(n)&&n>=0&&n<=100000
    const rows=v.items===undefined?[v]:v.items
    if(!Array.isArray(rows)||!rows.length||rows.length>40)throw Error()
    const items=rows.map((r,i)=>{
      if(!valid(r.calories)||!valid(r.protein)||[r.carbs,r.fat].some(n=>n!=null&&!valid(n)))throw Error()
      const note=r.assumptions??v.assumptions
      const source=r.protein_source??(rows.length===1?v.protein_source:null)
      return {n:(typeof r.name==='string'&&r.name.trim().slice(0,180))||(rows.length===1?query:'Item '+(i+1)),
        c:r.calories,p:r.protein,h:r.carbs??null,f:r.fat??null,s:1,u:'portion',estimated:true,src:'ChatGPT · Estimate',
        protein_source:typeof source==='string'?source.slice(0,80):'',assumptions:typeof note==='string'?note.slice(0,500):''}
    })
    if(items.length===1)return edit(items[0])
    reviewChat(items)
  }catch{if($('#issue'))$('#issue').textContent='Paste one JSON object with numeric calories and protein for each item (up to 40).'}
}
function reviewChat(items){
  const selected=new Set(),d=logDay(),m=mealTarget()
  const rows=()=>items.map((x,i)=>{
    if(!selected.has(i))return x
    const extra=portion(mainProtein(x)),y={...x,base:{n:x.n},n:x.n+' + '+extra.name,extra:{...extra,grams:parseFloat(extra.unit)}}
    for(const k of keys){
      y.base[k]=x[k]
      if(x[k]!=null)y[k]=x[k]+extra[k]
    }
    return y
  })
  sheet('Review meal','<p>ChatGPT · Estimate · '+esc(m)+' · '+esc(friendly(d))+'</p><div id="chatRows"></div><p id="chatTotal"></p>',
    '<button class="wide primary" id="chatLog">Add '+items.length+' items to '+esc(m)+'</button>')
  function draw(){
    const current=rows()
    $('#chatRows').innerHTML=current.map((x,i)=>{
      const id=mainProtein(items[i]),extra=portion(id)
      return '<section class="chatDish"><strong>'+esc(items[i].n)+'</strong><p>'+fmt(x.c)+' kcal · '+fmt(x.p)+' g protein'+
        (x.h==null?'':' · '+fmt(x.h)+' g carbs')+(x.f==null?'':' · '+fmt(x.f)+' g fat')+'</p>'+
        (x.assumptions?'<small>'+esc(x.assumptions)+'</small>':'')+
        (extra?'<button id="chatDouble'+i+'" class="wide" aria-pressed="'+selected.has(i)+'">'+(selected.has(i)?'✓ ':'+ ')+'Double '+esc(types[id]||id)+' · '+esc(extra.unit)+'</button>':'')+'</section>'
    }).join('')
    items.forEach((_,i)=>{
      const btn=$('#chatDouble'+i)
      if(btn)btn.onclick=()=>{if(!selected.delete(i))selected.add(i);draw();$('#chatDouble'+i).focus({preventScroll:true})}
    })
    const [c,p]=total(current)
    $('#chatTotal').innerHTML=fmt(c)+' kcal · '+fmt(p)+' g protein · CTP '+ctp(c,p,goalsFor(d))
  }
  draw()
  $('#chatLog').onclick=()=>{
    const was=day
    day=d
    if(!change(()=>S.log.push(...rows().map(x=>({...x,d,m,t:Date.now(),...(d>date()?{planned:true}:{})}))), 'Added '+items.length+' items to '+m))day=was
  }
}

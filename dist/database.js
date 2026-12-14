let foodWorker=null,foodQuery,foodSeq=0,foodDelay,foodFilter='',foodLimit=10,dbResults=[]
const AMOUNT_UNITS='g|grams?|kg|oz|ounces?|lbs?|pounds?|cups?|tbsps?|tablespoons?|tsps?|teaspoons?|slices?|scoops?|pieces?|large|medium|small'
const WORD_NUMBERS={half:.5,'a half':.5,quarter:.25,a:1,an:1,one:1,two:2,three:3,four:4,five:5,six:6}
function amountNumber(t){
  t=t.trim().replace('½','1/2').replace('¼','1/4').replace('¾','3/4')
  if(t in WORD_NUMBERS)return WORD_NUMBERS[t]
  const f=t.match(/^(\d+)\s+(\d+)\/(\d+)$/)||t.match(/^()(\d+)\/(\d+)$/)
  return f?(+f[1]||0)+f[2]/f[3]:+t
}
function foodAmount(queryText=query){
  const n='(\\d+(?:\\.\\d+)?(?:\\s+\\d+\\/\\d+)?|\\d+\\/\\d+|[½¼¾]|half|a half|quarter|an?|one|two|three|four|five|six)'
  const lead=queryText.match(new RegExp('^'+n+'\\s*('+AMOUNT_UNITS+')?\\.?\\s+(?:of\\s+)?(.+)$','i'))
  const trail=!lead&&queryText.match(new RegExp('^(.+?)\\s+'+n+'\\s*('+AMOUNT_UNITS+')?\\.?$','i'))
  const m=lead?[lead[1],lead[2],lead[3]]:trail?[trail[2],trail[3],trail[1]]:null
  if(!m)return {text:queryText}
  const qty=amountNumber(m[0].toLowerCase())
  if(!(qty>0)||qty>10000||(!m[1]&&/^(an?|one)$/i.test(m[0])&&!lead))return {text:queryText}
  if(/^(an?)$/i.test(m[0])&&!m[1])return {text:queryText}
  // Numbers that are part of a name: Five Guys, 7 layer burrito, 12 grain bread, 3 bean salad.
  if(!m[1]&&/^(guys|layers?|grains?|beans?|spices?|cheeses?|alarm|stars?|cheese\b.*\bpizza)\b/i.test(m[2]))return {text:queryText}
  // "premier protein 30g" names the protein content, not the amount eaten.
  if(!lead&&/^g/i.test(m[1]||'')&&/protein/i.test(m[2]))return {text:queryText}
  return {text:m[2],n:qty,unit:m[1]?.toLowerCase()}
}
// Generic rows list their default portion first (tools/foods_postprocess.py picks it).
function usdaFood(r,amount=foodAmount()){
  const [name,brand,c,p,h,f,id,size]=r
  const options=brand?(size?[[size>=5&&r[8]==='ml'?'Label serving ('+fmt(size)+' mL)':'Label serving',size]]:[]):size
  const measures=[...options.filter(([name,g])=>g!==100),['100 g',100],['Grams',1],['Ounces',28.3495]]
  let measure=id===2709458?measures.length-3:0,qty=amount.n||1
  if(amount.unit){
    const u=amount.unit,find=re=>measures.findIndex(([l])=>re.test(l))
    if(/^(lb|pound|kg)/.test(u)){measure=find(/^Grams$/);qty=amount.n*(u==='kg'?1000:453.592)}
    else if(/^g/.test(u))measure=find(/^Grams$/)
    else if(/^o/.test(u))measure=find(/^Ounces$/)
    else{
      const spoon=/^(tbsp|tablespoon)/.test(u)?16:/^(tsp|teaspoon)/.test(u)?48:0
      const unitRe=/^cup/.test(u)?/^1 cup/i:spoon===16?/^1 (tbsp|tablespoon)/i:spoon?/^1 (tsp|teaspoon)/i:
        /^slice/.test(u)?/slice/i:/^scoop/.test(u)?/scoop/i:/^piece/.test(u)?/piece/i:new RegExp('\\b'+u+'\\b','i')
      measure=find(unitRe)
      // Spoons are fractions of a cup when the record lists only cups.
      const cup=spoon&&measure<0?measures.find(([l])=>/^1 cup\b/i.test(l)):null
      if(cup){measures.splice(measures.length-3,0,['1 '+(spoon===16?'tbsp':'tsp'),+(cup[1]/spoon).toFixed(2)]);measure=measures.length-4}
      // A unit the record lacks: keep the count for countable units, else use the default portion once.
      else if(measure<0){measure=0;qty=(brand&&/^scoop/.test(u))||/^(large|medium|small|piece|slice)/.test(u)?amount.n:1}
    }
  }
  const grams=measures[measure][1]
  const n=brand?brand+' · '+name:name
  const x={n,s:qty,fdc:id,maker:brand,measures,measure,u:measureText(measures[measure]),src:'https://fdc.nal.usda.gov/food-details/'+id+'/nutrients'}
  keys.forEach((key,j)=>x[key]=scaleValue([c,p,h,f][j],grams/100))
  return x
}
function measureText([label,grams]){
  return ['Grams','Ounces','100 g'].includes(label)?label:label+' ('+exact(grams)+' g)'
}
function scaleValue(v,k){return v==null?null:+(v*k).toFixed(5)}
function chooseDatabase(i){edit(dbResults[i])}
function databaseHTML(){
  return '<div id="database"><div class="dbHead"><h3>Food database</h3><small id="foodCount"></small></div>'+
    '<div class="filters dbFilters">'+['All','Everyday','Branded'].map((t,i)=>B(t,'chooseFilter('+i+')',['','generic','brand'][i]===foodFilter?'primary':'')).join('')+
    '</div><div id="foodsFound"><p class="sr">Searching USDA foods…</p>'+skeleton(4)+'</div></div>'
}
function chooseFilter(i){
  foodFilter=['','generic','brand'][i]; foodLimit=10
  document.querySelectorAll('.dbFilters button').forEach((el,j)=>{el.classList.toggle('primary',i===j);el.setAttribute('aria-pressed',String(i===j))})
  lookupFoods()
}
function startFoods(){
  try{
    foodWorker?.terminate()
    const worker=foodWorker=new Worker('foodindex.js')
    worker.onmessage=e=>showFoods(e.data)
    worker.onerror=()=>{worker.terminate();foodWorker=null;foodQuery=foodIndex(showFoods);lookupFoods()}
    foodQuery=m=>worker.postMessage(m)
  }catch{foodQuery=foodIndex(showFoods)}
}
// Start loading the food files when the Log sheet opens, so results are warm by the
// time the first word is typed.
function warmFoods(){if(!foodQuery&&typeof fetch==='function')startFoods()}
const skeleton=n=>'<div class="skeletons" aria-hidden="true">'+'<i></i>'.repeat(n)+'</div>'
function lookupFoods(relatedLimit=10){
  const seq=++foodSeq
  clearTimeout(foodDelay)
  if(!$('#database')||typeof fetch==='undefined')return
  const q=foodAmount().text
  const job={seq,q,relatedLimit,relatedQuery:S.directOnly?'':menuSearch(q).relatedQuery,filter:foodFilter,limit:foodLimit}
  foodDelay=setTimeout(()=>{
    if(!foodQuery)startFoods()
    foodQuery(job)
  },100)
}
function showFoods({seq,total,rows,related=[],relatedTotal=0,ready,unavailable}){
  if(seq!==foodSeq)return
  if($('#partResults'))return $('#partResults').receive?.({seq,total,rows,ready,unavailable})
  if(!$('#database'))return
  const combined=rows.concat(related)
  dbResults=combined.map(r=>usdaFood(r))
  if(total&&ready===2&&!$('#estimateOption'))$('#database').insertAdjacentHTML('beforeend','<div id="estimateOption"><small>Not quite it?</small>'+B(icon('meal')+'Estimate from ingredients','estimateMeal()','textButton')+B('Use ChatGPT','chatEstimate()','textButton')+'</div>')
  if(!total)$('#estimateOption')?.remove()
  $('#foodCount').textContent=total?total.toLocaleString()+' results':''
  $('#loadbar')?.classList.toggle('on',ready<2)
  const status=ready<2?'<p class="loadingNote">Loading more foods…</p>'+(total?'':skeleton(3)):unavailable.length?'<p>Some foods could not load.</p>'+B('Retry','foodQuery=null;lookupFoods()'):''
  const list=(from,to)=>'<div class="menuList">'+dbResults.slice(from,to).map((x,j)=>{
    const i=from+j
    return B('<span><strong>'+esc(combined[i][0])+'</strong><small>'+esc(x.maker||'USDA')+' · '+(x.s===1?'':x.s+' × ')+esc(x.u)+'</small>'+
    '<span class="macros">'+fmt(x.c*x.s)+' kcal · '+fmt(x.p*x.s)+'g protein</span></span><span class="score">'+ctp(x.c,x.p)+(x.p?'<small>CTP</small>':'')+'</span>',
    'chooseDatabase('+i+')','menuRow')
  }).join('')+'</div>'
  const neighbors=related.length&&!S.directOnly?'<div class="similarFoods"><h3>Similar USDA foods · '+relatedTotal.toLocaleString()+'</h3><small>Other recipes and brands. Check the item and portion before logging.</small>'+
    list(rows.length,combined.length)+(relatedTotal>related.length?B('More similar foods','lookupFoods('+(related.length+20)+')','wide'):'')+'</div>':''
  // Keep estimate controls first for unrecognized multi-ingredient recipes.
  const early=neighbors&&menuSearch(foodAmount().text).requestedBrand
  $('#foodsFound').innerHTML=(total?list(0,rows.length)+
    (total>foodLimit?B('Show more foods','foodLimit+=20;lookupFoods('+Math.max(related.length,10)+')','wide'):''):ready===2?'<div class="noMatch"><strong>Nothing for “'+esc(foodAmount().text)+'” in USDA foods</strong><p>Enter the numbers from a label or menu, or build it from ingredients.</p>'+
    B(icon('manual',18)+'Enter nutrition','edit({n:query})','wide primary')+'<div class="links">'+B(icon('meal',16)+'Estimate from ingredients','estimateMeal()','textButton')+B('Ask ChatGPT','chatEstimate()','textButton')+'</div></div>'+neighbors:'')+(!total&&ready===2?'':neighbors)+status
}

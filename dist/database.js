let foodQuery,foodSeq=0,foodDelay,foodFilter='',foodLimit=10,dbResults=[]
function foodAmount(){
  const m=query.match(/^(\d+(?:\.\d+)?)\s*(g|grams?|oz|ounces?|cups?)?\s+(.+)$/i)
  if(!m||+m[1]<=0||+m[1]>10000)return {text:query}
  return {text:m[3],n:+m[1],unit:m[2]?.toLowerCase()}
}
function usdaFood(r){
  const [name,brand,c,p,h,f,id,size]=r
  const options=brand?(size?[['Label serving',size]]:[]):size
  const measures=[...options.filter(([name,g])=>g!==100),['100 g',100],['Grams',1],['Ounces',28.3495]]
  const amount=foodAmount()
  const defaultSize={2707486:4,2709422:1,2708299:3,2709458:measures.length-3,2705956:2}
  let measure=defaultSize[id]||0,qty=amount.n||1
  if(amount.unit){
    measure=measures.findIndex(([l])=>amount.unit.startsWith('g')?l==='Grams':amount.unit.startsWith('o')?l==='Ounces':/^1 cup/.test(l))
    if(measure<0){measure=0;qty=1}
  }
  const grams=measures[measure][1]
  const n=brand?brand+' · '+name:name
  const x={n,s:qty,fdc:id,maker:brand,measures,measure,u:measureText(measures[measure]),src:'https://fdc.nal.usda.gov/food-details/'+id+'/nutrients'}
  keys.forEach((key,j)=>x[key]=scaleValue([c,p,h,f][j],grams/100))
  return x
}
function measureText([label,grams]){
  return ['Grams','Ounces','100 g'].includes(label)?label:label+' ('+fmt(grams)+' g)'
}
function scaleValue(v,k){return v==null?null:+(v*k).toFixed(5)}
function chooseDatabase(i){edit(dbResults[i])}
function databaseHTML(){
  return '<div id="database"><div class="dbHead"><h3>Food database</h3><small id="foodCount"></small></div>'+
    '<div class="filters dbFilters">'+['All','Everyday','Branded'].map((t,i)=>B(t,'chooseFilter('+i+')',['','generic','brand'][i]===foodFilter?'primary':'')).join('')+
    '</div><div id="foodsFound"><p>Searching USDA foods…</p></div></div>'
}
function chooseFilter(i){
  foodFilter=['','generic','brand'][i]; foodLimit=10
  document.querySelectorAll('.dbFilters button').forEach((el,j)=>{el.classList.toggle('primary',i===j);el.setAttribute('aria-pressed',String(i===j))})
  lookupFoods()
}
function lookupFoods(){
  const seq=++foodSeq
  clearTimeout(foodDelay)
  if(!$('#database')||typeof fetch==='undefined')return
  const job={seq,q:foodAmount().text,filter:foodFilter,limit:foodLimit}
  foodDelay=setTimeout(()=>{
    if(!foodQuery){
      try{
        const worker=new Worker('foodindex.js')
        worker.onmessage=e=>showFoods(e.data)
        worker.onerror=()=>{worker.terminate();foodQuery=foodIndex(showFoods);lookupFoods()}
        foodQuery=m=>worker.postMessage(m)
      }catch{foodQuery=foodIndex(showFoods)}
    }
    foodQuery(job)
  },100)
}
function showFoods({seq,total,rows,ready,unavailable}){
  if(seq!==foodSeq||!$('#database'))return
  dbResults=rows.map(usdaFood)
  if(total&&ready===2&&!$('#estimateOption'))$('#database').insertAdjacentHTML('afterbegin','<div id="estimateOption">'+B(icon('meal')+'Estimate from ingredients','estimateMeal()','textButton')+B('Use ChatGPT','chatEstimate()','textButton')+'</div>')
  if(!total)$('#estimateOption')?.remove()
  $('#foodCount').textContent=total?total.toLocaleString()+' results':''
  const status=ready<2?'<p>Loading more foods…</p>':unavailable.length?'<p>Some foods could not load.</p>'+B('Retry','foodQuery=null;lookupFoods()'):''
  $('#foodsFound').innerHTML=(total?'<div class="menuList">'+dbResults.map((x,i)=>
    B('<span><strong>'+esc(rows[i][0])+'</strong><small>'+esc(x.maker||'Estimate')+' · '+(x.s===1?'':x.s+' × ')+esc(x.u)+'</small>'+
    '<span class="macros">'+fmt(x.c*x.s)+' kcal · '+fmt(x.p*x.s)+'g protein</span></span><span class="score">'+ctp(x.c,x.p)+(x.p?'<small>CTP</small>':'')+'</span>',
    'chooseDatabase('+i+')','menuRow')).join('')+'</div>'+
    (total>foodLimit?B('Show more foods','foodLimit+=20;lookupFoods()','wide'):''):ready===2?'<p>No matching USDA foods.</p>'+B(icon('meal')+'Estimate from ingredients','estimateMeal()','wide primary')+B('Estimate with ChatGPT','chatEstimate()','wide')+B('Enter nutrition','edit({n:query})','wide'):'')+status
}

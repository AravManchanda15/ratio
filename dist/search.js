const brands = Object.keys(menus)
const normalize = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g,'')
  .replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const compact = s=>normalize(s).replaceAll(' ','')
function keywords(text){
  return normalize(text)
    .replace(/\bsweet\s*greens?\b/g,'sweetgreen')
    .replace(/\bchi[ck]+(?:en)?\s*f[iy]l[l]?\s*a\b/g,'chickfila')
    .replace(/\b(?:ceasar|cesar)\b/g,'caesar')
    .replace(/\b(\d+)\s*(pieces?|pcs?|count|ct)\b/g,'$1 ct')
    .replace(/\b(bowl|sandwich(?:e)?|wrap|salad|burrito|nugget|burger|taco|pita|egg|chip|wing)s\b/g,'$1')
    .replace(/sandwiche\b/g,'sandwich')
    .replace(/\b(and|with|the|at|from|menu|nutrition|calories)\b/g,' ')
    .replace(/\s+/g,' ').trim()
}
const aliases = {Sweetgreen:'sg', 'Chick-fil-A':'cfa chicfila chikfila', "McDonald's":'mcdonald mcd', 'Burger King':'bk', 'Dairy Queen':'dq'}
function matches(terms,q){
  if(!q)return false
  const joined=terms.replaceAll(' ','')
  return q.split(' ').every(w=>/^\d+$/.test(w)?terms.split(' ').includes(w):
    terms.includes(w)||(w.length>=3&&joined.includes(w)))
}
const catalog = brands.flatMap(brand=>{
  const {rows,source,archive}=menus[brand]
  return rows.map(([title,category,c,p,h,f,local,weight])=>({
    title,brand,category,archive,c,p,h,f,s:1,u:weight?weight+' serving':'serving',
    n:brand+' · '+title,src:local||source,
    terms:keywords([title,category,
      brand==='Chick-fil-A'&&/nugget/i.test(title)?'chicken':''].join(' '))
  }))
})
let query='',category='',sortBy=0,limit=30
const sorts=['Menu order','Lowest CTP','Most protein','Fewest kcal']
function matchMenu(q,cat,order){
  const literal=normalize(q)
  if(/double|extra/.test(literal)){
    const exact=catalog.filter(x=>(!cat||x.category===cat)&&[normalize(x.title),normalize(x.n)].includes(literal))
    if(exact.length)return exact
  }
  const {base,request}=extraRequest(q)
  const needle=keywords(base||q)
  if(!needle&&!request)return []
  let brand, dish=needle
  for(const b of brands){
    const options=[keywords(b),compact(b),...(aliases[b]||'').split(' ').filter(Boolean)]
    const key=options.find(k=>(' '+needle+' ').includes(' '+k+' '))
    if(key){
      brand=b
      dish=(' '+needle+' ').replace(' '+key+' ',' ').trim()
      break
    }
  }
  if(request&&!base)dish=''
  let found=catalog.filter(x=>(!cat||x.category===cat)&&((request&&!base)?true:brand?x.brand===brand&&(!dish||matches(x.terms,dish)):matches(normalize(x.brand)+' '+x.terms,needle)))
  if(request)found=found.filter(x=>requestedProtein(x,request)).map(x=>({...x,request}))
  if(order){
    const score=x=>{
      const y=menuValues(x)
      return order===1?(y.p?y.c/y.p:Infinity):order===2?(y.p==null?Infinity:-y.p):y.c
    }
    found.sort((a,b)=>score(a)-score(b))
  }
  return found
}
function menuValues(x){
  const p=portion(requestedProtein(x,x.request))
  return p?{...x,title:x.title+' + '+p.name,category:'Estimate',c:x.c+p.c,p:x.p+p.p}:x
}
function sourceLine(x){
  if(!x.src)return ''
  if(!/^https:\/\//.test(x.src))return '<p>'+esc(x.src)+'</p>'
  const name=x.fdc?(x.maker?'USDA · Product label':'Estimate · USDA'):x.archive?'Estimate · OpenIntro archive':x.src.includes('/bentonville/')?'Sweetgreen · Bentonville':x.brand?esc(x.brand)+' nutrition':'Open Food Facts'
  return '<p class="source"><a target="_blank" rel="noopener noreferrer" href="'+esc(x.src)+'">'+name+'</a>'+
    (x.category&&!x.archive?' · '+esc(x.category):'')+(x.p==null?' · Enter protein from the label.':'')+'</p>'
}
function search(){
  return targetDate()+'<h1>Find food</h1>'+(targetMeal?'<div class="destination">Adding to '+pick('via',meals,targetMeal,'targetMeal=this.value')+'</div>':'')+' <form class="lookup" onsubmit="event.preventDefault();$(\'#query\').blur()">'+
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="M15 15L21 21"/></svg>'+
    '<input type="search" enterkeyhint="search" placeholder="Food, restaurant or custom order" aria-label="Restaurant, dish or food" id="query" value="'+esc(query)+'" oninput="newQuery()" autocomplete="off"></form>'+
    '<div id="results"></div><div id="packaged"></div>'
}
function newQuery(){
  foodFilter='';foodLimit=10;query=V('query');category='';limit=30;sortBy=0
  find()
}
function brandSearch(i){
  $('#query').value=brands[i]||''
  newQuery()
  scrollTo(0,0)
}
function menuRow(x){
  const {terms,...food}=x
  const id=pool.push(food)-1
  x=menuValues(x)
  return B('<span><strong>'+esc(x.title)+'</strong><small>'+esc(x.brand)+' · '+(x.archive?'Estimate':esc(x.category))+(x.u==='serving'?'':' · '+esc(x.u))+'</small><span class="macros">'+x.c+' kcal &nbsp;·&nbsp; '+(x.p==null?'Protein unknown':x.p+'g protein')+'</span></span>'+
    '<span class="score">'+(x.p==null?'—':ctp(x.c,x.p))+(x.p?'<small>CTP</small>':'')+'</span>','choose('+id+')','menuRow')
}
function find(){
  if($('#via'))$('#via').setAttribute('aria-label','Meal')
  const out=$('#results'), needle=keywords(query)
  pool=[]
  $('#packaged').innerHTML=''
  const saved=S.saved.filter(x=>!query||matches(keywords(x.n),needle))
  const common=foods.filter(x=>!query||matches(keywords(x.n),needle))
  const savedHTML=saved.length?'<h3>Saved</h3>'+saved.map(x=>row({...x})).join(''):''
  const commonHTML=common.length?'<h3>Common foods</h3>'+common.map(x=>row({...x})).join(''):''
  if(!query){
    out.innerHTML='<div class="example">'+B(icon('bolt',15)+'Try “Crispy Rice Bowl double chicken”','tryExtra()','textButton')+'</div><h3>Restaurant menus</h3><small>3 official menus · 7 archives · 89,224 USDA foods</small><div class="rail">'+brands.map((b,i)=>B(esc(b)+'<small>'+ (menus[b].archive?'Estimate · Archive':menus[b].rows.length+' items · Official')+'</small>','brandSearch('+i+')','brand')).join('')+'</div>'+savedHTML+commonHTML
    return
  }
  const all=matchMenu(query,'',0), hits=matchMenu(query,category,sortBy)
  const cats=[...new Set(all.map(x=>x.category))]
  const brand=all[0]?.brand, single=brand&&all.every(x=>x.brand===brand)
  const meta=single?menus[brand]:null
  let html=''
  if(all.length){
    html='<div class="heading"><h3>'+esc(single?brand:'Restaurant results')+' <small aria-live="polite">'+hits.length+'</small></h3>'+
      pick('order',sorts,sorts[sortBy],'sortBy=this.selectedIndex;limit=30;find()')+'</div>'
    if(single){
      html+='<div class="note"><a href="'+esc(meta.source)+'" target="_blank" rel="noopener noreferrer">'+(meta.archive?'Estimate · OpenIntro archive':'Official menu')+'</a>'+
        (brand==='Sweetgreen'?' &nbsp;·&nbsp; <a target="_blank" rel="noopener noreferrer" href="https://www.sweetgreen.com/nutrition/">Check your location</a>':'')+
        '<br>'+(meta.archive?'Older data. Check portions and availability.':'Dec 2026 snapshot · Values may vary by location.')+'</div>'
    }
    if(single&&cats.length>1){
      html+='<div class="rail filters">'+['',...cats].map(cat=>B(esc(cat||'All'),'category=this.textContent===&quot;All&quot;?&quot;&quot;:this.textContent;limit=30;find()',cat===category?'primary':'')).join('')+'</div>'
    }
    html+='<div class="menuList">'+hits.slice(0,limit).map(menuRow).join('')+'</div>'
    if(hits.length>limit)html+=B('Show more · '+(hits.length-limit)+' remaining','limit+=30;find()','wide')
  }
  const chipotle=needle==='chipotle'?'<p>Chipotle’s menu isn’t indexed yet. These are dishes from other restaurants. <a href="https://www.chipotle.com/nutrition-calculator" target="_blank" rel="noopener noreferrer">Chipotle calculator</a></p>':''
  const useDB=needle.length>=2&&typeof fetch==='function'&&!extraRequest(query).request
  const db=useDB?databaseHTML():''
  const brandFirst=single&&keywords(query).includes(keywords(brand))
  out.innerHTML=savedHTML+commonHTML+chipotle+(brandFirst?html+db:db+html)+
    (!useDB&&!all.length&&!saved.length&&!common.length?'<section><strong>No local match</strong><p>Try a shorter name or enter the numbers from the restaurant’s guide.</p>'+B('Estimate from ingredients','estimateMeal()','wide primary')+B('Enter nutrition','edit({n:query})','wide')+'</section>':'')+
    '<div class="more">'+B('Search packaged foods','online()','wide')+'<small>Sends your search to Open Food Facts. Check the label before logging.</small></div>'
  lookupFoods()
  if($('#order'))$('#order').setAttribute('aria-label','Sort results')
  document.querySelectorAll('.filters button').forEach(b=>b.setAttribute('aria-pressed',String(b.classList.contains('primary'))))
  const active=$('.filters .primary')
  if(active)active.parentElement.scrollLeft=active.offsetLeft-15
}

function tryExtra(){
  $('#query').value='Crispy Rice Bowl double chicken'
  newQuery()
}

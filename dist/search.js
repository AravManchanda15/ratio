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
// Keep the original query for USDA and saved foods. Only offer a spelling
// suggestion when exactly one menu term is a single edit away.
const menuWords=new Set(catalog.flatMap(x=>x.terms.split(' ')))
const menuTitles=new Map(catalog.map(x=>[x,keywords(x.title)]))
const brandKeys=brands.map(b=>[b,compact(b)])
function oneEdit(a,b){
  if(Math.abs(a.length-b.length)>1)return false
  if(a.length>b.length)return oneEdit(b,a)
  let i=0
  while(i<a.length&&a[i]===b[i])i++
  if(a.length!==b.length)return a.slice(i)===b.slice(i+1)
  return a.slice(i+1)===b.slice(i+1)||
    (a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2))
}
function spelling(w){
  if(!/^[a-z]{5,24}$/.test(w)||menuWords.has(w)||foodWords.has(w)||foodWords.has(w.replace(/s$/,'')))return ''
  let suggestion=''
  for(const term of menuWords){
    if(term.length<5||!oneEdit(w,term))continue
    if(suggestion)return ''
    suggestion=term
  }
  return suggestion
}
function splitBrand(needle,corrections){
  const words=needle.split(' ')
  for(const [brand,key] of brandKeys){
    const alias=(aliases[brand]||'').split(' ').filter(Boolean)
    for(let i=0;i<words.length;i++){
      if(alias.includes(words[i])){
        words.splice(i,1)
        return {brand,dish:words.join(' ')}
      }
      let joined=''
      for(let j=i;j<words.length&&joined.length<key.length;j++){
        joined+=words[j]
        if(joined===key){
          words.splice(i,j-i+1)
          return {brand,dish:words.join(' ')}
        }
      }
    }
  }
  for(const [brand,key] of brandKeys){
    if(key.length<5)continue
    for(let i=0;i<words.length;i++){
      const w=words[i]
      if(w.startsWith(key)||w.endsWith(key)){
        words[i]=w.startsWith(key)?w.slice(key.length):w.slice(0,-key.length)
        return {brand,dish:words.join(' ').trim()}
      }
      for(const count of [1,2]){
        const part=words.slice(i,i+count).join('')
        if(part.length>=5&&!menuWords.has(part)&&oneEdit(key,part)){
          corrections.push(part+' → '+brand)
          words.splice(i,count)
          return {brand,dish:words.join(' ')}
        }
      }
    }
  }
  return {dish:needle}
}
function suggestDish(dish,corrections){
  const words=dish.split(' ')
  for(let i=0;i<words.length;i++){
    const joined=words[i]+(words[i+1]||'')
    if(words[i+1]&&(!menuWords.has(words[i])||!menuWords.has(words[i+1]))){
      const merged=menuWords.has(joined)?joined:spelling(joined)
      if(merged){
        corrections.push(words[i]+' '+words[i+1]+' → '+merged)
        words.splice(i,2,merged)
        continue
      }
    }
    const corrected=spelling(words[i])
    if(corrected){
      corrections.push(words[i]+' → '+corrected)
      words[i]=corrected
    }
  }
  return words.join(' ')
}
function menuSearch(q){
  const literal=normalize(q),corrections=[]
  if(/double|extra/.test(literal)){
    const exact=catalog.filter(x=>[normalize(x.title),normalize(x.n)].includes(literal))
    if(exact.length)return {all:exact,priority:true,corrections}
  }
  const {base,request}=extraRequest(q)
  const needle=keywords(base)
  if(!needle&&(!request||base))return {all:[],corrections}
  const {brand,dish}=splitBrand(needle,corrections)
  const candidates=brand?catalog.filter(x=>x.brand===brand):catalog
  const searchDish=text=>candidates.filter(x=>!text||matches(brand?x.terms:normalize(x.brand)+' '+x.terms,text))
  let relatedQuery=dish,all=searchDish(dish)
  if(!all.length&&dish.length<100){
    const suggestion=suggestDish(dish,corrections)
    if(suggestion!==dish){relatedQuery=suggestion;all=searchDish(suggestion)}
  }
  if(request)all=all.filter(x=>requestedProtein(x,request)).map(x=>({...x,request}))
  const menuOnly=relatedQuery.split(' ').some(w=>w.length>=3&&menuWords.has(w)&&!foodWords.has(w)&&!foodWords.has(w.replace(/s$/,'')))
  const priority=brand||corrections.some(c=>/→ [A-Z]/.test(c))||(menuOnly&&(all.some(x=>compact(x.title)===compact(dish))||
    (dish.length>=5&&all.length<=8&&all.some(x=>keywords(x.title).split(' ').includes(dish)))))
  return {all,priority,corrections,relatedQuery:request?'':relatedQuery,requestedBrand:brand}
}
// Keep related dishes clearly separated from direct matches. Preserve
// quantities, diet terms and customizations instead of quietly omitting them.
const dishFamilies={
  quesarito:['burrito','quesadilla'],crunchwrap:['wrap','burrito'],quesadilla:['burrito'],
  burrito:['quesadilla','wrap'],cheeseburger:['burger'],burger:['cheeseburger','hamburger'],
  nugget:['tender','strip'],tender:['nugget','strip'],sandwich:['sub','wrap'],wrap:['pita','sandwich']
}
let relatedGroups=[]
function expandRelated(el,i){
  if(!el.open||el.querySelector('.menuList')||!el.isConnected)return
  el.insertAdjacentHTML('beforeend','<div class="menuList">'+relatedGroups[i].map(menuRow).join('')+'</div>')
}
function relatedMenus({all,relatedQuery:dish,requestedBrand}){
  relatedGroups=[]
  if(S.directOnly||!dish||dish.length<4||category||/\d|\b(no|without|vegan|vegetarian|gluten|free|diet|double|extra)\b/.test(dish))return ''
  const terms=dish.split(' ')
  const family=terms.find(w=>Object.hasOwn(dishFamilies,w))
  if(!family&&!requestedBrand)return ''
  const related=family?dishFamilies[family].map(w=>terms.map(t=>t===family?w:t).join(' ')):[]
  const direct=new Set(all),brand=requestedBrand||all[0]?.brand
  const others=[],similar=[]
  for(const x of catalog){
    if(direct.has(x))continue
    const title=menuTitles.get(x)
    const exact=requestedBrand&&matches(title,dish)
    if(!exact&&!related.some(t=>matches(title,t)))continue
    const group=x.brand===brand?similar:others
    if(exact)group.unshift(x)
    else group.push(x)
  }
  function group(name,items){
    if(!items.length)return ''
    if(sortBy)items=matchMenu('', '',sortBy,items)
    const groupIndex=relatedGroups.push(items.slice(3))-1
    return '<section class="relatedMenus"><h3>'+name+' · '+items.length+'</h3><div class="menuList">'+
      items.slice(0,3).map(menuRow).join('')+'</div>'+
      (items.length>3?'<details ontoggle="expandRelated(this,'+groupIndex+')"><summary>View '+(items.length-3)+' more</summary></details>':'')+'</section>'
  }
  return group(brand?'Other dishes at '+esc(brand):'Similar dishes',similar)+group(brand?'Other restaurants':'Related dishes',others)
}
function matchMenu(q,cat,order,all=menuSearch(q).all){
  const found=all.filter(x=>!cat||x.category===cat)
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
  const name=x.fdc?(x.maker?'USDA · Product label':'USDA lab data'):x.archive?'Estimate · OpenIntro archive':x.src.includes('/bentonville/')?'Sweetgreen · Bentonville':x.brand?esc(x.brand)+' nutrition':'Open Food Facts'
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
  foodFilter='';foodLimit=10;query=V('query');category='';limit=30;sortBy=S.menuOrder||0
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
    out.innerHTML='<div class="example">'+B(icon('bolt',15)+'Try “Crispy Rice Bowl double chicken”','tryExtra()','textButton')+'</div><h3>Restaurant menus</h3><small>'+menuSummary()+' · 87,070 USDA foods</small><div class="rail">'+brands.map((b,i)=>B(esc(b)+'<small>'+ (menus[b].archive?'Estimate · Archive':menus[b].rows.length+' items · Official')+'</small>','brandSearch('+i+')','brand')).join('')+'</div>'+savedHTML+commonHTML
    return
  }
  const result=menuSearch(query), {all,priority,corrections}=result, hits=matchMenu(query,category,sortBy,all)
  const cats=[...new Set(all.map(x=>x.category))]
  const brand=all[0]?.brand, single=brand&&all.every(x=>x.brand===brand)
  const meta=single?menus[brand]:null
  let html=''
  if(all.length){
    html='<div class="heading"><h3>'+esc(single?brand:'Restaurant results')+' <small aria-live="polite">'+hits.length+'</small></h3>'+
      pick('order',sorts,sorts[sortBy],'sortBy=this.selectedIndex;limit=30;find()')+'</div>'
    if(corrections.length)html+='<p class="note" role="status">Suggested matches · '+esc(corrections.join(' · '))+'</p>'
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
  const alternatives=relatedMenus(result)
  out.innerHTML=savedHTML+commonHTML+chipotle+(priority?html+alternatives+db:db+html+alternatives)+
    (!useDB&&!all.length&&!saved.length&&!common.length?'<section><strong>No local match</strong><p>Try a shorter name or enter the numbers from the restaurant’s guide.</p>'+B('Estimate from ingredients','estimateMeal()','wide primary')+B('Enter nutrition','edit({n:query})','wide')+'</section>':'')+
    '<div class="more">'+B('Search packaged foods','online()','wide')+'<small>Sends your search to Open Food Facts. Check the label before logging.</small></div>'
  const groups=Array.from(out.querySelectorAll('.relatedMenus'))
  if(groups.length){
    const destinations=groups.map((el,i)=>[el,el.querySelector('h3').textContent.startsWith('Other restaurants')?'Other restaurants':'Similar menu items'])
    if($('#database'))destinations.push([$('#database'),'USDA foods'])
    const jumps=document.createElement('div')
    jumps.className='rail searchJumps'
    for(const [el,name] of destinations){
      const button=document.createElement('button')
      button.textContent=name+' ↓'
      button.onclick=()=>{$('#query').blur();el.scrollIntoView({block:'start'})}
      jumps.append(button)
    }
    out.prepend(jumps)
  }
  lookupFoods()
  if($('#order'))$('#order').setAttribute('aria-label','Sort results')
  document.querySelectorAll('.filters button').forEach(b=>b.setAttribute('aria-pressed',String(b.classList.contains('primary'))))
  const active=$('.filters .primary')
  if(active)active.parentElement.scrollLeft=active.offsetLeft-15
}

function menuSummary(){
  const official=brands.filter(b=>!menus[b].archive).length
  return official+' official menus · '+(brands.length-official)+' archives'
}
function tryExtra(){
  $('#query').value='Crispy Rice Bowl double chicken'
  newQuery()
}

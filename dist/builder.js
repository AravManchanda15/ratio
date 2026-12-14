// Nutrients on each line are per selected measure. Store a detached snapshot,
// never a pointer into saved foods. The enclosing entry stays per base serving.
function ingredientSnapshot(food){
  const x=hydrate(food)
  const line={s:x.s||1,n:x.n,u:x.u||'serving',source:provenance(x)}
  for(const k of [...keys,'fdc','src','maker','measure','measures'])if(x[k]!=null)line[k]=x[k]
  if(x.adjustments?.length||x.extra){
    delete line.measures
    delete line.measure
    delete line.fdc
    delete line.src
  }
  return JSON.parse(JSON.stringify(line))
}
function adjustedDish(y,lines){
  delete y.adjustments
  delete y.ingredientQuery
  if(!lines.length)return y
  const raw=y.base||Object.fromEntries(['n',...keys].map(k=>[k,y[k]]))
  y.base=raw
  y.adjustments=lines
  for(const k of keys){
    let minus=0,plus=0,unknown=false
    for(const a of lines){
      if(a[k]==null){unknown=true;continue}
      const value=a[k]*a.s/(a.once&&y.s?y.s:1)
      if(a.omit)minus+=value
      else plus+=value
    }
    if(raw[k]!=null&&minus>raw[k]+1e-7)throw new RangeError('Removed '+labels[keys.indexOf(k)].toLowerCase()+' exceed the original dish. Reduce the portion.')
    y[k]=unknown||y[k]==null?null:Math.max(0,y[k]+plus-minus)
  }
  y.n+=lines.map(a=>(a.omit?' − ':' + ')+a.n).join('')
  return y
}
function scaleIngredients(y,factor){
  for(const a of y.adjustments||[])if(a.once)a.s*=factor
}
function ingredientKey(x){return JSON.stringify((x.adjustments||[]).map(a=>[a.n,a.u,a.s,!!a.omit,!!a.once,...keys.map(k=>a[k])]))}
function sameDish(x,y){return x.n===y.n&&x.s===y.s&&ingredientKey(x)===ingredientKey(y)&&keys.every(k=>x[k]===y[k])}

// Only offer a build after a recognizable menu item. Preserve literal menu names.
function customOrder(text){
  const split=text.match(/^(.+?)\s+(?:with|\+|add)\s+(.+)$/i)
  if(!split)return ''
  const tail=extraRequest(split[2]),ingredient=tail.base.replace(/^[, +]*(?:and\s+)?(?:extra\s+)?/i,'').trim()
  if(!ingredient||/^(?:no|without|hold|remove)\b/i.test(ingredient))return ''
  const base=menuSearch(split[1]).all
  const item=base.find(x=>[x.title,x.n].some(n=>compact(keywords(n))===compact(keywords(split[1]))))
  if(!item||catalog.some(x=>[x.n,x.title].some(n=>keywords(n)===keywords(text))))return ''
  if(tail.request&&!requestedProtein(item,tail.request))return ''
  const {terms,...row}=item
  const id=pool.push({...row,request:tail.request,ingredientQuery:ingredient})-1
  return B(icon('add',18)+'<span>Customize '+esc(item.title)+'<small>'+esc(split[2])+' · Review portions</small></span>'+icon('next',17),'choose('+id+')','wide buildOrder')
}

function mountBuilder(x,readBase,preview){
  let lines=JSON.parse(JSON.stringify(x.adjustments||[]))
  const host=$('#dishBuilder')
  function draw(){
    host.innerHTML=lines.map((a,i)=>'<div class="dishLine"><button type="button" data-edit="'+i+'"><span>'+esc((a.omit?'− ':'+ ')+a.n)+'</span><small>'+esc(amountText(a))+' · '+(a.once?'Once':'Each')+' · '+(a.omit?'−':'+')+fmt(a.s*a.c)+' kcal</small></button><button type="button" data-drop="'+i+'" aria-label="Remove '+esc(a.n)+'">'+icon('close',17)+'</button></div>').join('')+
      '<button type="button" id="addIngredient">'+icon('add',17)+'Add ingredient'+(lines.length?'':'<small>Customize</small>')+'</button>'
    $('#addIngredient').onclick=()=>open()
    for(const b of host.querySelectorAll('[data-edit]'))b.onclick=()=>open(+b.dataset.edit)
    for(const b of host.querySelectorAll('[data-drop]'))b.onclick=()=>{lines.splice(+b.dataset.drop,1);draw();preview()}
  }
  function open(index=-1,seed=''){
    const base=readBase(),old=lines[index],layer=document.createElement('div')
    let pending,seq,searchText=seed,limit=12,filter=''
    layer.className='ingredientLayer'
    D.append(layer)
    for(const child of D.children)if(child!==layer)child.inert=true
    const close=()=>{
      clearTimeout(pending)
      layer.remove()
      for(const child of D.children)child.inert=false
      D.removeEventListener('cancel',cancel)
      D.removeEventListener('close',close)
      $('#addIngredient')?.focus({preventScroll:true})
    }
    const cancel=e=>{e.preventDefault();close()}
    D.addEventListener('cancel',cancel)
    D.addEventListener('close',close)
    function screen(title,html,footer='',back=close){
      layer.innerHTML='<header><button type="button" class="tool" aria-label="Back to dish">'+icon('back')+'</button><strong>'+title+'</strong><button type="button" class="tool" aria-label="Cancel ingredient">'+icon('close')+'</button></header><div class="sheetBody">'+html+'</div>'+(footer?'<footer>'+footer+'</footer>':'')
      layer.querySelector('header button').onclick=back
      layer.querySelector('header button:last-child').onclick=close
    }
    function search(){
      screen(old?'Swap ingredient':'Add ingredient','<input type="search" autocomplete="off" id="partQuery" aria-label="Search ingredients" placeholder="Search foods or try 2 tbsp sour cream">'+
        '<div id="partFilters">'+['All','Everyday','Branded','Menu','Saved'].map((s,i)=>'<button type="button" data-filter="'+['','generic','brand','menu','saved'][i]+'">'+s+'</button>').join('')+'</div>'+
        '<div id="partLocal"></div><div id="partResults"></div><button type="button" id="partManual" class="wide">Enter ingredient manually</button>')
      const input=$('#partQuery')
      input.value=searchText
      input.oninput=()=>{searchText=input.value;limit=12;findParts()}
      for(const b of layer.querySelectorAll('[data-filter]'))b.onclick=()=>{filter=b.dataset.filter;limit=12;findParts()}
      $('#partManual').onclick=manual
      findParts()
      if(!seed)input.focus()
    }
    function results(title,foods,node){
      if(!foods.length)return
      const heading=document.createElement('h3')
      heading.textContent=title;node.append(heading)
      for(const food of foods){
        const b=document.createElement('button')
        b.type='button';b.className='partChoice'
        b.innerHTML='<span>'+esc(food.n)+'<small>'+esc(food.maker||food.brand||provenance(food))+' · '+esc(amountText(food))+'</small></span><span>'+fmt(food.c*food.s)+' kcal<small>'+exact(food.p*food.s)+' g P</small></span>'
        b.onclick=()=>portionEditor(ingredientSnapshot(food))
        node.append(b)
      }
    }
    function findParts(){
      clearTimeout(pending)
      const q=searchText.trim(),amount=foodAmount(q),term=keywords(amount.text),local=$('#partLocal'),out=$('#partResults')
      local.replaceChildren();out.replaceChildren()
      for(const b of layer.querySelectorAll('[data-filter]'))b.setAttribute('aria-pressed',b.dataset.filter===filter)
      const saved=S.saved.filter(a=>!isMeal(a)&&a.c!=null&&a.p!=null&&(!term||matches(keywords(a.n),term)))
      if(!filter||filter==='saved')results('Saved foods',saved.slice(0,filter?saved.length:4),local)
      if(!term&&!filter)results('Recent',recents(5).filter(a=>a.c!=null&&a.p!=null),local)
      if(term.length>=2&&(!filter||filter==='menu')){
        const menus=menuSearch(amount.text).all.filter(a=>a.p!=null&&a.c!=null&&!a.request)
        results('Restaurant menu',menus.slice(0,filter?limit:3),local)
        if(filter&&menus.length>limit)more(local)
      }
      if(filter==='menu'||filter==='saved'||term.length<2){
        if(!local.children.length)out.textContent=term.length>=2?'No matches here. Try All.':'Search by ingredient or brand.'
        return
      }
      if(typeof fetch==='undefined'){out.textContent='Database unavailable here.';return}
      out.textContent='Searching foods…'
      const ticket=seq=++foodSeq
      clearTimeout(foodDelay)
      pending=setTimeout(()=>{
        if(!out.isConnected)return
        if(!foodQuery)startFoods()
        out.receive=(data)=>{
          if(seq!==ticket||!out.isConnected||data.seq!==ticket)return
          out.replaceChildren()
          results('Food database',data.rows.map(r=>usdaFood(r,amount)).filter(a=>a.p!=null&&a.c!=null),out)
          if(data.total>limit)more(out)
          if(!out.children.length)out.textContent=data.ready<2?'Searching foods…':'No matches. Try another name.'
          if(data.unavailable.length)out.append(' Some records could not load.')
        }
        foodQuery({seq:ticket,q:amount.text,limit,filter,relatedQuery:''})
      },110)
    }
    function more(node){
      const b=document.createElement('button')
      b.className='wide';b.type='button';b.textContent='Show more'
      b.onclick=()=>{limit+=20;findParts()}
      node.append(b)
    }
    function manual(){
      screen('New ingredient','<div id="partFields">'+F('partName','Ingredient',searchText,'text','required maxlength="120"')+'<div class="grid">'+keys.map((k,i)=>F('part'+k,labels[i]+(i?' (g)':''),'','number',(i<2?'required ':'')+'max="100000"')).join('')+'</div></div>','<button type="button" class="primary wide">Review portion</button>',search)
      layer.querySelector('footer button').onclick=()=>{
        if(!ready('partFields')||!V('partName'))return
        const a={n:V('partName'),s:1,u:'serving',source:'Manual'}
        for(const k of keys)a[k]=V('part'+k)===''?null:+V('part'+k)
        portionEditor(a)
      }
    }
    function portionEditor(item){
      const unitOptions=item.measures||[[item.u,1]]
      let idx=item.measure||0,once=item.once??old?.once??byWeight(base),omit=item.omit??old?.omit??false
      const fixed=byWeight(base)
      if(fixed)once=true
      screen(old?'Edit ingredient':'Choose portion',
        '<h2>'+esc(item.n)+'</h2><div class="partSource">'+(sourceLine(item)||esc(item.source))+'</div>'+
        '<div class="partToggle"><button type="button" id="partAdd">Add</button><button type="button" id="partOmit">Leave off</button></div>'+
        '<p id="omitNote">Estimate only. Confirm this ingredient and amount were included in the original dish.</p>'+
        '<div id="partFields">'+F('partQty','Amount',item.s,'number','required max="10000"')+
        '<label>Unit<select id="partUnit">'+unitOptions.map((u,i)=>'<option value="'+i+'" '+(idx===i?'selected':'')+'>'+esc(item.measures?measureText(u):u[0])+'</option>').join('')+'</select></label></div>'+
        '<div class="partPresets">'+[.25,.5,1,2].map((n,i)=>'<button type="button" data-size="'+n+'">'+['¼','½','1','2'][i]+'</button>').join('')+'</div>'+
        (fixed?'<p>Applies once to the full amount by weight.</p>':'<div class="partToggle"><button type="button" id="partEach">Per serving</button><button type="button" id="partOnce">Once in total</button></div>')+
        '<div id="partMacros"></div>'+(old?'<button type="button" id="partSwap" class="wide">Swap ingredient</button>':''),
        '<div id="partImpact" aria-live="polite"></div><button type="button" id="partApply" class="wide primary"></button>',old?close:search)
      const qty=$('#partQty'),unit=$('#partUnit'),apply=$('#partApply')
      qty.min='.001'
      function draft(){
        const a={...item,once,omit,s:+V('partQty')}
        if(item.measures){
          const ratio=unitOptions[idx][1]/unitOptions[item.measure][1]
          for(const k of keys)a[k]=item[k]==null?null:item[k]*ratio
          a.measure=idx;a.u=measureText(unitOptions[idx])
        }
        const next=lines.slice()
        next[old?index:next.length]=a
        return {a,next}
      }
      function update(){
        const {a,next}=draft(),sign=omit?'−':'+',factor=a.s*(once?1:base.s||1)
        for(const [id,on] of [['Add',!omit],['Omit',omit],['Each',!once],['Once',once]])$('#part'+id)?.setAttribute('aria-pressed',on)
        $('#omitNote').hidden=!omit
        apply.textContent=old?'Save ingredient':omit?'Subtract estimated portion':'Add to dish'
        const out=$('#partImpact')
        apply.disabled=!validNumbers($('#partFields'))||!qty.checkValidity()||!(a.s>0)
        $('#partMacros').innerHTML=apply.disabled?'':keys.map((k,i)=>'<span>'+labels[i]+'<strong>'+(a[k]==null?'—':sign+exact(a[k]*factor)+(i?' g':''))+'</strong></span>').join('')
        if(apply.disabled){out.textContent='Enter a valid amount.';return}
        try{
          const after=adjustedDish({...base},next),g=goalsFor(base.d||day)
          out.innerHTML=after.c==null||after.p==null?'Enter base nutrition to see totals.':
            '<strong>Dish · '+fmt(after.c*after.s)+' kcal · '+exact(after.p*after.s)+' g P</strong><span>CTP '+ctp(after.c,after.p,g)+'</span>'
        }catch(e){apply.disabled=true;out.textContent=e.message}
      }
      unit.onchange=()=>{
        const next=+unit.value
        qty.value=+(+V('partQty')*unitOptions[idx][1]/unitOptions[next][1]).toFixed(6)
        idx=next;update()
      }
      qty.oninput=update
      for(const b of layer.querySelectorAll('[data-size]'))b.onclick=()=>{qty.value=b.dataset.size;update()}
      $('#partAdd').onclick=()=>{omit=false;update()}
      $('#partOmit').onclick=()=>{omit=true;update()}
      if(!fixed){
        $('#partEach').onclick=()=>{once=false;update()}
        $('#partOnce').onclick=()=>{once=true;update()}
      }
      if(old)$('#partSwap').onclick=search
      apply.onclick=()=>{
        update()
        if(apply.disabled||!ready('partFields'))return
        lines=draft().next
        close();draw();preview()
        host.scrollIntoView?.({block:'nearest'})
      }
      update()
    }
    if(old)portionEditor(old)
    else search()
  }
  draw()
  return {read:()=>adjustedDish(readBase(),lines),open}
}

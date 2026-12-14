// A sheet always owns its header and actions. Only the part between them scrolls.
function sheet(title,content,actions='',headingTool=''){
  if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
  D.innerHTML='<header><h2 id="sheetTitle" tabindex="-1">'+esc(title)+'</h2>'+headingTool+
    tool('close','Close','D.close()')+'</header><div class="sheetBody">'+content+'</div>'+
    (actions?'<footer>'+actions+'</footer>':'')
  for(const el of D.querySelectorAll('select:not([aria-label])'))el.setAttribute('aria-label','Meal')
  if(!D.open)D.showModal()
  $('#sheetTitle').focus({preventScroll:true})
  $('.sheetBody').scrollTop=0
}
function fitSheet(){
  const vp=window.visualViewport
  if(!vp)return
  D.style.setProperty('--vh',vp.height+'px')
  D.style.setProperty('--offset',Math.max(0,window.innerHeight-vp.height-vp.offsetTop)+'px')
}
window.visualViewport?.addEventListener('resize',fitSheet)
window.visualViewport?.addEventListener('scroll',fitSheet)
fitSheet()
D.addEventListener('click',e=>{
  if(e.target!==D)return
  let r=D.getBoundingClientRect()
  if(e.clientY<r.top||e.clientX<r.left||e.clientX>r.right)D.close()
})
function mealTarget(){return targetMeal||meal()}
function add(i){
  targetMeal=meals[i]||$('#via')?.value||null
  const action=(k,t,f)=>B(icon(k,23)+t,f,'action')
  const recent=S.log.slice().reverse().filter((x,i,a)=>a.findIndex(y=>y.n===x.n&&y.s===x.s&&keys.every(k=>y[k]===x[k]))===i).slice(0,5)
  sheet(targetMeal?'Add to '+targetMeal.toLowerCase():'Log food',
    targetDate()+B(icon('search')+'Find a food or restaurant','startSearch()','lookupStart')+
    '<div class="trio">'+action('manual','Manual','edit()')+action('bolt','Calories','quick()')+action('save','Saved','library()')+'</div>'+
    (recent.length?'<h3>Recent</h3>'+recent.map(x=>row({...x,d:day,m:mealTarget()})).join(''):''))
}
function startSearch(){
  query='';category='';sortBy=0;limit=30
  go(1,true)
  $('#query').focus()
}
function stampLog(x){
  const now=new Date()
  if(x.d===date())x.loggedMinute=now.getHours()*60+now.getMinutes()
  else delete x.loggedMinute
  return x
}
function instant(i){
  let x={...pool[i],d:day,m:$('#libMeal')?.value||mealTarget()}
  if(S.review)return edit(x)
  change(()=>S.log.push(stampLog(x)),'Added to '+x.m.toLowerCase())
}
function library(){
  sheet('Saved foods & meals',targetDate()+
    '<div class="destination">Add to '+pick('libMeal',meals,mealTarget(),'targetMeal=this.value')+'</div>'+
    (S.saved.length?'<p>Tap a name to edit or ＋ to log.</p>'+S.saved.map(x=>row(x)).join(''):
      '<div class="blank">'+icon('save',32)+'<h3>Keep your regulars here</h3><p>Bookmark a search result or save a meal from your diary.</p></div>'),
    B(icon('add')+'New food','newFood()','wide primary'))
}
function newFood(){edit({},'saved')}
function quick(){edit({},'quick')}
function choose(i){
  let x=pool[i]
  edit(x,S.saved.includes(x)?'saved':'log')
}
function row(x){
  let i=pool.push(x)-1
  const small=fmt(x.c*x.s)+' kcal · '+fmt(x.p*x.s)+'g P · '+x.s+' × '+esc(x.u||'serving')+(x.adjustments?.length||x.extra||x.archive||x.estimated?' · Estimate':'')
  return '<div class=row>'+B('<strong>'+esc(x.n)+'</strong><small>'+small+'</small>','choose('+i+')','name')+
    '<span class="rowRatio">'+ctp(x.c,x.p)+'</span>'+(S.saved.includes(x)?tool('add','Log '+x.n,'instant('+i+')','circle'):'')+'</div>'
}
function bundle(i){
  const [c,p,h,f]=total(list(day).filter(x=>!S.groups||x.m===meals[i]))
  edit({c,p,h,f,n:(S.groups?meals[i]:'Daily')+' plate',u:'meal'},'saved')
}
function dateControl(id,value,action=''){
  return '<label class="dateControl">'+icon('calendar',17)+'<span>'+friendly(value)+'</span><input type="date" id="'+id+
    '" required aria-label="Date" value="'+esc(value)+'" onchange="if(!this.value)this.previousElementSibling.textContent=&quot;Pick date&quot;;if(this.value){this.previousElementSibling.textContent=friendly(this.value);'+action+'}"></label>'
}
function friendly(value){
  return value===date()?'Today':value===date(-1)?'Yesterday':new Date(value+'T12:00').toLocaleDateString('en-US',{month:'short',day:'numeric',...(value.slice(0,4)===date().slice(0,4)?{}:{year:'2-digit'})})
}
function destination(x){
  return '<div class="place"><label class="mealControl">'+icon('meal',19)+pick('m',meals,x.m||mealTarget())+
    '</label>'+dateControl('d',x.d||day)+'</div>'
}
function stepper(x){
  const unit=x.measures?'<label class="measureBox"><span id="measureLabel">'+esc(x.u)+'</span><select id="measure" aria-label="Portion size">'+x.measures.map((m,i)=>'<option value="'+i+'" '+(i===x.measure?'selected':'')+'>'+esc(measureText(m))+'</option>').join('')+'</select></label>':
    '<div><strong>Servings</strong><small id="unitNote">'+esc(x.u&&x.u!=='serving'?x.u:'')+'</small></div>'
  return '<div class="portion">'+unit+
    '<div class="adjust">'+tool('minus','Decrease by a quarter','step(-0.25)')+
    '<input id="s" aria-label="Servings" value="'+(x.s??1)+'" required min="0.001" max="10000" step="any" type="number" inputmode="decimal" onfocus="this.select()">'+
    tool('add','Increase by a quarter','step(0.25)')+'</div></div>'
}
function setPortion(n){
  $('#s').value=n
  $('#s').dispatchEvent(new Event('input',{bubbles:true}))
}
function step(delta){
  if($('#measure')?.selectedOptions[0]?.textContent==='Grams')delta*=40
  let n=+V('s')
  if(!n||n+delta>0)setPortion(Math.max(.001,Math.round((n+delta)*1000)/1000))
}
function nutritionFields(x){
  return '<div class="grid">'+keys.map((k,j)=>F(k,labels[j]+(j?' (g)':''),x[k],'number',
    (j<2?'required ':'')+'placeholder="'+(j<2?'Required':'Optional')+'" max="100000"')).join('')+'</div>'
}
function edit(x={},mode='log',original=x){ if(!original)original=x;
  const base=x.base||x
  const check=mode==='check',lib=mode==='saved',q=mode==='quick',a=lib?S.saved:S.log,i=a.indexOf(original)
  const review=mode!=='manual'&&!lib&&!q&&!check&&x.c!=null&&x.p!=null
  let title=lib?(i<0?'Save food':'Edit saved food'):check?'Food checker':q?'Quick calories':i>=0?'Edit entry':review?'Add to diary':'Manual entry'
  let inputs=F('n','Food name',base.n,'text','placeholder="Name your food" maxlength="180"')+
    '<div class="subhead">'+'Base nutrition · before extras'+'</div>'+nutritionFields(base)
  const details=review?'<details id="correction"><summary>'+icon('manual',16)+'Edit nutrition</summary>'+inputs+'</details>':inputs
  const amount=stepper(x)
  const customize=!q&&!check
  const builderSlot=customize?'<div id="dishBuilder"></div>':''
  const footer=(label,value,cls='primary')=>'<button form="entry" class="wide '+cls+'" value="'+value+'">'+label+'</button>'
  const submit=footer(lib?'Save to library':i>=0?'Save changes':'Log food','submit')
  const remove=i<0?'':B(icon('trash',17)+'Delete','','danger')
  let body,actions=submit
  if(check){
    body='<div id="preview" class="calc" aria-live="polite"></div><div class="grid">'+F('c','Calories','','number','required placeholder="kcal"')+F('p','Protein (g)','','number','required placeholder="grams"')+'</div>'
    actions=B('Done','D.close()','wide primary')+footer('Use in diary','transfer','soft')
  }else if(q){
    body=F('c','Calories','','number','required max="100000" placeholder="0" class="bigField"')+
      '<div class="choices">'+[100,200,300,500].map(n=>B('+'+n,'quickPlus('+n+')')).join('')+'</div>'+
      destination(x)+'<div id="preview" aria-live="polite"></div>'
  }else if(review){
    const heading=x.brand&&x.title&&base.n===x.brand+' · '+x.title?x.title:base.n
    body='<div class="foodTitle"><div><h1>'+esc(heading)+'</h1><div id="foodSource">'+sourceLine(x)+'</div>'+'</div><div id="foodScore"></div></div>'+
      '<div id="nutrients" class="nutrients"></div>'+(customize?extraControls(x,x.extra?.id||requestedProtein(x,x.request)):'')+builderSlot+amount+destination(x)+
      '<div id="preview" class="dayPreview" aria-live="polite"></div>'+
      '<div class="moreFields">'+details+remove+'</div>'
  }else{
    body=sourceLine(x)+details+(customize?extraControls(x,x.extra?.id||''):'')+builderSlot+amount+(lib?'':destination(x))+'<div id="preview" aria-live="polite"></div>'+remove
  }
  const existing=S.saved.findIndex(y=>sameDish(y,x))
  if(!lib&&!q&&!check){
    actions='<div class="submitRow">'+submit+'<button form="entry" value="copy" class="tool bookmark'+(existing>=0?' marked':'')+
      '" aria-label="Save to library">'+icon('save',23)+'</button></div>'
  }
  sheet(title,'<form id="entry">'+body+'</form>',actions)
  const form=$('#entry')
  if(x.assumptions&&review){
    const note=document.createElement('p')
    note.textContent=x.assumptions
    $('#nutrients').after(note)
  }
  if(x.parts&&review){
    const btn=document.createElement('button')
    btn.type='button'
    btn.className='textButton'
    btn.textContent='Review '+x.parts.length+' ingredients'
    btn.onclick=()=>{try{estimateMeal({...read(),original:i>=0?original:null})}catch(e){$('#preview').textContent=e.message}}
    $('#nutrients').after(btn)
  }
  let measure=x.measure,ref=base
  if($('#measure'))$('#measure').onchange=()=>{
    const next=+V('measure'),factor=x.measures[next][1]/x.measures[measure][1]
    const grams=x.measures[next][0]==='Grams'
    const quantity=grams?100:1
    const origin={...ref}
    for(const k of keys){
      const field=$('#'+k)
      if(field.value!=='')field.value=scaleValue(+field.value,factor)
      origin[k]=scaleValue(ref[k],factor)
    }
    ref=origin
    measure=next
    $('#measureLabel').textContent=measureText(x.measures[next])
    $('#s').value=quantity
    preview()
  }
  const builder=customize?mountBuilder(x,readBase,preview):null
  function read(){return builder?builder.read():readBase()}
  function readBase(){
    const y={...x,n:q?'Quick calories':check?'':V('n')||'Unnamed food',u:x.u||'serving',s:q||check?1:+V('s')}
    for(let k of keys)y[k]=form.querySelector('#'+k)&&V(k)!==''?+V(k):null
    if(q)y.p=0
    if(!lib&&!check){y.m=V('m');y.d=V('d')}
    if(y.measures){y.measure=measure;y.u=measureText(x.measures[measure])}
    if(y.src&&keys.some(k=>y[k]!==ref[k]))y.edited=true
    if(customize)return withExtra(y,x)
    if(x.base&&(y.n!==base.n||keys.some(k=>y[k]!==base[k]))){delete y.extra;delete y.base}
    return y
  }
  if(customize)$('#extra').dataset.main=mainProtein(x)||''
  function preview(){
    const panel=$('#preview')
    let y
    try{y=read()}catch(e){
      panel.textContent=e.message
      if(review){$('#nutrients').textContent='Check ingredient amounts';$('#foodScore').textContent='—'}
      return
    }
    const known=y.c!=null&&y.p!=null&&y.c>=0&&y.p>=0
    if(check){
      panel.innerHTML='<small>Calories per gram of protein</small><b>'+(known?ctp(y.c,y.p):'—')+'</b><small>Lower is better</small>'
      return
    }
    if(y.measures)D.querySelectorAll('.adjust button').forEach((btn,i)=>btn.setAttribute('aria-label',(i?'Increase':'Decrease')+' by '+(y.u==='Grams'?'10 grams':'a quarter')))
    if(customize)extraInfo(x,y)
    if(review){
      const name=y.base?.n||y.n
      $('.foodTitle h1').textContent=(x.brand&&x.title&&name===x.brand+' · '+x.title)?x.title:name
      $('#foodSource').innerHTML=(y.adjustments?.length?'<small>Customized · Estimate</small>':'')+(y.edited?'<small>Edited · original source</small>':'')+sourceLine(y)
      $('#foodScore').innerHTML=(known?ctp(y.c,y.p):'—')+'<small>CTP</small>'
      $('#nutrients').innerHTML=keys.map((k,j)=>'<div><strong>'+(y[k]==null?'':fmt(y[k]*y.s)+(j?'<em>g</em>':''))+'</strong><small>'+labels[j]+'</small></div>').join('')
    }
    if(!known||!y.s){
      panel.innerHTML=y.s?'': '<small>Enter a serving greater than zero.</small>'
      return
    }
    const [c,p]=total(list(y.d).filter(z=>z!==original))
    if(q)panel.innerHTML='<small>Counts as 0g protein · Daily CTP after '+ctp(c+y.c,p)+'</small>'
    else if(review){
      panel.innerHTML='<span>Daily CTP</span><div>'+(c||p?ctp(c,p)+' <small>to</small> ':'')+ctp(c+y.c*y.s,p+y.p*y.s)+'</div>'
    }else panel.innerHTML='<small>'+fmt(y.c*y.s)+' kcal · '+fmt(y.p*y.s)+'g protein · CTP '+ctp(y.c,y.p)+'</small>'
    if($('#unitNote'))$('#unitNote').textContent=y.u==='serving'?'':y.u
    const bookmark=$('.bookmark')
    if(bookmark){
      const marked=S.saved.some(item=>sameDish(item,y))
      bookmark.classList.toggle('marked',marked)
      bookmark.setAttribute('aria-pressed',String(marked))
    }
  }
  form.oninput=preview
  form.onchange=preview
  form.addEventListener('invalid',e=>{
    let d=e.target.closest('details')
    if(d)d.open=true
  },true)
  if(check)form.onkeydown=e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();e.target.blur()}}
  if(i>=0)D.querySelector('.danger').onclick=()=>change(()=>a.splice(i,1),'Deleted')
  form.onsubmit=e=>{
    e.preventDefault()
    let y
    try{y=read()}catch(err){$('#preview').textContent=err.message;return}
    const copy=e.submitter?.value==='copy'
    if(check)return edit({c:y.c,p:y.p,n:''},'manual')
    if(copy||lib){delete y.d;delete y.m}
    if(copy&&S.saved.some(item=>sameDish(item,y))){
      $('.bookmark').classList.add('marked')
      $('#preview').textContent='Already in your library'
      return
    }
    if(copy){
      clearTimeout(timer);$('aside').innerHTML=''
      delete y.id;delete y.t;delete y.loggedMinute
      S.saved.push(JSON.parse(JSON.stringify(y)))
      const ok=save()
      if(!ok){S.saved.pop();$('#preview').textContent='Could not save in this browser';return}
      if(page===1)D.addEventListener('close',()=>{if(page===1)find()},{once:true})
      $('.bookmark').setAttribute('aria-pressed','true')
      $('.bookmark').classList.add('marked')
      $('#preview').textContent='Saved to library'
      return
    }
    if(!lib){day=y.d;targetMeal=page===1?y.m:null}
    const msg=lib?'Saved to library':i>=0?'Entry updated':'Added to '+y.m.toLowerCase()
    change(()=>{if(i>=0)a[i]=lib||a[i].d===y.d?{...y,loggedMinute:a[i].loggedMinute}:stampLog(y);else a.push(lib?y:stampLog(y))},msg)
  }
  preview()
  if(builder&&x.ingredientQuery)builder.open(-1,x.ingredientQuery)
  if(q||check)$('#c').focus()
}
function quickPlus(n){
  $('#c').value=+V('c')+n
  $('#c').dispatchEvent(new Event('input',{bubbles:true}))
}

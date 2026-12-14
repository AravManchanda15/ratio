// Use effective targets, including per-date overrides and Cut intake.
function destinationNote(from,to){
  const g=goalsFor(to),a=goalsFor(from),type=planFor(to).type
  if(type===planFor(from).type&&goalFields.every(k=>g[k]===a[k]))return ''
  return modes[type]+' day · '+(g.cal?'target '+Number(g.cal).toLocaleString('en-US')+' kcal':'no calorie goal')+
    ' · '+g.goal+' g protein'+(g.low!==a.low||g.high!==a.high?' · CTP cutoffs '+g.low+' / '+g.high:'')
}
// References identify individual entries, even identical portions of the same food.
function transfer(){
  const origin=day,hasEntries=list(day).length>0
  // Default: copy from the most recent other day with food into the day on screen.
  // If no other day has food, copy this day forward to the next day (meal prep).
  const days=[...new Set(S.log.map(x=>x.d))].filter(d=>d!==day).sort()
  const last=days.filter(d=>d<day).at(-1)||days.at(-1)
  const from=last||day,to=last?day:(()=>{const d=new Date(day+'T12:00:00');d.setDate(d.getDate()+1);return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)})()
  const dateBox=(id,title,d)=>'<div><small>'+title+'</small>'+dateControl(id,d)+'</div>'
  sheet('Copy or move meals',
    '<div id="batch"><div class="dayModes" role="group" aria-label="Action"><button id="copyMode">Copy</button><button id="moveMode">Move</button></div>'+
    '<div class="pairDates">'+dateBox('batchFrom','From',from)+'<button id="swapDates" aria-label="Swap dates">'+icon('swap')+'</button>'+dateBox('batchTo','To',to)+'</div>'+
    '<div class="batchQuick">'+[-1,0,1].map((i,j)=>'<button data-offset="'+i+'">'+['Yesterday','Today','Tomorrow'][j]+'</button>').join('')+'</div>'+
    '<div class="grid"><label>Destination meal<select id="batchMeal" aria-label="Destination meal"><option value="">Keep original</option>'+meals.map(m=>'<option>'+m+'</option>').join('')+'</select></label>'+
    '<label id="repeatBox">Copy to<select id="batchDays" aria-label="Number of days">'+[1,2,3,5,7,14].map(n=>'<option value="'+n+'">'+(n===1?'One day':n+' days in a row')+'</option>').join('')+'</select></label></div>'+
    '<div class="row"><h3 id="batchCount"></h3><button class="textButton" id="allEntries"></button></div><div id="batchRows"></div></div>',
    '<div id="batchInfo" aria-live="polite"></div><button id="applyBatch" class="wide primary"></button>')
  let moving=false,items=[],selected=new Set(),confirmed=false
  const fromInput=$('#batchFrom'),toInput=$('#batchTo'),apply=$('#applyBatch')
  fromInput.setAttribute('aria-label','Source date')
  toInput.setAttribute('aria-label','Destination date')
  const setDate=(el,d)=>{el.value=d;el.previousElementSibling.textContent=d?friendly(d):'Pick date'}
  function entries(){
    items=list(fromInput.value)
    selected=new Set(items)
    $('#batchRows').innerHTML=items.length?meals.map((name,i)=>{
      const group=items.filter(x=>x.m===name)
      if(!group.length)return ''
      return '<div class="batchGroup"><button class="batchTitle" data-group="'+i+'">'+icon(name,18)+name+'<small></small></button>'+
        group.map(x=>'<button class="batchItem" data-index="'+items.indexOf(x)+'"><i>'+icon('ok',16)+'</i><span>'+esc(x.n)+'<small>'+fmt(x.c*x.s)+' kcal · '+fmt(x.p*x.s)+'g protein</small></span></button>').join('')+'</div>'
    }).join(''):'<p>No entries on this date. Choose another date under From.</p>'
    refresh()
  }
  function preview(){
    const source=fromInput.value,dest=toInput.value,meal=V('batchMeal'),n=moving?1:+V('batchDays')
    if(!source||!dest||!selected.size)return {error:'Choose two dates and at least one entry.'}
    const days=Array.from({length:n},(_,i)=>{
      const d=new Date(dest+'T12:00:00')
      d.setDate(d.getDate()+i)
      return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)
    })
    const chosen=items.filter(x=>selected.has(x)&&(!moving||dest!==source||(meal&&meal!==x.m)))
    if(!chosen.length)return {error:'Choose a different date or meal to move to.'}
    const changes=days.flatMap(d=>chosen.map(x=>({...x,d,m:meal||x.m})))
    const duplicates=changes.filter(y=>S.log.some(x=>x.d===y.d&&x.m===y.m&&x.n===y.n&&x.c===y.c&&x.p===y.p&&x.s===y.s)).length
    return {changes,chosen,duplicates,days,range:friendly(dest)+(n>1?' – '+friendly(days.at(-1)):'')}
  }
  function refresh(){
    confirmed=false
    $('#copyMode').setAttribute('aria-pressed',!moving)
    $('#moveMode').setAttribute('aria-pressed',moving)
    $('#repeatBox').hidden=moving
    $('#batchCount').textContent=selected.size+' of '+items.length+' selected'
    $('#allEntries').textContent=selected.size===items.length?'Clear all':'Select all'
    $('#allEntries').hidden=!items.length
    for(const el of D.querySelectorAll('[data-index]'))el.setAttribute('aria-pressed',selected.has(items[+el.dataset.index]))
    for(const el of D.querySelectorAll('[data-group]')){
      const group=items.filter(x=>x.m===meals[+el.dataset.group]),n=group.filter(x=>selected.has(x)).length
      el.querySelector('small').textContent=n+' / '+group.length
      el.setAttribute('aria-pressed',n===0?'false':n===group.length?'true':'mixed')
    }
    for(const el of D.querySelectorAll('[data-offset]'))el.setAttribute('aria-pressed',toInput.value===date(+el.dataset.offset))
    const p=preview(),verb=moving?'Move':'Copy'
    apply.disabled=!!p.error
    apply.textContent=p.error?verb:verb+' '+p.changes.length+(p.changes.length===1?' entry':' entries')+' → '+p.range
    const [c,pro]=total(p.chosen||[])
    $('#batchInfo').textContent=p.error||fmt(c)+' kcal · '+fmt(pro)+'g protein'+(p.changes.length>p.chosen.length?' per day':'')+
      (p.duplicates?' · '+p.duplicates+' possible duplicate'+(p.duplicates===1?'':'s'):'')
    if(p.error)return
    const notes=p.days.map(d=>[d,destinationNote(fromInput.value,d)]).filter(([,note])=>note)
    if(notes.length){
      const note=document.createElement('div')
      note.className='targetWarning'
      note.textContent=notes.map(([d,msg])=>(p.days.length===1?'To':friendly(d))+': '+msg).join('\n')
      $('#batchInfo').append(note)
    }
  }
  $('#batch').onclick=e=>{
    const el=e.target.closest('button')
    if(!el)return
    const {index,group,offset}=el.dataset
    if(el.id==='swapDates'){
      const d=fromInput.value;setDate(fromInput,toInput.value);setDate(toInput,d);entries();return
    }
    if(el.id==='moveMode'||el.id==='copyMode')moving=el.id==='moveMode'
    if(offset!=null)setDate(toInput,date(+offset))
    if(group!=null||index!=null||el.id==='allEntries'){
      const targets=index!=null?[items[+index]]:group!=null?items.filter(x=>x.m===meals[+group]):items
      const remove=targets.every(x=>selected.has(x))
      targets.forEach(x=>remove?selected.delete(x):selected.add(x))
      pulse(el.querySelector('i')||el)
    }
    refresh()
  }
  $('#batch').onchange=e=>e.target===fromInput?entries():refresh()
  apply.onclick=()=>{
    const p=preview()
    if(p.error)return refresh()
    if(p.duplicates&&!confirmed){confirmed=true;apply.textContent=(moving?'Move':'Copy')+' anyway · '+p.duplicates+' possible duplicate'+(p.duplicates===1?'':'s');return}
    const removed=new Set(moving?p.chosen.map(x=>x.id):[])
    const destination=toInput.value
    if(!change(()=>{
      S.log=S.log.filter(x=>!removed.has(x.id)).concat(JSON.parse(JSON.stringify(p.changes)))
    },(moving?'Moved ':'Copied ')+p.changes.length+(p.changes.length===1?' entry':' entries')))return
    day=destination
    render();scrollTo(0,0)
    $('aside button').onclick=()=>{day=origin;undo()}
    arrive()
  }
  entries()
}

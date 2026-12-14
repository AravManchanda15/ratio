// Entry operations shared by tools/diary.cjs and the MCP server. Every entry they
// write follows dist/dish.js, the same contract the app uses, so a dish created or
// edited here opens in the app with editable ingredient lines.
'use strict'
const {createHash}=require('node:crypto')
const dish=require('../dist/dish.js')

class EntryError extends Error {}
const fail=m=>{throw new EntryError(m)}
const INPUT=new Set([...dish.FLAT,...dish.RICH].filter(k=>!['id','t'].includes(k)))
const KEYS=dish.KEYS
const copy=x=>JSON.parse(JSON.stringify(x))

function cleanLine(a){
  if(!a||typeof a!=='object'||Array.isArray(a))fail('Each ingredient line must be an object.')
  const y={n:a.n,s:a.s??1,u:a.u??'serving',source:a.source??'Manual'}
  for(const k of KEYS)y[k]=a[k]??null
  for(const k of ['omit','once'])if(a[k])y[k]=true
  for(const k of ['fdc','src','maker','measure','measures'])if(a[k]!=null)y[k]=copy(a[k])
  return y
}
// Builds a wire entry from CLI or MCP input. With base, extra or adjustments the
// totals and name are derived from them; otherwise c, p, h, f are per serving.
function buildEntry(input,{id,t}){
  if(!input||typeof input!=='object'||Array.isArray(input))fail('Entry must be an object.')
  const bad=Object.keys(input).find(k=>!INPUT.has(k))
  if(bad)fail('Unsupported diary field: '+bad)
  const x={s:1,h:null,f:null,...copy(input),id,t}
  const rich=x.base||x.extra||x.adjustments?.length
  if(rich){
    if(!x.base){
      if(typeof x.n!=='string')fail('A base dish name is required.')
      x.base={n:x.n,c:x.c,p:x.p,h:x.h??null,f:x.f??null}
    }
    x.base={n:x.base.n,...Object.fromEntries(KEYS.map(k=>[k,x.base[k]??null]))}
    if(x.adjustments)x.adjustments=x.adjustments.map(cleanLine)
    if(x.extra)for(const k of KEYS)x.extra[k]=x.extra[k]??null
    x.estimated=true
    try{dish.compose(x)}catch(e){fail(e.message)}
  }
  if(!x.adjustments?.length)delete x.adjustments
  const problem=dish.problem(x)
  if(problem)fail(problem+'.')
  return dish.normalize(x)
}
const requestPrefix=request=>{
  if(typeof request!=='string'||!/^[A-Za-z0-9._:-]{1,128}$/.test(request))fail('A stable request ID is required.')
  return 'e'+createHash('sha256').update('ratio:add:'+request).digest('hex').slice(0,32)+'_'
}
const comparable=x=>{const {t,...rest}=x;return JSON.stringify(rest)}
// Appends a batch once per request ID. Returns the ids and whether it already existed.
function addBatch(log,inputs,request,now=Date.now()){
  const prefix=requestPrefix(request)
  if(!Array.isArray(inputs)||!inputs.length||inputs.length>100)fail('Add between 1 and 100 entries.')
  const batch=inputs.map((row,i)=>buildEntry(row,{id:prefix+i,t:now}))
  const ids=batch.map(x=>x.id)
  const prior=new Map(log.filter(x=>x.id.startsWith(prefix)).map(x=>[x.id,x]))
  if(prior.size){
    if(!(prior.size===batch.length&&batch.every(x=>prior.has(x.id)&&comparable(x)===comparable(prior.get(x.id)))))
      fail('Request ID already used with different data. Read the diary before proceeding.')
    return {ids,alreadyAdded:true,entries:ids.map(id=>prior.get(id))}
  }
  log.push(...batch)
  return {ids,alreadyAdded:false,entries:batch}
}
// Patch fields: d, m, s, n, u, src, planned, c/p/h/f (flat entries), base, extra (null
// removes), adjustments (replace), addLines, removeLines (indexes), updateLines ({index,...}).
const PATCH=new Set(['d','m','s','n','u','src','planned','estimated','c','p','h','f','base','extra','adjustments','addLines','removeLines','updateLines'])
function patchEntry(entry,patch){
  if(!patch||typeof patch!=='object'||Array.isArray(patch)||!Object.keys(patch).length)fail('Empty edit.')
  const bad=Object.keys(patch).find(k=>!PATCH.has(k))
  if(bad)fail('Unsupported edit field: '+bad)
  const x=copy(entry)
  const custom=dish.customized(x)
  const lineEdit=['base','extra','adjustments','addLines','removeLines','updateLines'].some(k=>k in patch)
  if(custom&&KEYS.some(k=>k in patch))fail('This dish is built from a base and ingredient lines. Edit base or the lines instead of totals.')
  for(const k of ['d','m','s','u','src','planned','estimated'])if(k in patch){if(patch[k]==null)delete x[k];else x[k]=patch[k]}
  if('n' in patch){if(custom||lineEdit){x.base={...(x.base||{n:x.n,...Object.fromEntries(KEYS.map(k=>[k,x[k]]))}),n:patch.n}}else x.n=patch.n}
  if(!custom&&KEYS.some(k=>k in patch)){
    for(const k of KEYS)if(k in patch)x[k]=patch[k]
    if(KEYS.some(k=>k in patch&&patch[k]!==entry[k]))x.edited=true
  }
  if(lineEdit){
    if(!x.base)x.base={n:x.n,...Object.fromEntries(KEYS.map(k=>[k,x[k]??null]))}
    if(patch.base)x.base={n:patch.base.n??x.base.n,...Object.fromEntries(KEYS.map(k=>[k,k in patch.base?patch.base[k]:x.base[k]]))}
    if('extra' in patch){if(patch.extra==null)delete x.extra;else x.extra=copy(patch.extra)}
    let lines=x.adjustments||[]
    if(patch.adjustments)lines=patch.adjustments.map(cleanLine)
    for(const u of patch.updateLines||[]){
      if(!Number.isInteger(u?.index)||!lines[u.index])fail('No ingredient line at index '+u?.index+'.')
      const {index,...change}=u
      lines[index]=cleanLine({...lines[index],...change})
    }
    if(patch.removeLines){
      const drop=new Set(patch.removeLines)
      if([...drop].some(i=>!Number.isInteger(i)||!lines[i]))fail('Unknown ingredient line index.')
      lines=lines.filter((_,i)=>!drop.has(i))
    }
    for(const a of patch.addLines||[])lines.push(cleanLine(a))
    x.adjustments=lines
    x.estimated=true
  }
  if(dish.customized(x)||lineEdit){
    try{dish.compose(x)}catch(e){fail(e.message)}
  }
  if(!x.adjustments?.length)delete x.adjustments
  const problem=dish.problem(x)
  if(problem)fail(problem+'.')
  return dish.normalize(x)
}
// Copy entries to other dates or meals with fresh ids, like Copy in the app.
function copyEntries(log,ids,{dates,meal},request,now=Date.now()){
  const prefix=requestPrefix(request)
  const sources=ids.map(id=>log.find(x=>x.id===id)||fail('Entry not found: '+id))
  if(!Array.isArray(dates)||!dates.length||dates.length>31)fail('Choose between 1 and 31 target dates.')
  const out=[]
  let i=0
  for(const d of dates)for(const src of sources){
    const y=copy(src)
    delete y.loggedMinute
    y.id=prefix+(i++);y.t=now;y.d=d
    if(meal)y.m=meal
    if(y.planned)delete y.planned
    const problem=dish.problem(y)
    if(problem)fail(problem+'.')
    out.push(y)
  }
  const prior=log.filter(x=>x.id.startsWith(prefix))
  if(prior.length){
    if(prior.length!==out.length||out.some((x,j)=>comparable(x)!==comparable(prior[j])))fail('Request ID already used with different data.')
    return {ids:prior.map(x=>x.id),alreadyAdded:true,entries:prior}
  }
  log.push(...out)
  return {ids:out.map(x=>x.id),alreadyAdded:false,entries:out}
}
module.exports={EntryError,buildEntry,addBatch,patchEntry,copyEntries,requestPrefix,cleanLine}

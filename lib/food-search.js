// Server-side food search that runs the app's own search and ranking code
// (dist/search.js menuSearch, dist/foodindex.js, dist/database.js usdaFood and
// foodAmount, dist/extras.js double protein) over the app's data files in a vm
// sandbox. Parsed data is cached at module scope for warm invocations.
'use strict'
const fs=require('node:fs')
const path=require('node:path')
const vm=require('node:vm')

const dist=path.join(__dirname,'..','dist')
const SCRIPTS=['menus.js','proteins.js','extras.js','foodwords.js','search.js','foodindex.js','database.js']
const DATA={'foods.json':'generic','branded.json':'brand'}
let ctx=null,index=null,loading=null

function sandbox(){
  if(ctx)return ctx
  const read=f=>fs.readFileSync(path.join(dist,f),'utf8')
  const fmt=n=>n==null?'':Math.round(n).toLocaleString('en-US')
  const exact=n=>String(+(+n).toFixed(2))
  ctx=vm.createContext({
    console,setTimeout,clearTimeout,Promise,
    keys:['c','p','h','f'],labels:['Calories','Protein','Carbs','Fat'],fmt,exact,
    esc:s=>String(s),B:()=>'',icon:()=>'',S:{},
    // foodindex.js loads its files with fetch; serve them from the bundle.
    fetch:async file=>({ok:file in DATA,json:async()=>JSON.parse(read(file))})
  })
  for(const f of SCRIPTS)vm.runInContext(read(f),ctx,{filename:'dist/'+f})
  // Expose the script-scoped bindings this module uses.
  vm.runInContext('globalThis.__ratio={menuSearch,catalog,extraRequest,requestedProtein,portion,mainProtein,available,foodAmount,usdaFood,measureText,keywords,normalize,foodIndex,byWeight}',ctx)
  return ctx
}
// Resolves once both data files are indexed. Later queries answer synchronously
// because foodIndex() runs its search inline once ready.
let sink=null
function ready(){
  if(index)return Promise.resolve(index)
  if(loading)return loading
  const api=sandbox().__ratio
  loading=new Promise(resolve=>{
    const query=api.foodIndex(r=>{if(sink)sink(r);if(r.ready===2&&!index){index=query;resolve(index)}})
    query({seq:0,q:'egg',limit:1,relatedQuery:''})
  })
  return loading
}
function round(n){return n==null?null:+n.toFixed(4)}
function provenance(x){
  if(x.archive)return 'Archive estimate'
  if(x.maker)return 'Label (USDA branded)'
  if(x.fdc)return 'USDA'
  if(x.brand)return 'Official menu'
  return 'Ratio'
}
// A base candidate: per-serving nutrition, servings, measures and a ready base for log_food.
function menuCandidate(x,api){
  const out={kind:'menu',provenance:provenance(x),name:x.n,brand:x.brand,title:x.title,category:x.category,
    per:{c:x.c,p:x.p,h:x.h??null,f:x.f??null},servings:x.s||1,unit:x.u||'serving',measures:[[x.u||'serving',null]],src:x.src||null,
    entry:{n:x.n,c:x.c,p:x.p,h:x.h??null,f:x.f??null,s:1,u:x.u||'serving',brand:x.brand,title:x.title,...(x.archive?{archive:true}:{}),...(x.src?{src:x.src}:{})}}
  const extraId=x.request?api.requestedProtein(x,x.request):''
  if(extraId){
    const ref=api.portion(extraId)
    if(ref){
      const grams=parseFloat(ref.unit)
      const extra={...JSON.parse(JSON.stringify(ref)),grams,unit:grams+' g'}
      for(const k of ['c','p','h','f'])extra[k]=+(ref.per100?ref.per100[k]*grams/100:ref[k]*grams/parseFloat(ref.unit)).toFixed(2)
      out.extra=extra
      out.entry.extra=extra
      out.note='Double '+x.request+' adds one estimated '+ref.name+' portion ('+extra.unit+') once per serving, like the app.'
    }
  }
  return out
}
function dbCandidate(x){
  return {kind:x.maker?'branded':'usda',provenance:provenance(x),name:x.n,fdc:x.fdc,maker:x.maker||null,
    per:{c:x.c,p:x.p,h:x.h,f:x.f},servings:x.s,unit:x.u,measures:x.measures,measure:x.measure,src:x.src,
    entry:{n:x.n,c:x.c,p:x.p,h:x.h,f:x.f,s:x.s,u:x.u,fdc:x.fdc,...(x.maker?{maker:x.maker}:{}),um:[x.measures[x.measure][0],x.measures[x.measure][1]]}}
}
// Ingredient line snapshot (same shape as builder.js ingredientSnapshot).
function lineFrom(c){
  const e=c.entry
  const line={s:e.s||1,n:e.n,u:e.u||'serving',source:c.provenance.startsWith('USDA')?'Official':c.provenance.startsWith('Label')?'Label':c.kind==='menu'?(e.archive?'Estimate':'Official'):'Edited'}
  for(const k of ['c','p','h','f'])line[k]=e[k]??null
  if(c.fdc){line.fdc=c.fdc;line.src=c.src;line.measures=c.measures;line.measure=c.measure}
  if(c.maker)line.maker=c.maker
  return line
}

function runIndex(text,limit,filter){
  let reply=null
  sink=r=>{reply=r}
  try{index({seq:1,q:text,limit,filter,relatedQuery:'',relatedLimit:0})}finally{sink=null}
  return reply
}

async function search(phrase,{limit=5}={}){
  if(typeof phrase!=='string'||!phrase.trim()||phrase.length>300)throw new RangeError('Describe the food in 1 to 300 characters.')
  await ready()
  const api=ctx.__ratio
  const text=phrase.trim().replace(/\s+/g,' ')
  // "X with Y and Z", "X + Y", "X no Y": additions and omissions, like customOrder() in builder.js.
  const parts=text.split(/\s+(?:with|\+|add|plus)\s+|\s*,\s*/i)
  let head=parts.shift()
  const omissions=[],additions=[]
  const pull=s=>s.replace(/^(?:and\s+)?(?:extra\s+)?/i,'').trim()
  const headOmit=head.match(/^(.+?)\s+(?:no|without|hold the|hold|minus)\s+(.+)$/i)
  if(headOmit){head=headOmit[1];omissions.push(...headOmit[2].split(/\s+and\s+/))}
  for(const p of parts){
    const m=p.match(/^(?:no|without|hold the|hold|minus)\s+(.+)$/i)
    for(const piece of (m?m[1]:p).split(/\s+and\s+/).map(pull).filter(Boolean))(m?omissions:additions).push(piece)
  }
  const base=resolve(head,limit,api)
  const addOne=t=>{const r=resolve(t,3,api,true);return {text:t,candidates:r.candidates.map(c=>({...c,line:lineFrom(c)}))}}
  return {query:text,base,additions:additions.map(addOne),omissions:omissions.map(addOne),
    notes:['Nutrition per serving (per selected measure for lines). Menu items are restaurant data; archive items and extra portions are estimates.','Pick a base candidate and pass its entry to log_food with chosen additions[] and omissions[] lines.']}
}
function resolve(text,limit,api,ingredient=false){
  const amount=api.foodAmount(text)
  const menu=ingredient&&/^\d/.test(text)?{all:[]}:api.menuSearch(amount.text)
  // Same order as find() in search.js: direct restaurant matches first when the
  // menu search has priority, otherwise database results before menu items.
  const menus=(menu.all||[]).slice(0,limit).map(x=>menuCandidate(x,api))
  const foods=[]
  const request=api.extraRequest(amount.text)
  const reply=runIndex(request.base||amount.text,limit,'')
  for(const r of reply?.rows||[]){
    const x=api.usdaFood(r,amount)
    if(x.c!=null&&x.p!=null)foods.push(dbCandidate(x))
  }
  const candidates=(menu.priority?[...menus,...foods]:[...foods,...menus]).slice(0,limit)
  for(const c of candidates)for(const k of ['c','p','h','f'])c.per[k]=round(c.per[k])
  return {text,amount:amount.n?{quantity:amount.n,unit:amount.unit||null}:null,priority:!!menu.priority,corrections:menu.corrections||[],candidates}
}
function count(){let n=0;sink=r=>{n=r.count};try{index({seq:1,q:'',limit:0})}finally{sink=null}return n}
module.exports={search,ready,lineFrom,count}

// Shared entry contract for the app, the cloud diary, the owner CLI and the MCP server.
// An entry stores nutrition per serving (c, p, h, f) and servings s. A customized dish
// also keeps its original portion in base, an optional extra protein portion and signed
// ingredient lines in adjustments[]. The outer totals include those changes exactly once.
// The math mirrors withExtra() in extras.js and adjustedDish() in builder.js.
;(function(root,factory){
  const api=factory()
  if(typeof module==='object'&&module.exports)module.exports=api
  else root.ratioDish=api
})(this,function(){
  const KEYS=['c','p','h','f']
  const MEALS=['Breakfast','Lunch','Dinner','Snacks']
  const FLAT=['id','t','d','m','n','c','p','h','f','s','src','u','estimated','edited','planned']
  const RICH=['loggedMinute','fdc','um','brand','title','maker','archive','base','extra','adjustments','sourceValues','parts']
  const FIELDS=new Set([...FLAT,...RICH])
  const LINE=new Set(['n','s','u','source','c','p','h','f','omit','once','fdc','src','maker','measure','measures'])
  const LIMITS={lines:50,parts:60,measures:64,entryBytes:65536}
  const clean=s=>typeof s==='string'&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s)
  const text=(s,max)=>clean(s)&&s.length<=max
  const macro=n=>n===null||Number.isFinite(n)&&n>=0&&n<=1e6
  const count=n=>Number.isFinite(n)&&n>0&&n<=10000
  const plain=o=>!!o&&typeof o==='object'&&!Array.isArray(o)

  function byWeight(y){return !!y.fdc||/^(Grams|Ounces|100 g\b)|^\d+(\.\d+)? ?(g|oz)\b/.test(y.u||'')}
  const customized=x=>!!(x.base&&(x.extra||x.adjustments?.length))

  // Totals per serving from base, extra and lines. Throws RangeError when an
  // omission removes more than the original dish holds.
  function totals(x){
    const base=x.base,s=x.s,out={}
    for(const k of KEYS){
      let v=base[k]==null?null:base[k]
      if(x.extra&&v!=null)v+=x.extra[k]/(byWeight(x)&&s?s:1)
      const lines=x.adjustments||[]
      if(lines.length){
        let minus=0,plus=0,unknown=false
        for(const a of lines){
          if(a[k]==null){unknown=true;continue}
          const value=a[k]*a.s/(a.once&&s?s:1)
          if(a.omit)minus+=value
          else plus+=value
        }
        if(base[k]!=null&&minus>base[k]+1e-7)throw new RangeError('Removed '+({c:'calories',p:'protein',h:'carbs',f:'fat'})[k]+' exceed the original dish. Reduce the portion.')
        v=unknown||v==null?null:Math.max(0,v+plus-minus)
      }
      if(v!=null&&!Number.isFinite(v))v=null
      out[k]=v
    }
    return out
  }
  const close=(a,b)=>a===b||a!=null&&b!=null&&Math.abs(a-b)<=1e-6*Math.max(1,Math.abs(b))
  // True when stored totals match base plus adjustments (always true for flat entries).
  function consistent(x){
    if(!customized(x))return true
    try{const t=totals(x);return KEYS.every(k=>close(x[k],t[k]))}catch{return false}
  }
  // Name and totals for a dish built outside the app (CLI, MCP).
  function compose(x){
    if(!customized(x)){
      if(x.base&&!x.extra&&!x.adjustments?.length){for(const k of KEYS)x[k]=x.base[k];x.n=x.base.n;delete x.base;delete x.adjustments}
      return x
    }
    Object.assign(x,totals(x))
    x.n=x.base.n+(x.extra?' + '+x.extra.name:'')+(x.adjustments||[]).map(a=>(a.omit?' − ':' + ')+a.n).join('')
    if(!x.adjustments?.length)delete x.adjustments
    return x
  }

  function macros(o,required=[]){
    return KEYS.every(k=>(k in o||!required.includes(k))&&(o[k]===undefined||macro(o[k])))&&required.every(k=>Number.isFinite(o[k]))
  }
  function scalar(v){return v===null||typeof v==='boolean'||Number.isFinite(v)&&Math.abs(v)<=1e7||text(v,2048)}
  function line(a){
    if(!plain(a)||Object.keys(a).some(k=>!LINE.has(k)))return 'Unsupported ingredient field'
    if(!text(a.n,500)||!a.n.trim())return 'Ingredient name required'
    if(!count(a.s))return 'Invalid ingredient amount'
    if(!macros(a)||KEYS.some(k=>a[k]===undefined))return 'Ingredient nutrition must be numbers or null'
    for(const k of ['omit','once'])if(k in a&&typeof a[k]!=='boolean')return 'Invalid ingredient flag'
    if('u' in a&&!text(a.u,250)||'source' in a&&!text(a.source,64)||'src' in a&&!text(a.src,2048)||'maker' in a&&!text(a.maker,250))return 'Invalid ingredient label'
    if('fdc' in a&&!(Number.isSafeInteger(a.fdc)&&a.fdc>0))return 'Invalid ingredient record'
    if('measures' in a){
      if(!Array.isArray(a.measures)||!a.measures.length||a.measures.length>LIMITS.measures||!a.measures.every(m=>Array.isArray(m)&&m.length===2&&text(m[0],250)&&count(m[1])))return 'Invalid ingredient measures'
      if(!(Number.isSafeInteger(a.measure??0)&&(a.measure??0)>=0&&(a.measure??0)<a.measures.length))return 'Invalid ingredient measure'
    }else if('measure' in a)return 'Measure without measures'
    return ''
  }
  // Returns an error message, or '' for a valid wire entry. Bounded and strict.
  function problem(x){
    if(!plain(x))return 'Entry must be an object'
    const extraKey=Object.keys(x).find(k=>!FIELDS.has(k))
    if(extraKey)return 'Unsupported field '+extraKey
    if(typeof x.id!=='string'||!/^e[A-Za-z0-9_-]{1,127}$/.test(x.id))return 'Invalid id'
    if(!Number.isSafeInteger(x.t)||x.t<0||x.t>8640000000000000)return 'Invalid time'
    if(typeof x.d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x.d)||!Number.isFinite(Date.parse(x.d))||new Date(x.d).toISOString().slice(0,10)!==x.d)return 'Invalid date'
    if(!MEALS.includes(x.m))return 'Invalid meal'
    if(!text(x.n,2000)||!x.n.trim())return 'Name required'
    if(!Number.isFinite(x.c)||!Number.isFinite(x.p)||!macros(x,['c','p'])||!(x.h===null||Number.isFinite(x.h)&&macro(x.h))||!(x.f===null||Number.isFinite(x.f)&&macro(x.f)))return 'Invalid nutrition'
    if(!count(x.s))return 'Invalid servings'
    if('src' in x&&!text(x.src,2048)||'u' in x&&!text(x.u,250))return 'Invalid source or unit'
    for(const k of ['estimated','edited','planned','archive'])if(k in x&&typeof x[k]!=='boolean')return 'Flags must be boolean'
    for(const k of ['brand','title','maker'])if(k in x&&!text(x[k],250))return 'Invalid '+k
    if('loggedMinute' in x&&!(Number.isInteger(x.loggedMinute)&&x.loggedMinute>=0&&x.loggedMinute<1440))return 'Invalid logged minute'
    if('fdc' in x&&!(Number.isSafeInteger(x.fdc)&&x.fdc>0))return 'Invalid fdc'
    if('um' in x&&!(Array.isArray(x.um)&&x.um.length===2&&text(x.um[0],250)&&count(x.um[1])))return 'Invalid measure'
    if('sourceValues' in x&&!(plain(x.sourceValues)&&Object.keys(x.sourceValues).every(k=>KEYS.includes(k))&&macros(x.sourceValues)))return 'Invalid source values'
    if('parts' in x&&!(Array.isArray(x.parts)&&x.parts.length<=LIMITS.parts&&x.parts.every(p=>Array.isArray(p)&&p.length===2&&Number.isSafeInteger(p[0])&&p[0]>0&&Number.isFinite(p[1])&&p[1]>0&&p[1]<=10000)))return 'Invalid recipe parts'
    if('base' in x){
      const b=x.base
      if(!plain(b)||Object.keys(b).some(k=>k!=='n'&&!KEYS.includes(k))||!text(b.n,2000)||!b.n.trim()||!macros(b)||KEYS.some(k=>b[k]===undefined))return 'Invalid base'
    }
    if('extra' in x){
      const e=x.extra
      if(!plain(e)||!x.base||!text(e.name,250)||!e.name.trim()||!macros(e)||KEYS.some(k=>e[k]===undefined))return 'Invalid extra'
      if(Object.keys(e).length>24||Object.entries(e).some(([k,v])=>!/^[A-Za-z0-9_]{1,32}$/.test(k)||(k==='per100'?!(plain(v)&&Object.keys(v).every(j=>KEYS.includes(j))&&macros(v)):!scalar(v))))return 'Invalid extra'
    }
    if('adjustments' in x){
      if(!Array.isArray(x.adjustments)||x.adjustments.length>LIMITS.lines||!x.base)return 'Invalid adjustments'
      for(const a of x.adjustments){const e=line(a);if(e)return e}
    }
    if(customized(x)){
      try{totals(x)}catch(e){return e.message}
      if(!consistent(x))return 'Totals do not match base plus adjustments'
    }
    if(JSON.stringify(x).length>LIMITS.entryBytes)return 'Entry too large'
    return ''
  }
  // The server keeps the recomputed totals, so every stored dish is exactly base plus lines.
  function normalize(x){
    const y=JSON.parse(JSON.stringify(x))
    if(customized(y))Object.assign(y,totals(y))
    return y
  }
  // Wire copy of a local entry. Unknown local fields stay on the device. A rich
  // entry whose totals no longer match its lines (older math) travels flat.
  function wire(x){
    const y={id:x.id,t:x.t||0,d:x.d,m:x.m,n:x.n,c:x.c,p:x.p,h:x.h??null,f:x.f??null,s:x.s??1}
    for(const k of ['u','src','brand','title','maker'])if(typeof x[k]==='string'&&x[k])y[k]=x[k]
    for(const k of ['estimated','edited','planned','archive'])if(x[k])y[k]=true
    if(Number.isInteger(x.loggedMinute))y.loggedMinute=x.loggedMinute
    if(x.fdc)y.fdc=x.fdc
    if(x.um)y.um=x.um
    else if(x.fdc&&Array.isArray(x.measures)&&x.measures[x.measure??0])y.um=[x.measures[x.measure??0][0],x.measures[x.measure??0][1]]
    for(const k of ['sourceValues','parts','base','extra'])if(x[k]!=null)y[k]=JSON.parse(JSON.stringify(x[k]))
    if(x.adjustments?.length)y.adjustments=JSON.parse(JSON.stringify(x.adjustments))
    if(y.extra?.per100==null)delete y.extra?.per100
    if(problem(y)){
      for(const k of RICH)if(k!=='loggedMinute')delete y[k]
      if(x.extra||x.adjustments?.length||x.archive)y.estimated=true
      if(x.archive)y.archive=true
    }
    return y
  }
  return {KEYS,MEALS,FLAT,RICH,LIMITS,byWeight,customized,totals,consistent,compose,problem,normalize,wire}
})

// Ratio MCP server: Streamable HTTP transport (JSON responses, no SSE stream),
// JSON-RPC 2.0, tools over the private cloud diary. Entries are written with
// lib/diary-ops.js and dist/dish.js, the same contract and math as the app.
'use strict'
const {readForWrite}=require('./blob-record')
const dish=require('../dist/dish.js')
const ops=require('./diary-ops.js')
const {goalsFor,logProblem}=require('./cloud-diary.js')
const {verifyBearer,baseUrl}=require('./oauth.js')

const DIARY_PATH='diary/personal-v1.json'
const VERSIONS=['2025-11-25','2025-06-18','2025-03-26','2024-11-05']
const SERVER={name:'ratio',title:'Ratio food diary',version:'1.0.0'}
const MEALS=dish.MEALS
const DATE={type:'string',pattern:'^\\d{4}-\\d{2}-\\d{2}$',description:"Diary date YYYY-MM-DD in the user's local time zone"}
const MEAL={type:'string',enum:MEALS}
const MACROS={c:{type:['number','null'],description:'kcal'},p:{type:['number','null'],description:'protein g'},h:{type:['number','null'],description:'carbs g, null if unknown'},f:{type:['number','null'],description:'fat g, null if unknown'}}
const LINE={type:'object',description:'Ingredient line. Use a `line` from search_food or enter values. Nutrition is per measure unit u; s is the quantity of that unit.',
  properties:{n:{type:'string'},s:{type:'number',exclusiveMinimum:0},u:{type:'string'},...MACROS,once:{type:'boolean',description:'Count once for the whole order instead of per serving (default: per serving, or once for by-weight bases)'},
    source:{type:'string'},fdc:{type:'integer'},src:{type:'string'},maker:{type:'string'},measure:{type:'integer'},measures:{type:'array'}},required:['n','c','p']}

const tools=[
  {name:'search_food',title:'Search foods',description:'Search Ratio\'s own food data (restaurant menus, USDA and branded labels) with the app\'s search and ranking. Understands "sweetgreen crispy rice bowl double chicken", "wrap with sour cream", "burrito no rice" and counts like "2 eggs". Returns base candidates with provenance, servings and measures, plus addition/omission candidates as ready-made ingredient lines. Nothing is logged.',
    inputSchema:{type:'object',properties:{query:{type:'string',minLength:1,maxLength:300},limit:{type:'integer',minimum:1,maximum:10}},required:['query']},
    annotations:{readOnlyHint:true,openWorldHint:false}},
  {name:'log_food',title:'Log food',description:'Add one food to the diary. Pass a base (normally the `entry` of a search_food candidate, or your own name and per-serving nutrition), optional extra protein (`extra` from a candidate), additions and omissions as ingredient lines, servings, meal and date. Totals are computed with the app\'s math and the entry opens in the app with editable lines. request_id makes retries safe: reuse it when retrying the same request, use a new one for a new food. Show the user what will be logged before calling.',
    inputSchema:{type:'object',properties:{request_id:{type:'string',pattern:'^[A-Za-z0-9._:-]{1,128}$'},date:DATE,meal:MEAL,servings:{type:'number',exclusiveMinimum:0,maximum:10000},
      base:{type:'object',description:'Base food per serving: n, c, p, h, f, u and optional source fields (src, brand, title, fdc, um, maker, archive) as returned by search_food.',properties:{n:{type:'string'},...MACROS,u:{type:'string'}},required:['n','c','p']},
      extra:{type:['object','null'],description:'Extra protein portion from a search_food candidate (double chicken).'},
      additions:{type:'array',items:LINE,maxItems:25},omissions:{type:'array',items:LINE,maxItems:25,description:'Estimated amounts left off; cannot exceed the base nutrients.'}},
      required:['request_id','date','meal','base']},
    annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:true,openWorldHint:false}},
  {name:'get_day',title:'Get a diary day',description:'Entries for a date (with ids, servings, ingredient lines and sources), day totals, CTP (calories per gram of protein, lower is better) and progress against that day\'s goals.',
    inputSchema:{type:'object',properties:{date:DATE},required:['date']},annotations:{readOnlyHint:true,openWorldHint:false}},
  {name:'edit_entry',title:'Edit an entry',description:'Change an existing entry: servings, meal, date, name, base nutrition, flat nutrition (only for entries without lines), add/remove/update ingredient lines, or remove the extra protein. Changes the user\'s diary; confirm the change with the user first.',
    inputSchema:{type:'object',properties:{id:{type:'string'},servings:{type:'number',exclusiveMinimum:0},meal:MEAL,date:DATE,name:{type:'string'},
      base:{type:'object',properties:{n:{type:'string'},...MACROS}},nutrition:{type:'object',properties:MACROS,description:'Per-serving totals for a plain entry'},
      add_additions:{type:'array',items:LINE},add_omissions:{type:'array',items:LINE},remove_lines:{type:'array',items:{type:'integer'},description:'Indexes from get_day lines'},
      update_lines:{type:'array',items:{type:'object',properties:{index:{type:'integer'},s:{type:'number'},once:{type:'boolean'}},required:['index']}},remove_extra:{type:'boolean'}},required:['id']},
    annotations:{readOnlyHint:false,destructiveHint:true,idempotentHint:false,openWorldHint:false}},
  {name:'delete_entry',title:'Delete an entry',description:'Permanently delete one diary entry by id. Destructive: ask the user to confirm first.',
    inputSchema:{type:'object',properties:{id:{type:'string'}},required:['id']},annotations:{readOnlyHint:false,destructiveHint:true,idempotentHint:true,openWorldHint:false}},
  {name:'copy_entries',title:'Copy entries',description:'Bulk copy: duplicate entries to one or more dates (up to 31), optionally into another meal, like Copy in the app. Writes many entries at once; confirm the entries and dates with the user first. request_id makes retries safe.',
    inputSchema:{type:'object',properties:{request_id:{type:'string',pattern:'^[A-Za-z0-9._:-]{1,128}$'},ids:{type:'array',items:{type:'string'},minItems:1,maxItems:50},dates:{type:'array',items:DATE,minItems:1,maxItems:31},meal:MEAL},required:['request_id','ids','dates']},
    annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:true,openWorldHint:false}},
  {name:'get_goals',title:'Get goals',description:'Effective goals for a date (protein g, calorie target or Cut target, CTP color cutoffs, day type), as last synced from the app.',
    inputSchema:{type:'object',properties:{date:DATE},required:['date']},annotations:{readOnlyHint:true,openWorldHint:false}}
]

class ToolError extends Error {}
const fail=m=>{throw new ToolError(m)}
const r1=n=>n==null?null:Math.round(n*10)/10

async function load(blob){
  const record=await readForWrite(blob,DIARY_PATH)
  if(record&&(!record.blob?.etag||record.statusCode!==200))fail('Diary storage unavailable.')
  const state=record?await new Response(record.stream).json():{version:0,log:[]}
  return {record,state}
}
// Diary writes use compare-and-set like the app's sync; retry on a concurrent write.
async function mutate(blob,fn){
  for(let i=0;i<4;i++){
    const {record,state}=await load(blob)
    const out=fn(state)
    if(out?.unchanged)return out
    const problem=logProblem(state.log)
    if(problem)fail(problem)
    state.log=state.log.map(dish.normalize)
    state.version=(state.version||0)+1
    try{
      await blob.put(DIARY_PATH,JSON.stringify(state),{access:'private',addRandomSuffix:false,contentType:'application/json',
        ...(record?{ifMatch:record.blob.etag}:{allowOverwrite:false})})
      return {...out,version:state.version}
    }catch(e){
      const conflict=(blob.BlobPreconditionFailedError&&e instanceof blob.BlobPreconditionFailedError)||/already exists|precondition/i.test(e?.message||'')
      if(!conflict)throw e
    }
  }
  fail('The diary is busy. Try again.')
}
const guard=fn=>{try{return fn()}catch(e){if(e instanceof ops.EntryError)fail(e.message);throw e}}
const dateOk=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d

function describe(x){
  const y={id:x.id,date:x.d,meal:x.m,name:x.n,servings:x.s,unit:x.u||'serving',per_serving:{c:x.c,p:x.p,h:x.h,f:x.f},
    total:{kcal:r1(x.c*x.s),protein:r1(x.p*x.s),carbs:x.h==null?null:r1(x.h*x.s),fat:x.f==null?null:r1(x.f*x.s)},
    ctp:x.p>0?r1(x.c/x.p):null}
  if(x.base)y.base=x.base
  if(x.extra)y.extra={name:x.extra.name,unit:x.extra.unit,c:x.extra.c,p:x.extra.p}
  if(x.adjustments)y.lines=x.adjustments.map((a,i)=>({index:i,kind:a.omit?'omission':'addition',name:a.n,quantity:a.s,unit:a.u,per:a.once?'order':'serving',c:a.c,p:a.p,h:a.h,f:a.f,source:a.source||null}))
  const source=x.archive?'Archive estimate':x.edited?'Edited':x.adjustments||x.extra||x.estimated?'Estimate':x.maker?'Label':x.fdc||x.brand?'Official':'Manual'
  y.source=source
  if(x.planned)y.planned=true
  return y
}
function day(state,d){
  const entries=state.log.filter(x=>x.d===d)
  const sum=k=>entries.some(x=>x[k]==null)?null:entries.reduce((a,x)=>a+x[k]*x.s,0)
  const kcal=sum('c'),protein=sum('p')
  const g=goalsFor(state.goals,d)
  const ctp=protein>0?kcal/protein:null
  const tone=ctp==null?null:ctp<=g.low?'green':ctp<=g.high?'yellow':'red'
  return {date:d,entries:entries.map(describe),meals:Object.fromEntries(MEALS.map(m=>[m,entries.filter(x=>x.m===m).length])),
    totals:{kcal:r1(kcal),protein:r1(protein),carbs:r1(sum('h')),fat:r1(sum('f'))},
    ctp:ctp==null?null:r1(ctp),ctp_tone:tone,
    goals:{...g,protein_remaining:r1(Math.max(0,g.goal-(protein||0))),kcal_remaining:g.cal==null?null:r1(g.cal-(kcal||0)),goals_synced:!!state.goals},
    note:'Daily CTP is total calories divided by total protein, never an average of items.'}
}

function lineInput(a,omit,byWeight){
  if(!a||typeof a!=='object')fail('Each line must be an object.')
  return {...a,omit:omit||undefined,once:a.once??byWeight}
}
const BASE_FIELDS=['n','c','p','h','f','u','src','brand','title','fdc','um','maker','archive']
async function call(name,args,blob){
  args=args||{}
  if(name==='search_food'){
    const search=require('./food-search.js')
    try{return await search.search(args.query,{limit:Math.min(10,args.limit||5)})}catch(e){if(e instanceof RangeError)fail(e.message);throw e}
  }
  if(name==='get_day'||name==='get_goals'){
    if(!dateOk(args.date))fail('date must be YYYY-MM-DD.')
    const {state}=await load(blob)
    if(name==='get_day')return day(state,args.date)
    return {date:args.date,...goalsFor(state.goals,args.date),synced:!!state.goals,note:state.goals?'From the app, as of its last sync.':'Defaults: the app has not synced goals yet (open Ratio with Cloud diary connected).'}
  }
  if(name==='log_food'){
    if(!dateOk(args.date))fail('date must be YYYY-MM-DD.')
    const b=args.base
    if(!b||typeof b!=='object')fail('base is required.')
    const base=Object.fromEntries(BASE_FIELDS.filter(k=>b[k]!=null).map(k=>[k,b[k]]))
    const weight=dish.byWeight(base)
    const lines=[...(args.additions||[]).map(a=>lineInput(a,false,weight)),...(args.omissions||[]).map(a=>lineInput(a,true,weight))]
    const input={...base,d:args.date,m:args.meal,s:args.servings??b.s??1}
    if(args.extra!==null&&(args.extra||b.extra))input.extra=args.extra||b.extra
    if(lines.length)input.adjustments=lines
    const out=await mutate(blob,state=>{
      const r=guard(()=>ops.addBatch(state.log,[input],args.request_id))
      return r.alreadyAdded?{unchanged:true,...r}:r
    })
    return {logged:!out.alreadyAdded,already_logged:!!out.alreadyAdded,entry:describe(out.entries[0]),day_after:await call('get_day',{date:args.date},blob)}
  }
  if(name==='edit_entry'){
    const patch={}
    if(args.servings!=null)patch.s=args.servings
    if(args.meal)patch.m=args.meal
    if(args.date){if(!dateOk(args.date))fail('date must be YYYY-MM-DD.');patch.d=args.date}
    if(args.name)patch.n=args.name
    if(args.base)patch.base=args.base
    if(args.nutrition)Object.assign(patch,Object.fromEntries(Object.entries(args.nutrition).filter(([k])=>dish.KEYS.includes(k))))
    if(args.remove_extra)patch.extra=null
    if(args.remove_lines?.length)patch.removeLines=args.remove_lines
    if(args.update_lines?.length)patch.updateLines=args.update_lines
    const out=await mutate(blob,state=>{
      const i=state.log.findIndex(x=>x.id===args.id)
      if(i<0)fail('Entry not found: '+args.id)
      const weight=dish.byWeight(state.log[i])
      const add=[...(args.add_additions||[]).map(a=>lineInput(a,false,weight)),...(args.add_omissions||[]).map(a=>lineInput(a,true,weight))]
      if(add.length)patch.addLines=add
      state.log[i]=guard(()=>ops.patchEntry(state.log[i],patch))
      return {entry:state.log[i]}
    })
    return {updated:true,entry:describe(out.entry)}
  }
  if(name==='delete_entry'){
    const out=await mutate(blob,state=>{
      const i=state.log.findIndex(x=>x.id===args.id)
      if(i<0)return {unchanged:true,missing:true}
      const [gone]=state.log.splice(i,1)
      return {gone}
    })
    return out.missing?{deleted:false,note:'No entry with that id (already deleted?).'}:{deleted:true,entry:describe(out.gone)}
  }
  if(name==='copy_entries'){
    if(!Array.isArray(args.dates)||!args.dates.every(dateOk))fail('dates must be YYYY-MM-DD.')
    const out=await mutate(blob,state=>{
      const r=guard(()=>ops.copyEntries(state.log,args.ids||[],{dates:args.dates,meal:args.meal},args.request_id))
      return r.alreadyAdded?{unchanged:true,...r}:r
    })
    return {copied:out.entries.length,already_copied:!!out.alreadyAdded,entries:out.entries.map(describe)}
  }
  fail('Unknown tool: '+name)
}

function mcpEndpoint(blob,env){
  return async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    const base=baseUrl(req,env)
    const challenge='Bearer resource_metadata="'+base+'/.well-known/oauth-protected-resource", scope="diary"'
    if(req.method==='OPTIONS'){
      res.setHeader('Access-Control-Allow-Origin','*')
      res.setHeader('Access-Control-Allow-Headers','authorization, content-type, mcp-protocol-version, mcp-session-id')
      res.setHeader('Access-Control-Allow-Methods','POST, GET, DELETE, OPTIONS')
      return res.status(204).end()
    }
    // Browsers on other origins could otherwise drive a DNS-rebinding attack.
    const origin=req.headers.origin
    if(origin&&!/^https:\/\/(claude\.ai|claude\.com|[a-z0-9-]+\.claude\.ai|ratioapp-lemon\.vercel\.app)$/.test(origin)&&!/^http:\/\/localhost(:\d+)?$/.test(origin))return res.status(403).json({error:'forbidden origin'})
    if(!env.BLOB_READ_WRITE_TOKEN||!/^[a-f0-9]{64}$/.test(env.RATIO_OWNER_KEY||''))return res.status(503).json({error:'not configured'})
    let who=null
    try{who=await verifyBearer(req,blob,env)}catch{return res.status(503).json({error:'storage unavailable'})}
    if(!who){res.setHeader('WWW-Authenticate',challenge);return res.status(401).json({error:'invalid_token'})}
    if(req.method==='GET'||req.method==='DELETE'){res.setHeader('Allow','POST');return res.status(405).end()}
    if(req.method!=='POST')return res.status(405).end()
    let msg=req.body
    if(typeof msg==='string')try{msg=JSON.parse(msg)}catch{return res.status(400).json({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}})}
    const batch=Array.isArray(msg)
    const list=batch?msg:[msg]
    const replies=[]
    for(const m of list){
      if(!m||m.jsonrpc!=='2.0'||typeof m.method!=='string'){if(m&&'id' in m&&!('method' in m))continue;replies.push({jsonrpc:'2.0',id:m?.id??null,error:{code:-32600,message:'Invalid Request'}});continue}
      const notification=!('id' in m)
      const reply=r=>{if(!notification)replies.push({jsonrpc:'2.0',id:m.id,...r})}
      try{
        if(m.method==='initialize'){
          const asked=m.params?.protocolVersion
          reply({result:{protocolVersion:VERSIONS.includes(asked)?asked:VERSIONS[0],capabilities:{tools:{listChanged:false}},serverInfo:SERVER,
            instructions:'Ratio is a food diary that tracks CTP (calories per gram of protein; lower is better). Use search_food to find foods, then log_food with the chosen candidate entry and any additions or omissions. Dates are the user\'s local dates. Confirm before editing, deleting or copying entries.'}})
        }else if(m.method==='ping')reply({result:{}})
        else if(m.method.startsWith('notifications/'))continue
        else if(m.method==='tools/list')reply({result:{tools}})
        else if(m.method==='tools/call'){
          const name=m.params?.name
          if(!tools.some(t=>t.name===name)){reply({error:{code:-32602,message:'Unknown tool: '+name}});continue}
          try{
            const value=await call(name,m.params.arguments,blob)
            reply({result:{content:[{type:'text',text:JSON.stringify(value)}],structuredContent:value,isError:false}})
          }catch(e){
            if(!(e instanceof ToolError))throw e
            reply({result:{content:[{type:'text',text:e.message}],isError:true}})
          }
        }else if(m.method==='resources/list')reply({result:{resources:[]}})
        else if(m.method==='prompts/list')reply({result:{prompts:[]}})
        else reply({error:{code:-32601,message:'Method not found'}})
      }catch(e){
        reply({error:{code:-32603,message:'Internal error'}})
      }
    }
    if(!replies.length)return res.status(202).end()
    res.setHeader('Content-Type','application/json')
    return res.status(200).json(batch?replies:replies[0])
  }
}
module.exports={mcpEndpoint,tools,call}

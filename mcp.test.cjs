// MCP connector: OAuth 2.1 (discovery, DCR, PKCE, rotation, revocation), tools and
// round-trips with the app's data model. In-memory Blob, fake owner key.
const test=require('node:test'),assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const {fakeBlob,invoke}=require('./fakeblob.cjs')
const {oauthEndpoint}=require('./lib/oauth')
const {mcpEndpoint}=require('./lib/mcp')
const {path:diaryPath,hash}=require('./lib/cloud-diary')
const {diary}=require('./harness.cjs')
const {diaryEndpoint}=require('./lib/cloud-diary')
const dish=require('./dist/dish.js')
const owner='a'.repeat(64),phone='b'.repeat(64)
const host={host:'ratio.test'}
const B='https://ratio.test'

function setup(){
  const blob=fakeBlob(),env={RATIO_OWNER_KEY:owner,BLOB_READ_WRITE_TOKEN:'fake'}
  blob.write(diaryPath,{version:0,log:[],device:hash(phone)})
  const oauth=oauthEndpoint(blob,env),mcp=mcpEndpoint(blob,env)
  const o=(url,opts={})=>invoke(oauth,{url,...opts,headers:{...host,...(opts.headers||{})}})
  let id=0
  const rpc=async(token,method,params)=>{
    const r=await invoke(mcp,{method:'POST',url:'/api/mcp',headers:{...host,'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:{jsonrpc:'2.0',id:++id,method,params}})
    return r
  }
  const tool=async(token,name,args)=>{
    const r=await rpc(token,'tools/call',{name,arguments:args})
    assert.equal(r.statusCode,200)
    if(r.body.result.isError)throw Error(r.body.result.content[0].text)
    return r.body.result.structuredContent
  }
  return {blob,env,o,rpc,tool,mcp}
}
const verifier='v'.repeat(50)
const challenge=createHash('sha256').update(verifier).digest('base64url')
async function signIn(s){
  const reg=await s.o('/api/oauth?op=register',{method:'POST',body:{client_name:'Claude',redirect_uris:['https://claude.ai/api/mcp/auth_callback']}})
  assert.equal(reg.statusCode,201)
  const client_id=reg.body.client_id
  const q={client_id,redirect_uri:'https://claude.ai/api/mcp/auth_callback',response_type:'code',code_challenge:challenge,code_challenge_method:'S256',state:'xyz',resource:B+'/api/mcp'}
  const page=await s.o('/api/oauth?op=authorize&'+new URLSearchParams(q))
  assert.equal(page.statusCode,200)
  assert.match(page.body,/Owner key/)
  // The form posts to Ratio, then redirects to Claude: form-action must allow that origin.
  assert.match(page.headers['content-security-policy'],/form-action 'self' https:\/\/claude\.ai;/)
  assert.doesNotMatch(page.body,new RegExp(owner))
  assert.equal((await s.o('/api/oauth?op=authorize',{method:'POST',body:{...q,owner_key:'c'.repeat(64)}})).statusCode,401)
  const ok=await s.o('/api/oauth?op=authorize',{method:'POST',body:{...q,owner_key:owner}})
  assert.equal(ok.statusCode,302)
  const loc=new URL(ok.headers.location)
  assert.equal(loc.searchParams.get('state'),'xyz')
  const code=loc.searchParams.get('code')
  const bad=await s.o('/api/oauth?op=token',{method:'POST',body:{grant_type:'authorization_code',code,client_id,redirect_uri:q.redirect_uri,code_verifier:'w'.repeat(50)}})
  assert.equal(bad.statusCode,400)
  // A code is single use, even after a failed exchange.
  const again=await s.o('/api/oauth?op=token',{method:'POST',body:{grant_type:'authorization_code',code,client_id,redirect_uri:q.redirect_uri,code_verifier:verifier}})
  assert.equal(again.statusCode,400)
  const ok2=await s.o('/api/oauth?op=authorize',{method:'POST',body:{...q,owner_key:owner}})
  const code2=new URL(ok2.headers.location).searchParams.get('code')
  const tok=await s.o('/api/oauth?op=token',{method:'POST',body:{grant_type:'authorization_code',code:code2,client_id,redirect_uri:q.redirect_uri,code_verifier:verifier,resource:B+'/api/mcp'}})
  assert.equal(tok.statusCode,200)
  return {client_id,...tok.body}
}

test('discovery metadata and the 401 challenge point clients at the authorization server',async()=>{
  const s=setup()
  const prm=(await s.o('/.well-known/oauth-protected-resource')).body
  assert.equal(prm.resource,B+'/api/mcp')
  assert.deepEqual(prm.authorization_servers,[B])
  const meta=(await s.o('/.well-known/oauth-authorization-server')).body
  assert.equal(meta.issuer,B)
  assert.deepEqual(meta.code_challenge_methods_supported,['S256'])
  assert.equal(meta.registration_endpoint,B+'/oauth/register')
  const r=await s.rpc(null,'initialize',{protocolVersion:'2025-06-18'})
  assert.equal(r.statusCode,401)
  assert.match(r.headers['www-authenticate'],/resource_metadata="https:\/\/ratio\.test\/\.well-known\/oauth-protected-resource"/)
  assert.equal((await s.rpc('rat_nope','tools/list')).statusCode,401)
})

test('OAuth: registration, PKCE, refresh rotation with reuse detection, revocation and app grants',async()=>{
  const s=setup()
  assert.equal((await s.o('/api/oauth?op=register',{method:'POST',body:{redirect_uris:['http://evil.example/cb']}})).statusCode,400)
  const t=await signIn(s)
  assert.match(t.access_token,/^rat_/)
  const stored=JSON.stringify(s.blob.read('mcp/oauth-v1.json'))
  assert.ok(!stored.includes(t.access_token)&&!stored.includes(t.refresh_token))
  const init=await s.rpc(t.access_token,'initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'t',version:'1'}})
  assert.equal(init.body.result.protocolVersion,'2025-06-18')
  assert.equal((await s.rpc(t.access_token,'notifications/initialized')).statusCode,202)
  const refreshed=await s.o('/api/oauth?op=token',{method:'POST',body:{grant_type:'refresh_token',refresh_token:t.refresh_token,client_id:t.client_id}})
  assert.equal(refreshed.statusCode,200)
  assert.notEqual(refreshed.body.refresh_token,t.refresh_token)
  // Replaying the old refresh token revokes the whole family.
  assert.equal((await s.o('/api/oauth?op=token',{method:'POST',body:{grant_type:'refresh_token',refresh_token:t.refresh_token}})).statusCode,400)
  assert.equal((await s.rpc(refreshed.body.access_token,'tools/list')).statusCode,401)
  // App revocation with the paired device token.
  const t2=await signIn(s)
  const g=await s.o('/api/oauth?op=grants',{headers:{authorization:'Bearer '+phone}})
  assert.equal(g.body.grants.length,1)
  assert.equal((await s.o('/api/oauth?op=grants',{headers:{authorization:'Bearer '+'d'.repeat(64)}})).statusCode,401)
  await s.o('/api/oauth?op=grants',{method:'POST',headers:{authorization:'Bearer '+phone},body:{client_id:t2.client_id}})
  assert.equal((await s.rpc(t2.access_token,'tools/list')).statusCode,401)
  const t3=await signIn(s)
  await s.o('/api/oauth?op=revoke',{method:'POST',body:{token:t3.refresh_token}})
  assert.equal((await s.rpc(t3.access_token,'tools/list')).statusCode,401)
})

test('tools: search, log a customized dish idempotently, day totals, edit lines, copy, delete, goals',async()=>{
  const s=setup()
  const {access_token:a}=await signIn(s)
  const list=(await s.rpc(a,'tools/list')).body.result.tools
  assert.deepEqual(list.map(t=>t.name).sort(),['copy_entries','delete_entry','edit_entry','get_day','get_goals','log_food','search_food'])
  assert.equal(list.find(t=>t.name==='delete_entry').annotations.destructiveHint,true)
  const found=await s.tool(a,'search_food',{query:'sweetgreen crispy rice bowl double chicken with 2 tbsp sour cream'})
  const c=found.base.candidates[0]
  assert.equal(c.extra.name,'Blackened chicken')
  const sour=found.additions[0].candidates[0].line
  const args={request_id:'lunch-1',date:'2026-12-14',meal:'Lunch',base:c.entry,additions:[sour],servings:1}
  const logged=await s.tool(a,'log_food',args)
  assert.equal(logged.logged,true)
  const e=logged.entry
  assert.equal(e.lines.length,1)
  assert.ok(Math.abs(e.per_serving.c-(790+sour.c*sour.s))<1e-6)
  const again=await s.tool(a,'log_food',args)
  assert.equal(again.already_logged,true)
  assert.equal(s.blob.read(diaryPath).log.length,1)
  await assert.rejects(s.tool(a,'log_food',{...args,servings:2}),/already used/)
  await s.tool(a,'log_food',{request_id:'eggs',date:'2026-12-14',meal:'Breakfast',base:{n:'Eggs',c:72,p:6.3,h:0.4,f:4.8},servings:2})
  const d=await s.tool(a,'get_day',{date:'2026-12-14'})
  assert.equal(d.entries.length,2)
  assert.ok(Math.abs(d.totals.kcal-(e.total.kcal+144))<0.11)
  assert.equal(d.ctp,Math.round(d.totals.kcal/d.totals.protein*10)/10)
  assert.equal(d.goals.goal,130)
  const edited=await s.tool(a,'edit_entry',{id:e.id,add_omissions:[{n:'Rice',s:1,u:'serving',c:200,p:4,h:44,f:0}],servings:2})
  assert.equal(edited.entry.lines.length,2)
  assert.equal(edited.entry.lines[1].kind,'omission')
  const stored=s.blob.read(diaryPath).log.find(x=>x.id===e.id)
  assert.equal(dish.problem(stored),'')
  const removed=await s.tool(a,'edit_entry',{id:e.id,remove_lines:[0],remove_extra:true,meal:'Dinner'})
  assert.equal(removed.entry.meal,'Dinner')
  assert.equal(removed.entry.per_serving.c,640-200)
  await assert.rejects(s.tool(a,'edit_entry',{id:e.id,nutrition:{c:1}}),/Edit base/)
  const copied=await s.tool(a,'copy_entries',{request_id:'cp1',ids:[e.id],dates:['2026-12-15','2026-12-16']})
  assert.equal(copied.copied,2)
  assert.equal((await s.tool(a,'copy_entries',{request_id:'cp1',ids:[e.id],dates:['2026-12-15','2026-12-16']})).already_copied,true)
  assert.equal((await s.tool(a,'delete_entry',{id:e.id})).deleted,true)
  assert.equal((await s.tool(a,'delete_entry',{id:e.id})).deleted,false)
  assert.equal((await s.tool(a,'get_day',{date:'2026-12-15'})).entries[0].lines.length,1)
  const st=s.blob.read(diaryPath);st.goals={goalLog:[{from:'0000-01-01',goal:150,cal:null,low:10,high:15}],plans:{'2026-12-16':{type:1,burn:2400,gap:500}}};s.blob.write(diaryPath,st)
  const g=await s.tool(a,'get_goals',{date:'2026-12-16'})
  assert.deepEqual([g.goal,g.cal,g.dayType],[150,1900,'Cut'])
  const r=await s.rpc(a,'tools/call',{name:'get_day',arguments:{date:'bad'}})
  assert.equal(r.body.result.isError,true)
})

test('an entry logged through MCP opens in the app with editable lines and syncs back',async t=>{
  const s=setup()
  const {access_token:a}=await signIn(s)
  const logged=await s.tool(a,'log_food',{request_id:'w1',date:'2026-12-14',meal:'Lunch',base:{n:'Wrap',c:500,p:30,h:40,f:20},
    additions:[{n:'Sour cream',s:2,u:'1 tbsp',c:24,p:0.3,h:0.6,f:2.3}],omissions:[{n:'Cheese',s:1,u:'slice',c:80,p:5,h:0,f:7}],servings:1})
  const endpoint=diaryEndpoint(s.blob,s.env)
  const h=diary(t,{beforeParse(w){
    w.localStorage['ratio.connection.v1']=JSON.stringify({device:phone,base:[]})
    w.fetch=async(url,o)=>{
      if(url!=='/api/diary')return {ok:false,status:404,json:async()=>({})}
      const r=await invoke(endpoint,{method:o.method,headers:{'content-type':'application/json',authorization:o.headers.Authorization},body:o.body&&JSON.parse(o.body)})
      return {ok:r.statusCode===200,status:r.statusCode,json:async()=>structuredClone(r.body)}
    }
  }})
  await h.w.eval('diaryCloud.sync()')
  const local=h.data().log[0]
  assert.equal(local.id,logged.entry.id)
  assert.equal(local.c,500+48-80)
  h.w.eval('edit(S.log[0])')
  assert.equal(h.all('.dishLine').length,2)
  h.click('[data-drop="1"]');h.submit()
  await h.w.eval('diaryCloud.sync()')
  const day=await s.tool(a,'get_day',{date:'2026-12-14'})
  assert.equal(day.entries[0].lines.length,1)
  assert.equal(day.entries[0].per_serving.c,548)
  assert.equal(s.blob.read(diaryPath).goals.goalLog[0].goal,130)
})

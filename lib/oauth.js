// Single-owner OAuth 2.1 authorization server for the Ratio MCP connector.
// Discovery (RFC 8414, RFC 9728), dynamic client registration (RFC 7591),
// authorization code with PKCE S256, rotating refresh tokens, revocation (RFC 7009).
// The owner signs in once by pasting RATIO_OWNER_KEY on the authorize page.
// Codes and tokens are stored only as SHA-256 hashes in the private Blob store.
'use strict'
const {readForWrite}=require('./blob-record')
const {createHash,randomBytes,timingSafeEqual}=require('node:crypto')

const AUTH_PATH='mcp/oauth-v1.json'
const DIARY_PATH='diary/personal-v1.json'
const ACCESS_TTL=3600e3,REFRESH_TTL=60*86400e3,CODE_TTL=5*60e3
const MAX_CLIENTS=50,MAX_TOKENS=400
const hash=s=>createHash('sha256').update(String(s)).digest('hex')
const b64url=b=>b.toString('base64url')
const token=(p)=>p+b64url(randomBytes(32))
const hex64=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)
const same=(a,b)=>{const x=Buffer.from(hash(a),'hex'),y=Buffer.from(hash(b),'hex');return timingSafeEqual(x,y)}

function baseUrl(req,env){
  if(env.RATIO_PUBLIC_URL)return env.RATIO_PUBLIC_URL.replace(/\/$/,'')
  const host=req.headers['x-forwarded-host']||req.headers.host||'ratioapp-lemon.vercel.app'
  const proto=/^(localhost|127\.)/.test(host)?'http':'https'
  return proto+'://'+host
}
function metadata(base){
  return {
    issuer:base,
    authorization_endpoint:base+'/oauth/authorize',
    token_endpoint:base+'/oauth/token',
    registration_endpoint:base+'/oauth/register',
    revocation_endpoint:base+'/oauth/revoke',
    response_types_supported:['code'],
    response_modes_supported:['query'],
    grant_types_supported:['authorization_code','refresh_token'],
    code_challenge_methods_supported:['S256'],
    token_endpoint_auth_methods_supported:['none'],
    revocation_endpoint_auth_methods_supported:['none'],
    scopes_supported:['diary'],
    service_documentation:base+'/'
  }
}
function resourceMetadata(base){
  return {resource:base+'/api/mcp',authorization_servers:[base],scopes_supported:['diary'],bearer_methods_supported:['header'],resource_name:'Ratio food diary'}
}

// Read-modify-write of the auth record with compare-and-set retries.
async function update(blob,fn,attempts=4){
  for(let i=0;i<attempts;i++){
    const record=await readForWrite(blob,AUTH_PATH)
    const state=record?await new Response(record.stream).json():{clients:{},codes:{},tokens:{}}
    const now=Date.now()
    for(const k of ['codes','tokens'])for(const [h,v] of Object.entries(state[k]))if(v.exp<now)delete state[k][h]
    const result=await fn(state,now)
    if(result&&result.write===false)return result.value
    try{
      await blob.put(AUTH_PATH,JSON.stringify(state),{access:'private',addRandomSuffix:false,contentType:'application/json',
        ...(record?{ifMatch:record.blob.etag}:{allowOverwrite:false})})
      return result?.value
    }catch(e){
      const conflict=(blob.BlobPreconditionFailedError&&e instanceof blob.BlobPreconditionFailedError)||/already exists|precondition/i.test(e?.message||'')
      if(!conflict||i===attempts-1)throw e
    }
  }
}
async function read(blob){
  const record=await blob.get(AUTH_PATH,{access:'private',useCache:false})
  return record?await new Response(record.stream).json():{clients:{},codes:{},tokens:{}}
}

const validRedirect=u=>{
  try{const x=new URL(u);return !x.hash&&(x.protocol==='https:'||x.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(x.hostname))}catch{return false}
}
const text=(s,max)=>typeof s==='string'&&s.length<=max&&!/[\u0000-\u001f]/.test(s)
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
function body(req){
  if(req.body&&typeof req.body==='object')return req.body
  if(typeof req.body==='string'){
    if(/json/.test(req.headers['content-type']||''))try{return JSON.parse(req.body)}catch{return {}}
    return Object.fromEntries(new URLSearchParams(req.body))
  }
  return {}
}
function oauthError(res,status,error,description){
  res.setHeader('Cache-Control','no-store')
  return res.status(status).json({error,...(description?{error_description:description}:{})})
}

function page(title,inner){
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title>'+
  '<style>body{font:16px system-ui,sans-serif;background:#0d1112;color:#e8eeef;display:grid;place-items:center;min-height:100vh;margin:0}main{max-width:420px;padding:24px}'+
  'input{width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:1px solid #3a4447;background:#161c1e;color:inherit;font:inherit}'+
  'button{margin-top:14px;width:100%;padding:12px;border:0;border-radius:14px;background:#95f5ca;color:#08130e;font-weight:700;font-size:16px}p{color:#b8c4c7;line-height:1.5}.err{color:#ffb4a8}</style></head><body><main>'+inner+'</main></body></html>'
}

function oauthEndpoint(blob,env){
  return async(req,res)=>{
    const url=new URL(req.url,'http://x')
    // Rewrites pass op in the query; fall back to the original path if a platform keeps it.
    const p0=url.pathname
    const op=url.searchParams.get('op')||req.query?.op||(p0.startsWith('/.well-known/oauth-protected-resource')?'prm':p0.startsWith('/.well-known/o')?'meta':(p0.match(/^\/oauth\/(register|authorize|token|revoke)$/)||[])[1])
    const base=baseUrl(req,env)
    res.setHeader('X-Content-Type-Options','nosniff')
    try{
      if(op==='prm'){
        res.setHeader('Access-Control-Allow-Origin','*')
        res.setHeader('Cache-Control','public, max-age=300')
        return res.json(resourceMetadata(base))
      }
      if(op==='meta'){
        res.setHeader('Access-Control-Allow-Origin','*')
        res.setHeader('Cache-Control','public, max-age=300')
        return res.json(metadata(base))
      }
      if(!hex64(env.RATIO_OWNER_KEY)||!env.BLOB_READ_WRITE_TOKEN)return oauthError(res,503,'temporarily_unavailable','Owner key or storage not configured')
      if(op==='register'){
        res.setHeader('Access-Control-Allow-Origin','*')
        if(req.method==='OPTIONS'){res.setHeader('Access-Control-Allow-Headers','content-type');return res.status(204).end()}
        if(req.method!=='POST')return oauthError(res,405,'invalid_request')
        const b=body(req)
        const uris=b.redirect_uris
        if(!Array.isArray(uris)||!uris.length||uris.length>10||!uris.every(u=>text(u,500)&&validRedirect(u)))return oauthError(res,400,'invalid_redirect_uri')
        if(b.token_endpoint_auth_method&&b.token_endpoint_auth_method!=='none')return oauthError(res,400,'invalid_client_metadata','Only public clients (none) are supported')
        const name=text(b.client_name,120)?b.client_name:'MCP client'
        const id='rc_'+b64url(randomBytes(18))
        const created=Math.floor(Date.now()/1000)
        await update(blob,state=>{
          const ids=Object.keys(state.clients)
          if(ids.length>=MAX_CLIENTS){
            // Drop the oldest client that holds no live tokens.
            const live=new Set(Object.values(state.tokens).map(t=>t.client))
            const idle=ids.filter(i=>!live.has(i)).sort((a,b)=>state.clients[a].created-state.clients[b].created)
            if(!idle.length)throw Object.assign(Error('full'),{full:true})
            delete state.clients[idle[0]]
          }
          state.clients[id]={name,redirect_uris:uris,created}
        })
        return res.status(201).json({client_id:id,client_id_issued_at:created,client_name:name,redirect_uris:uris,
          grant_types:['authorization_code','refresh_token'],response_types:['code'],token_endpoint_auth_method:'none'})
      }
      if(op==='authorize'){
        res.setHeader('Cache-Control','no-store')
        const csp=extra=>res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'"+(extra?' '+extra:'')+"; frame-ancestors 'none'; base-uri 'none'")
        csp('')
        res.setHeader('Referrer-Policy','no-referrer')
        res.setHeader('Content-Type','text/html; charset=utf-8')
        const p=req.method==='POST'?body(req):Object.fromEntries(url.searchParams)
        const state=await read(blob)
        const client=state.clients[p.client_id]
        if(!client)return res.status(400).send(page('Ratio','<h1>Unknown app</h1><p>Remove the connector and add it again.</p>'))
        if(!client.redirect_uris.includes(p.redirect_uri))return res.status(400).send(page('Ratio','<h1>Redirect not registered</h1>'))
        // Browsers apply form-action to the redirect after a form post, so the
        // registered callback's origin must be allowed or Allow silently does nothing.
        csp(new URL(p.redirect_uri).origin)
        const back=(params)=>{const u=new URL(p.redirect_uri);for(const [k,v] of Object.entries(params))if(v!=null)u.searchParams.set(k,v);res.setHeader('Location',u.toString());return res.status(302).end()}
        if(p.response_type!=='code')return back({error:'unsupported_response_type',state:p.state})
        if(p.code_challenge_method!=='S256'||!/^[A-Za-z0-9_-]{43,128}$/.test(p.code_challenge||''))return back({error:'invalid_request',error_description:'PKCE S256 required',state:p.state})
        if(p.resource&&p.resource.replace(/\/$/,'')!==base+'/api/mcp')return back({error:'invalid_target',state:p.state})
        const hidden=['client_id','redirect_uri','response_type','code_challenge','code_challenge_method','state','scope','resource']
          .filter(k=>p[k]!=null&&text(p[k],2000)).map(k=>'<input type="hidden" name="'+k+'" value="'+esc(p[k])+'">').join('')
        const form=(err='')=>page('Connect Ratio','<h1>Connect '+esc(client.name)+'</h1><p>'+esc(client.name)+' will be able to search foods and read, add, change and delete entries in your Ratio cloud diary. Only continue if you started this from your own Claude account.</p>'+
          (err?'<p class="err">'+esc(err)+'</p>':'')+'<form method="post" action="/oauth/authorize">'+hidden+
          '<label>Owner key<input name="owner_key" type="password" autocomplete="off" autocapitalize="off" required></label><button type="submit">Allow access</button></form>'+
          '<p>Revoke it any time in Ratio → You → Cloud diary.</p>')
        if(req.method==='GET')return res.status(200).send(form())
        if(req.method!=='POST')return res.status(405).end()
        if(p.deny)return back({error:'access_denied',state:p.state})
        if(!text(p.owner_key,200)||!same(p.owner_key.trim(),env.RATIO_OWNER_KEY)){
          await new Promise(r=>setTimeout(r,800))
          return res.status(401).send(form('That key did not match.'))
        }
        const code=token('rcode_')
        await update(blob,(s,now)=>{s.codes[hash(code)]={client:p.client_id,redirect:p.redirect_uri,challenge:p.code_challenge,resource:base+'/api/mcp',exp:now+CODE_TTL}})
        return back({code,state:p.state,iss:base})
      }
      if(op==='token'){
        res.setHeader('Cache-Control','no-store')
        res.setHeader('Access-Control-Allow-Origin','*')
        if(req.method==='OPTIONS'){res.setHeader('Access-Control-Allow-Headers','content-type');return res.status(204).end()}
        if(req.method!=='POST')return oauthError(res,405,'invalid_request')
        const b=body(req)
        const issue=(s,now,client,family)=>{
          const access=token('rat_'),refresh=token('rrt_')
          s.tokens[hash(access)]={kind:'access',client,family,exp:now+ACCESS_TTL,used:now}
          s.tokens[hash(refresh)]={kind:'refresh',client,family,exp:now+REFRESH_TTL}
          const list=Object.entries(s.tokens)
          if(list.length>MAX_TOKENS)list.sort((a,b)=>a[1].exp-b[1].exp).slice(0,list.length-MAX_TOKENS).forEach(([h])=>delete s.tokens[h])
          return {access_token:access,token_type:'Bearer',expires_in:ACCESS_TTL/1000,refresh_token:refresh,scope:'diary'}
        }
        if(b.grant_type==='authorization_code'){
          const out=await update(blob,(s,now)=>{
            const h=hash(b.code||''),c=s.codes[h]
            if(!c)return {write:false,value:{error:'invalid_grant'}}
            delete s.codes[h]
            if(c.client!==b.client_id||c.redirect!==b.redirect_uri||!s.clients[c.client])return {value:{error:'invalid_grant'}}
            if(!text(b.code_verifier,128)||b64url(createHash('sha256').update(b.code_verifier).digest())!==c.challenge)return {value:{error:'invalid_grant',error_description:'PKCE verification failed'}}
            if(b.resource&&b.resource.replace(/\/$/,'')!==c.resource)return {value:{error:'invalid_target'}}
            return {value:issue(s,now,c.client,b64url(randomBytes(9)))}
          })
          return out.error?oauthError(res,400,out.error,out.error_description):res.json(out)
        }
        if(b.grant_type==='refresh_token'){
          const out=await update(blob,(s,now)=>{
            const h=hash(b.refresh_token||''),t=s.tokens[h]
            if(!t||t.kind!=='refresh'||(b.client_id&&b.client_id!==t.client)||!s.clients[t.client])return {write:false,value:{error:'invalid_grant'}}
            if(t.rotated){
              // Reuse of a rotated refresh token: revoke the whole family.
              for(const [k,v] of Object.entries(s.tokens))if(v.family===t.family)delete s.tokens[k]
              return {value:{error:'invalid_grant'}}
            }
            // Keep the used token briefly so a replay is detected, not honored.
            t.rotated=true;t.exp=Math.min(t.exp,now+86400e3)
            return {value:issue(s,now,t.client,t.family)}
          })
          return out.error?oauthError(res,400,out.error,out.error_description):res.json(out)
        }
        return oauthError(res,400,'unsupported_grant_type')
      }
      if(op==='revoke'){
        res.setHeader('Access-Control-Allow-Origin','*')
        if(req.method!=='POST')return oauthError(res,405,'invalid_request')
        const b=body(req)
        if(b.token)await update(blob,s=>{
          const t=s.tokens[hash(b.token)]
          if(!t)return {write:false}
          for(const [k,v] of Object.entries(s.tokens))if(v.family===t.family)delete s.tokens[k]
        })
        return res.status(200).json({})
      }
      // App-side management, authorized by the paired device token or the owner key.
      if(op==='grants'){
        res.setHeader('Cache-Control','private, no-store')
        const bearer=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization||'')?.[1]
        if(!bearer)return res.status(401).json({ok:false})
        let ok=same(bearer,env.RATIO_OWNER_KEY)
        if(!ok){
          const d=await blob.get(DIARY_PATH,{access:'private',useCache:false})
          const device=d&&(await new Response(d.stream).json()).device
          ok=hex64(device)&&timingSafeEqual(Buffer.from(hash(bearer),'hex'),Buffer.from(device,'hex'))
        }
        if(!ok)return res.status(401).json({ok:false})
        const list=s=>{
          const now=Date.now()
          return Object.entries(s.clients).map(([id,c])=>{
            const live=Object.values(s.tokens).filter(t=>t.client===id&&t.exp>now&&!t.rotated)
            return {client_id:id,name:c.name,created:c.created*1000,active:live.length>0,lastUsed:Math.max(0,...live.map(t=>t.used||0))||null}
          }).filter(c=>c.active)
        }
        if(req.method==='GET')return res.json({ok:true,grants:list(await read(blob))})
        if(req.method!=='POST')return res.status(405).json({ok:false})
        const b=body(req)
        const out=await update(blob,s=>{
          for(const [k,v] of Object.entries(s.tokens))if(b.all===true||v.client===b.client_id)delete s.tokens[k]
          if(b.all===true)for(const k of Object.keys(s.codes))delete s.codes[k]
          return {value:list(s)}
        })
        return res.json({ok:true,grants:out})
      }
      return res.status(404).json({error:'not_found'})
    }catch(e){
      if(e?.full)return oauthError(res,503,'temporarily_unavailable','Too many registered clients')
      console.error('oauth',op,e?.name,e?.message)
      return oauthError(res,503,'temporarily_unavailable',String(e?.name||'Error').slice(0,60)+': '+String(e?.message||'').slice(0,160))
    }
  }
}
// Resolves a bearer token for /api/mcp: a live access token or the owner key itself.
async function verifyBearer(req,blob,env){
  const raw=/^Bearer (\S+)$/.exec(req.headers.authorization||'')?.[1]
  if(!raw||!hex64(env.RATIO_OWNER_KEY))return null
  if(hex64(raw)&&same(raw,env.RATIO_OWNER_KEY))return {owner:true}
  if(!raw.startsWith('rat_'))return null
  const s=await read(blob)
  const h=hash(raw),t=s.tokens[h]
  if(!t||t.kind!=='access'||t.exp<Date.now()||!s.clients[t.client])return null
  // Record last use at most every 10 minutes to keep writes rare.
  if(!t.used||Date.now()-t.used>600e3)update(blob,st=>{if(st.tokens[h])st.tokens[h].used=Date.now();else return {write:false}}).catch(()=>{})
  return {client:t.client}
}
module.exports={oauthEndpoint,verifyBearer,metadata,resourceMetadata,baseUrl,AUTH_PATH,hash}

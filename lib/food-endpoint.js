const {createHash,timingSafeEqual}=require('node:crypto')
const search=require('./food-search')
const hex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)
const digest=s=>createHash('sha256').update(s).digest()
// Constant-time owner key check shared by the food and MCP endpoints.
function ownerToken(req,env){
  const token=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization||'')?.[1]
  return !!token&&hex(env.RATIO_OWNER_KEY)&&timingSafeEqual(digest(token),digest(env.RATIO_OWNER_KEY))
}
function foodEndpoint(env){
  return async(req,res)=>{
    res.setHeader('Cache-Control','private, no-store')
    if(req.method!=='GET')return res.status(405).json({ok:false})
    const url=new URL(req.url,'http://x')
    // Public readiness check: data bundle loads, no query or diary data involved.
    if(url.searchParams.get('health')==='1'){
      const t=Date.now();await search.ready()
      return res.json({ok:true,configured:hex(env.RATIO_OWNER_KEY),records:search.count(),ms:Date.now()-t})
    }
    if(!hex(env.RATIO_OWNER_KEY))return res.status(503).json({ok:false})
    if(!ownerToken(req,env))return res.status(401).json({ok:false})
    const q=url.searchParams.get('q')||''
    const limit=Math.min(10,Math.max(1,+(url.searchParams.get('limit'))||5))
    try{return res.json({ok:true,...await search.search(q,{limit})})}
    catch(e){return res.status(e instanceof RangeError?400:500).json({ok:false,error:e instanceof RangeError?e.message:'Search failed'})}
  }
}
module.exports={foodEndpoint,ownerToken}

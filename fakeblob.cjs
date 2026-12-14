// In-memory stand-in for @vercel/blob used by the server tests. Supports the
// private get/put with ifMatch / allowOverwrite semantics the endpoints rely on.
class BlobPreconditionFailedError extends Error {}
class BlobNotFoundError extends Error {}
function fakeBlob(){
  const files=new Map()
  let rev=0
  return {
    files,
    BlobPreconditionFailedError,
    BlobNotFoundError,
    async get(path,opts){
      if(opts?.access!=='private')throw Error('private access required')
      const f=files.get(path)
      if(!f)return null
      // Like the real store: the download ETag differs from the storage ETag put() checks.
      return {stream:new Blob([f.data]).stream(),blob:{etag:'W/'+f.etag+'-dl'},statusCode:200}
    },
    async head(path){
      const f=files.get(path)
      if(!f)throw new BlobNotFoundError()
      return {pathname:path,etag:f.etag}
    },
    async put(path,data,opts){
      if(opts?.access!=='private')throw Error('private access required')
      const f=files.get(path)
      if(opts.allowOverwrite===false&&f)throw Error('Blob already exists')
      if(opts.ifMatch!==undefined&&(!f||f.etag!==opts.ifMatch))throw new BlobPreconditionFailedError()
      files.set(path,{data:String(data),etag:'"'+(++rev)+'"'})
      return {pathname:path}
    },
    async del(path){files.delete(path)},
    read(path){const f=files.get(path);return f&&JSON.parse(f.data)},
    write(path,value){files.set(path,{data:JSON.stringify(value),etag:'"'+(++rev)+'"'})}
  }
}
// Minimal Vercel-style req/res pair for calling a handler directly.
async function invoke(handler,{method='GET',url='/',headers={},body}={}){
  const res={statusCode:200,headers:{},body:undefined,
    setHeader(k,v){this.headers[k.toLowerCase()]=v},getHeader(k){return this.headers[k.toLowerCase()]},
    status(n){this.statusCode=n;return this},json(b){this.body=b;this.headers['content-type']??='application/json';return this},
    send(b){this.body=b;return this},end(b){if(b!==undefined)this.body=b;return this},writeHead(n,h){this.statusCode=n;Object.assign(this.headers,h||{});return this}}
  const req={method,url,headers:Object.fromEntries(Object.entries(headers).map(([k,v])=>[k.toLowerCase(),v])),body}
  await handler(req,res)
  return res
}
module.exports={fakeBlob,invoke}

const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('fs')
const diary={log:[{n:'Private meal',h:null}],saved:[{n:'Yogurt'}],goal:145}
const season={archive:[],season:{game:{phase:'feedback'}}}
function setup(){
 const values=new Map()
 const context=vm.createContext({crypto:require('crypto').webcrypto,TextEncoder,TextDecoder,Blob,Uint8Array,S:{log:[],saved:[]},blocked:false,lastRead:null,localStorage:{
   getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)
 }})
 return {api:vm.runInContext(fs.readFileSync('dist/migration.js','utf8')+';migration',context),values,context}
}
test('encrypted backup round trip, wrong key rejection and no overwrite',async()=>{
 const {api,values}=setup()
 const {code,file}=await api.encode(diary,season)
 assert.ok(!(await file.text()).includes('Private meal'))
 await assert.rejects(api.decode(file,'0'.repeat(32)))
 const saved=await api.decode(file,code)
 api.restore(saved.diary,saved.season)
 assert.deepEqual(JSON.parse(values.get('ratio')),diary)
 assert.deepEqual(JSON.parse(values.get('ratio.franchise.v1')),season)
 assert.throws(()=>api.restore(diary,null),/occupied/)
})
test('failed diary write rolls back season',()=>{
 const {api,values,context}=setup()
 context.localStorage.setItem=(k,v)=>{if(k==='ratio')throw Error('quota');values.set(k,v)}
 assert.throws(()=>api.restore(diary,season),/quota/)
 assert.equal(values.size,0)
})
test('Drive progress survives encrypted transfer',async()=>{
 const {api,values}=setup()
 const {code,file}=await api.encode(diary,season,{plays:2})
 const saved=await api.decode(file,code)
 api.restore(saved.diary,saved.season,saved.drive)
 assert.deepEqual(JSON.parse(values.get('ratio.drive.v1')),{plays:2})
})

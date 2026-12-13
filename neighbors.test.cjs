const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const read=f=>fs.readFileSync(__dirname+'/dist/'+f,'utf8')
test('USDA alternatives keep sources, dietary constraints and filter boundaries',async()=>{
  const context=vm.createContext({setTimeout,fetch:async name=>({ok:true,json:async()=>JSON.parse(read(name))})})
  vm.runInContext(read('foodindex.js'),context)
  let send,result
  await new Promise(resolve=>{
    send=context.foodIndex(data=>{result=data;if(data.ready===2)resolve()})
    send({q:'taco bell quesorito',relatedQuery:'quesarito',limit:10})
  })
  assert.equal(result.total,0)
  assert.ok(result.relatedTotal>300)
  assert.ok(result.related.every(row=>/burrito/i.test(row[0])&&row[6]))
  for(const filter of ['generic','brand']){
    send({q:'taco bell quesarito',relatedQuery:'quesarito',filter,limit:10,relatedLimit:20})
    assert.equal(result.related.length,20)
    assert.ok(result.related.every(row=>!!row[1]===(filter==='brand')))
  }
  send({q:'chick fil a chicken sandwich',relatedQuery:'chicken sandwich',limit:10})
  assert.ok(result.related.some(r=>/chicken/i.test(r[0])&&/sandwich/i.test(r[0])))
  send({q:'taco bell vegan burrito',relatedQuery:'vegan burrito',limit:10})
  assert.equal(result.relatedTotal,0)
})

// Local integration tests using the real data files. Only transport and dialog presentation are stubbed.
const {test}=require('node:test')
const fs=require('node:fs')
const assert=require('node:assert/strict')
const {JSDOM}=require('jsdom')
const read=file=>fs.readFileSync(__dirname+'/dist/'+file,'utf8')
const doc=read('index.html').replace(/<script src="([\w.-]+\.js)"><\/script>/g,(_,file)=>'<script>'+read(file)+'</script>')
const sleep=ms=>new Promise(res=>setTimeout(res,ms))
test('USDA index, unit conversion and edited snapshots',async t=>{
 const generic=JSON.parse(read('foods.json')),branded=JSON.parse(read('branded.json'))
 const all=[...generic,...branded]
 assert.equal(new Set(all.map(r=>r[6])).size,87070)
 assert.ok(all.every(r=>r[0].length&&Number.isFinite(r[2])&&Number.isFinite(r[3])))
 console.log('Rows',generic.length,branded.length)
 const errors=[]
 const {window:w}=new JSDOM(doc,{runScripts:'dangerously',url:'https://test.invalid',beforeParse(w){
   w.addEventListener('error',e=>errors.push(e.message))
   w.fetch=async f=>({ok:true,json:async()=>f==='foods.json'?generic:branded})
   w.scrollTo=()=>{}
   w.HTMLDialogElement.prototype.showModal=function(){this.open=true}
   w.HTMLDialogElement.prototype.close=function(){this.open=false}
 }})
 t.after(()=>{w.close();assert.deepEqual(errors,[])})
 const $=s=>w.document.querySelector(s)
 const set=(s,value,type='input')=>{$(s).value=value;$(s).dispatchEvent(new w.Event(type,{bubbles:true}))}
 w.go(1)
 const q=async text=>{
   if(!$('#query')||!$('dialog').open)w.go(1)
   set('#query',text)
   for(let i=0;i<100;i++){
     await sleep(50)
     if($('#foodsFound')&&!$('#foodsFound').textContent.includes('Loading')&&!$('#foodsFound').textContent.includes('Searching'))break
   }
   console.log(text,$('#foodCount')?.textContent,$('#foodsFound .menuRow strong')?.textContent)
 }
 await q('Pulled pork breakfast burrito')
 assert.match($('#foodsFound').textContent,/Estimate from ingredients/)
 const byText=t=>[...w.document.querySelectorAll('#foodsFound button')].find(b=>b.textContent.includes(t))
 byText('ChatGPT').click()
 set('#reply','{}'); $('dialog footer button').click()
 assert.match($('#issue').textContent,/JSON/)
 set('#reply',JSON.stringify({calories:750,protein:42,assumptions:'2 eggs'}))
 $('dialog footer button').click()
 assert.equal($('#c').value,'750')
 assert.equal($('#h').value,'')
 assert.equal(w.eval('S.log.length'),0)
 $('dialog').close()
 w.go(1)
 await q('Pulled pork breakfast burrito')
 byText('Estimate from ingredients').click()
 await sleep(40)
 assert.equal(w.document.querySelectorAll('.ingredient').length,4)
 console.log('Estimate', $('#estimateTotal').textContent)
 assert.equal(w.eval('S.log.length'),0)
 set('.ingredient input','100')
 $('dialog footer .primary').click()
 assert.equal(w.eval('S.log.length'),0)
 $('dialog footer .primary').click()
 assert.equal(w.eval('S.log[0].parts[0][1]'),100)
 $('aside button').click()
 await q('ramen')
 assert.equal($('#foodsFound strong').textContent,'Ramen bowl')
 assert.match($('#foodsFound').textContent,/chicken/i)
 $('#foodsFound button').click()
 // A ramen bowl defaults to a bowl, not one cup (tools/foods_postprocess.py).
 assert.match($('#measure').selectedOptions[0].textContent,/1 bowl \(2\.5 cups\) \(612\.5 g\)/)
 assert.match($('.source a').href,/2709153/)
 assert.equal($('#nutrients strong').dataset.v,'777.88')
 assert.equal($('#nutrients strong').textContent,'778')
 // Changing the unit keeps the amount: the grams eaten stay 612.5 g.
 const gramsOf=()=>+$('#s').value*+$('#measure').selectedOptions[0].textContent.match(/\(([\d.]+) g\)$/)?.[1]
 set('#measure',1,'change')
 assert.ok(Math.abs(gramsOf()-612.5)<3,String(gramsOf()))
 assert.equal($('#nutrients strong').textContent,String(Math.round(+$('#nutrients strong').dataset.v)))
 const grams=[...$('#measure').options].findIndex(o=>o.textContent==='Grams')
 set('#measure',grams,'change')
 assert.equal($('#s').value,'612.5')
 assert.equal($('#nutrients strong').textContent,'778')
 set('#s','200')
 assert.equal($('#nutrients strong').textContent,'254')
 $('dialog footer .primary').click()
 const x=JSON.parse(w.localStorage.ratio).log[0]
 assert.equal(x.s,200)
 assert.equal(x.c,1.27)
 assert.equal(x.p,0.0713)
 await q('2 eggs');assert.match($('#foodsFound .menuRow').textContent,/2 × 1 egg/)
 await q('100g chicken');assert.match($('#foodsFound .menuRow').textContent,/100 × Grams/)
 await q('maruchan chicken ramen')
 assert.match($('#foodsFound').textContent,/Maruchan/i)
 const match=[...w.document.querySelectorAll('#foodsFound button.menuRow')].find(b=>b.textContent.includes('61 g'))
 assert.ok(match)
 match.click()
 assert.match($('.source a').href,/2272173/)
 assert.match($('#nutrients strong').dataset.v,/280.0[0-9]|279.99/)
 $('dialog').close()
 for(let term of ['ramen chicken','pizza','cottage cheese','greek yogurt','oatmeal','banana','spaghetti','eggs','white rice','sushi','chicken breast','tofu','pancakes','burrito','bagel','tuna','butter','fried rice','brownie','quinoa','protein bar']){
   await q(term)
   assert.ok($('#foodsFound strong'),term)
 }
})

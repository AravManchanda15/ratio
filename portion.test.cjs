// node portion.test.cjs with jsdom 26. Use the actual scripts and UI in dist.
// No network calls, private data or production storage needed.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {JSDOM}=require('jsdom')
const read=file=>fs.readFileSync(__dirname+'/dist/'+file,'utf8')
const doc=read('index.html').replace(/<script src="([\w.-]+\.js)"><\/script>/g,(_,file)=>'<script>'+read(file)+'</script>')

function app(t,initial){
  const errors=[]
  const {window:w}=new JSDOM(doc,{runScripts:'dangerously',url:'https://example.org',beforeParse(w){
    w.addEventListener('error',e=>errors.push(e.message))
    w.scrollTo=()=>{}
    w.HTMLDialogElement.prototype.showModal=function(){this.open=true}
    w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))}
    if(initial)w.localStorage.ratio=JSON.stringify(initial)
  }})
  t.after(()=>{w.close();assert.deepEqual(errors,[])})
  const $=sel=>w.document.querySelector(sel)
  const all=sel=>[...w.document.querySelectorAll(sel)]
  function click(sel){assert.ok($(sel),'Missing control '+sel);$(sel).click()}
  function input(sel,v){
    const el=$(sel)
    el.value=v
    el.dispatchEvent(new w.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))
  }
  const state=()=>JSON.parse(w.localStorage.ratio)
  const query=q=>{if(!$('#query'))click('nav button:nth-child(2)');input('#query',q)}
  const shown=()=>all('#nutrients strong').map(el=>parseFloat(el.textContent))
  const diary=()=>click('nav button:first-child')
  const log=()=>click('dialog footer .primary')
  return {w,$,all,click,input,state,query,shown,diary,log}
}

const macros=x=>[x.c,x.p,x.h,x.f]
const crispy='sweetgreen crispy rice bowl'
const base=[640,28,61,30]
const doubled=[790,48,62,36] // bowl + one 105g portion of blackened chicken

test('Crispy Rice Bowl can add and remove only the chicken before logging',t=>{
  const {$,query,click,shown,input}=app(t)
  query(crispy)
  click('.menuRow')
  assert.deepEqual(shown(),base)
  click('.double')
  assert.deepEqual(shown(),doubled)
  assert.equal($('#extra').value,'blackened')
  assert.match($('#extraInfo').textContent,/Blackened chicken.*105 g.*150 kcal.*20g protein.*Estimate/i)
  assert.match($('#extraInfo a').href,/fatsecret.*blackened-chicken/)
  assert.match($('#foodScore').textContent,/16\.46/)
  click('.double')
  assert.deepEqual(shown(),base)
  input('#extra','steak')
  assert.deepEqual(shown(),[860,53,63,43])
  click('#extraInfo button')
  assert.deepEqual(shown(),base)
})

test('Typing double chicken adds once, scales with servings, and survives reload, edit and undo',t=>{
  const a=app(t)
  a.query(crispy+' double chicken')
  assert.equal(a.all('.menuRow').length,1)
  assert.match(a.$('.menuRow').textContent,/Blackened chicken.*Estimate.*790 kcal.*48g protein.*16\.46/i)
  a.click('.menuRow')
  assert.equal(a.$('.double').getAttribute('aria-pressed'),'true')
  assert.deepEqual(a.shown(),doubled)
  a.input('#s','.5')
  assert.deepEqual(a.shown(),[395,24,31,18])
  a.log()
  const original=a.state().log[0]
  assert.deepEqual(macros(original),doubled)
  assert.equal(original.s,.5)
  assert.deepEqual(macros(original.base),base)
  const b=app(t,a.state())
  assert.match(b.$('main .row').textContent,/395 kcal.*24g P/)
  b.click('main .row .name')
  assert.deepEqual(b.shown(),[395,24,31,18])
  b.click('.double')
  b.log()
  assert.deepEqual(macros(b.state().log[0]),base)
  b.click('aside button')
  assert.deepEqual(b.state().log,[original])
  b.click('main .row .name')
  assert.deepEqual(b.shown(),[395,24,31,18])
  b.log()
  assert.deepEqual(macros(b.state().log[0]),doubled)
})

test('Harvest Bowl uses roasted chicken and adjusted macros determine sort order',t=>{
  const {$,all,query,input,click,shown}=app(t)
  query('sweetgreen harvest bowl double chicken')
  assert.equal(all('.menuRow').length,1)
  assert.match($('.menuRow').textContent,/Roasted chicken.*850 kcal.*55g protein.*15\.45/i)
  click('.menuRow')
  assert.deepEqual(shown(),[850,55,60,44])
  $('dialog').close()
  query('sweet green double chicken')
  assert.ok(all('.menuRow').length>3)
  for(const sort of ['Lowest CTP','Most protein','Fewest kcal']){
    input('#order',sort)
    const scores=all('.menuRow').map(row=>{
      assert.match(row.textContent,/chicken.*Estimate/i)
      const [,c,p]=row.querySelector('.macros').textContent.match(/([\d.]+) kcal.*?([\d.]+)g protein/)
      return sort==='Lowest CTP'?c/p:sort==='Most protein'?-p:+c
    })
    assert.deepEqual(scores,[...scores].sort((a,b)=>a-b),sort)
  }
})

test('Unsupported diets or customizations do not silently fall back to a standard meal',t=>{
  const {$,all,query,click,log,state}=app(t)
  for(const q of ['sweetgreen vegan crispy rice bowl','sweetgreen diet harvest bowl','cava greek salad double chicken','big mac double chicken']){
    query(q)
    assert.equal(all('.menuRow').length,0,q)
  }
  query('big mac')
  assert.match($('.menuRow').textContent,/Estimate/)
  click('.menuRow')
  assert.match($('.double').textContent,/Double beef/)
  assert.match($('#foodSource').textContent,/Estimate.*archive/i)
  log()
  assert.equal(state().log[0].archive,true)
})

test('Bookmark, log, then edit the saved base without duplicating extras or rewriting history',t=>{
  const {$,query,click,log,state,input,diary,shown}=app(t)
  query(crispy)
  click('.menuRow')
  click('.double')
  click('.bookmark')
  assert.equal(state().log.length,0)
  assert.equal($('.bookmark').getAttribute('aria-pressed'),'true')
  click('.bookmark')
  assert.equal(state().saved.length,1)
  log()
  const original=state().log[0]
  assert.deepEqual(macros(original),doubled)
  diary()
  const library=()=>click('.shortcuts button:last-child')
  library()
  click('dialog .row .name')
  assert.equal(+$('#c').value,640)
  assert.equal($('#extra').value,'blackened')
  input('#c','655')
  log()
  const edited=state().saved[0]
  assert.deepEqual(macros(edited),[805,48,62,36])
  assert.deepEqual(macros(edited.base),[655,28,61,30])
  assert.equal((edited.n.match(/blackened chicken/ig)||[]).length,1)
  assert.deepEqual(state().log,[original])
  library()
  click('dialog .row button:last-child')
  assert.equal(state().log.length,2)
  assert.deepEqual(macros(state().log[1]),[805,48,62,36])
  click('main .row:last-child .name')
  assert.deepEqual(shown(),[805,48,62,36])
  log()
  assert.deepEqual(state().log.map(macros),[doubled,[805,48,62,36]])
})

test('Taco Bell double beef is reversible and editable without multiplying the whole order',t=>{
 const {$,query,click,shown,input,log,state,diary}=app(t)
 query('Taco Bell Beef Quesarito')
 click('.menuRow')
 assert.deepEqual(shown(),[650,22,65,34])
 assert.equal($('#correction').open,false)
 assert.match($('.double').textContent,/Double beef/)
 click('.double')
 assert.deepEqual(shown(),[744.64,29.99,65.72,40.37])
 assert.match($('#extraInfo a').href,/2706393/)
 click('.double')
 assert.deepEqual(shown(),[650,22,65,34])
 $('dialog').close()
 query('Beef Quesarito double protein')
 click('.menuRow')
 assert.equal($('#extra').value,'seasoned')
 input('#extraGrams','100')
 assert.deepEqual(shown(),[819,36.27,66.28,45.38])
 click('.bookmark')
 log()
 assert.equal(state().saved[0].extra.grams,100)
 diary()
 click('.groups .name')
 assert.equal($('#extraGrams').value,'100')
 assert.deepEqual(shown(),[819,36.27,66.28,45.38])
 click('.double')
 log()
 assert.deepEqual(macros(state().log[0]),[650,22,65,34])
})
test('Manual meal has a protein picker, preserves unknown macros',t=>{
 const {w,input,log,state,$}=app(t)
 w.edit()
 assert.match($('#extra option').textContent,/Double protein/)
 input('#n','Lunch bowl');input('#c',410);input('#p',21);input('#extra','poultry')
 log()
 assert.equal(state().log[0].c,546.85)
 assert.equal(state().log[0].h,null)
})
test('Every restaurant shortcut has an available matching portion',t=>{
 const {w,query,click,shown,$}=app(t)
 assert.equal(w.eval('catalog.filter(x=>mainProtein(x)&&!available(x).some(p=>p.id===mainProtein(x))).length'),0)
 query('Sweetgreen Hot Honey Chicken')
 click('.menuRow')
 const before=shown()
 assert.equal($('#weightBox').hidden,true)
 click('.double')
 assert.equal($('#weightBox').hidden,false)
 assert.ok(shown()[1]>before[1])
 click('.double')
 assert.deepEqual(shown(),before)
})
test('Double in a menu item name is already included',t=>{
 const {query,click,shown,$}=app(t)
 query('Subway Double Chicken Salad')
 click('.menuRow')
 assert.equal(shown()[0],220)
 assert.equal($('#extra').value,'')
})

const {JSDOM}=require('jsdom'),assert=require('node:assert/strict')
const w=new JSDOM(require('fs').readFileSync('dist/drive.html','utf8'),{runScripts:'dangerously',url:'https://example.org'}).window
w.document.querySelector('button').click()
assert.equal(w.eval('pos'),25)
w.document.querySelector('button').click()
w.document.querySelector('button:last-child').click()
assert.equal(w.eval('audible'),false)
for(const i of [2,2,0]){
  w.ask(i)
  w.eval('answer(choices.indexOf(question[2]))')
  w.routes()
}
assert.equal(w.eval('pos'),100)
w.ask(2)
w.eval('answer(choices.indexOf(question[2]))')
assert.match(w.document.body.textContent,/8 points/)
w.start()
for(let i=0;i<4;i++){
  w.ask(0);w.eval('answer(choices.findIndex(c=>c!==question[2]))');w.routes()
}
assert.match(w.document.body.textContent,/Turnover on downs/)
assert.equal(w.localStorage.length,0)
w.close()

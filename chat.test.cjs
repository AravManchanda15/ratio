const test=require('node:test'),assert=require('node:assert/strict')
const {diary}=require('./harness.cjs')
test('ChatGPT meal requires complete review, adds a single protein portion and keeps unknowns',t=>{
 const {w,el,click,data}=diary(t)
 w.chatEstimate()
 assert.match(el('dialog').textContent,/chatgpt.com/)
 const rows=[{name:'Bowl',protein_source:'chicken',calories:410,protein:26},{name:'Tea',calories:10}]
 el('#reply').value=JSON.stringify({items:rows});w.readEstimate()
 assert.ok(el('#issue').textContent)
 rows[1].protein=0
 el('#reply').value=JSON.stringify({items:rows});w.readEstimate()
 click('#chatDouble0')
 assert.equal(w.eval('S.log.length'),0)
 click('#chatLog')
 const [a,b]=data().log
 assert.ok(a.c>410&&a.p>26&&a.id!==b.id)
 assert.equal(a.f,null)
 assert.equal(b.p,0)
 assert.match(a.src,/ChatGPT/)
})
test('single ChatGPT paste infers double protein from the supplied source',t=>{
 const {w,el}=diary(t)
 w.chatEstimate()
 el('#reply').value='{"calories":350,"protein":24,"protein_source":"salmon"}'
 w.readEstimate()
 assert.match(el('.double').textContent,/salmon/)
})

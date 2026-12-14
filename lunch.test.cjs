const test=require('node:test'),assert=require('node:assert/strict')
const {next,due}=require('./lib/lunch')
const plan={zone:'America/New_York',days:[1,2,3,4,5],start:720}
test('lunch accelerates, stops for a logged day and resets tomorrow',()=>{
 let t=Date.parse('2026-12-14T16:59Z')
 for(const [i,h] of ['17:00','17:40','18:05','18:25','18:40'].entries()){
   const job=next(plan,t)
   t=Date.parse('2026-12-14T'+h+'Z')
   assert.equal(job.at,t)
   assert.equal(job.index,i)
   assert.equal(due(plan,job,t),true)
   assert.equal(due({...plan,done:'2026-12-14'},job,t),false)
   assert.equal(due(plan,job,t+600001),false)
 }
 assert.equal(next(plan,t).at,Date.parse('2026-12-15T17:00Z'))
})
test('daylight saving, weekend and half hour zones',()=>{
 const job=next(plan,Date.parse('2026-03-07T21:00Z'))
 assert.equal(job.at,Date.parse('2026-03-08T16:00Z'))
 assert.equal(due(plan,job,job.at),false)
 assert.equal(next({...plan,zone:'Asia/Kolkata'},Date.parse('2026-12-14T02:00Z')).at,Date.parse('2026-12-14T06:30Z'))
})
test('multi-meal schedules, private alerts, per-meal completion and pause',()=>{
 const {validEvents,message}=require('./lib/lunch')
 const events=[{at:480,kind:0,stage:0},{at:720,kind:1,stage:0},{at:750,kind:1,stage:1}]
 assert.ok(validEvents(events))
 assert.ok(!validEvents([...events,events[2]]))
 const p={...plan,events,done:'2026-12-14:02'}
 const b=next(p,Date.parse('2026-12-14T12:40Z')),l=next(p,b.at)
 assert.equal(due(p,b,b.at),false)
 assert.equal(due(p,l,l.at),true)
 assert.equal(due({...p,pause:'2026-12-14'},l,l.at),false)
 assert.equal(message({...p,tone:'private'},1),'You have a reminder.')
})

function movingUI(){
 return S.motion&&window.ratioFx&&typeof Element.prototype.animate==='function'&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}
function glide(el,frames,duration=.26,delay=0){
 if(!el||!movingUI())return
 try{window.ratioFx.animate(el,frames,{duration,delay,ease:[.2,.8,.25,1]})}catch{}
}
function pulse(el){
 glide(el,{transform:['scale(.9)','scale(1.045)','scale(1)']},.24)
}
function arrive(){
 glide($('.dashboard'),{opacity:[.6,1],transform:['translateY(-7px)','translateY(0)']})
 document.querySelectorAll('.groups .group').forEach((el,i)=>glide(el,{opacity:[.45,1],transform:['translateY(12px)','translateY(0)']},.28,i*.035))
}
function celebrate(){
 if(!movingUI()||S.quietWins)return
 window.ratioFx.confetti({particleCount:44,spread:76,startVelocity:26,gravity:1.1,scalar:.68,ticks:95,origin:{y:.53},colors:[S.accent,'#c1acff','#ffda81','#f5fffb'],disableForReducedMotion:true})
}
function goalMet(){
 const plan=planFor(day)
 return total(list(day))[1]>=(plan.type===2?plan.pack:goalsFor(day).goal)
}

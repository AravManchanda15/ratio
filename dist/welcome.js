// First run: three short steps for someone with no diary yet. Skippable at every step.
// Completion is remembered under its own key so the diary's storage shape is unchanged.
const WELCOME='ratio.onboarded'
function welcomeDone(){
  try{localStorage.setItem(WELCOME,'1')}catch{}
}
function needsWelcome(){
  if(!canStore||blocked||lastRead!==null||S.log.length)return false
  try{return !localStorage.getItem(WELCOME)}catch{return false}
}
const presets=[
  ['Lose fat','Higher protein keeps muscle while you eat less.',150,1800],
  ['Maintain','A steady protein target and no calorie limit.',130,null],
  ['Build','More protein and food to support training.',170,2800]
]
let welcomePick=1
function welcome(step=1){
  const dots='<div class="steps" aria-label="Step '+step+' of 3">'+[1,2,3].map(i=>'<i class="'+(i<=step?'on':'')+'"></i>').join('')+'</div>'
  const skip=B('Skip','welcomeDone();D.close()','textButton skip')
  if(step===1){
    sheet('Welcome to Ratio',dots+'<div class="hero">'+mark.replace('width="29" height="29"','width="44" height="44"')+
      '<h1>Calories per gram of protein.</h1><p>CTP tells you how much protein a food gives for its calories. Lower is better.</p></div>'+
      '<div class="demo"><div><span class="tone good" style="color:#92efb9">5.9</span><strong>Greek yogurt</strong><small>Good · protein-dense</small></div>'+
      '<div><span class="tone ok" style="color:#ffd275">13</span><strong>Turkey sandwich</strong><small>Okay</small></div>'+
      '<div><span class="tone high" style="color:#ff8888">26</span><strong>Bagel</strong><small>High · mostly carbs and fat</small></div></div>',
      B('Set my goals','welcome(2)','wide primary'),skip)
  }else if(step===2){
    const [,,goal,cal]=presets[welcomePick]
    sheet('Your goals',dots+'<h1 class="stepTitle">What are you aiming for?</h1>'+
      '<div class="presets" role="radiogroup" aria-label="Goal">'+presets.map(([t,d],i)=>'<button type="button" role="radio" aria-checked="'+(i===welcomePick)+'" onclick="welcomePick='+i+';welcome(2)"><strong>'+t+'</strong><small>'+d+'</small></button>').join('')+'</div>'+
      '<form id="welcomeGoals" onsubmit="return false" data-enter="dialog footer .primary"><div class="grid">'+F('goal','Protein goal (g)',goal,'number','required min="1" max="1000"')+F('cal','Calorie goal',cal??'','number','placeholder="Optional" max="20000"')+
      '</div><p id="warning">You can change these any time in You → Goals.</p></form>',
      B('Use these','welcomeGoals()','wide primary'),skip)
  }else{
    sheet('First log',dots+'<h1 class="stepTitle">Log something you ate today.</h1><p>Search a food or restaurant, or tap Quick add for just a number. Your recent foods come back here as one-tap rows.</p>'+
      '<div class="tips"><p>'+icon('add',18)+'<span><strong>＋ on any meal</strong> logs straight to that meal.</span></p><p>'+icon('clock',18)+'<span><strong>Recent</strong> re-logs a food in two taps.</span></p><p>'+icon('copy',18)+'<span><strong>Copy yesterday</strong> fills a day you repeat.</span></p></div>',
      B(icon('search',18)+'Find a food','welcomeDone();openLog(&quot;recent&quot;);$(&quot;#query&quot;).focus()','wide primary'),B('Later','welcomeDone();D.close()','textButton skip'))
  }
}
function welcomeGoals(){
  if(!ready('welcomeGoals'))return
  const goal=+V('goal'),cal=+V('cal')||null
  if(!(goal>0)){$('#warning').textContent='Set a protein goal above zero.';$('#warning').classList.add('error');return}
  S.goal=goal;S.cal=cal
  setGoals({goal,cal,low:S.low,high:S.high},'0000-01-01')
  if(!save()){sheetError('Could not save in this browser.');return}
  render()
  welcome(3)
}
function startWelcome(){
  if(!needsWelcome())return
  welcomeDone()
  try{welcome(1)}catch{}
}

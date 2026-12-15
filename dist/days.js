const modes=['Regular','Cut']
function planFor(d){
  return S.plans?.[d]||{type:0}
}
function dayTypes(){planEditor(planFor(day).type)}
function selectMode(type){
  const form=$('#planForm')
  for(const [i,button] of form.querySelectorAll('.dayModes button').entries())button.setAttribute('aria-pressed',i===type)
  $('#cutFields').hidden=!type
  for(const el of form.querySelectorAll('#cutFields input,#cutFields select'))el.disabled=!type
  $('#applyPlan').textContent='Apply '+modes[type]
  form.oninput()
}
function planEditor(type){
  const plan=planFor(day),base=baseGoalsFor(day)
  sheet('Day type · '+friendly(day),'<form id="planForm" onsubmit="return false" data-enter="#applyPlan">'+
    '<div class="dayModes" role="group" aria-label="Day type">'+modes.map((name,i)=>B(name,'selectMode('+i+')')).join('')+'</div>'+
    F('proteinGoal','Protein for this day (g)',plan.proteinGoal,'number','placeholder="Default · '+base.goal+' g"')+
    '<small>Leave blank to use your usual '+base.goal+' g goal.</small>'+
    '<div id="cutFields"><p>Cut target = daily burn minus your deficit. These two values also become your defaults for new Cut days.</p>'+
    calculator()+F('burn','Daily burn (kcal) · editable',plan.burn??S.cutDefaults?.burn??S.adaptiveBurn,'number','required')+
    F('gap','Target deficit (kcal)',plan.gap??S.cutDefaults?.gap,'number','required')+'</div>'+
    '<p id="planFeedback" aria-live="polite"></p></form>',
    '<button type="button" id="applyPlan" class="primary wide"></button>')
  const form=$('#planForm'),isCut=()=>!$('#cutFields').hidden
  function check(){
    const validProtein=!V('proteinGoal')||(+V('proteinGoal')>0&&Number.isFinite(+V('proteinGoal')))
    const validCut=!isCut()||(+V('gap')>0&&+V('burn')>+V('gap')&&Number.isFinite(+V('burn')))
    $('#planFeedback').textContent=!validProtein?'Set a positive protein goal or leave it blank.':
      !validCut?(V('gap')?'Enter a positive deficit smaller than daily burn.':''):
      isCut()?'Intake target · '+fmt(V('burn')-V('gap'))+' kcal':base.cal?'Calorie goal · '+fmt(base.cal)+' kcal':''
    return validProtein&&validCut
  }
  function updateEstimate(apply){
    const estimate=calculateBurn()
    $('#result').textContent=estimate?'Resting '+estimate.rest+' · Daily '+estimate.burn+' kcal':'Complete the adult profile or enter daily burn below.'
    if(apply)$('#burn').value=estimate?.burn??''
  }
  updateEstimate(!!prefill)
  for(const node of form.querySelectorAll('#calc input,#calc select'))node.oninput=()=>updateEstimate(true)
  form.oninput=check
  selectMode(type)
  $('#applyPlan').onclick=()=>{
    if(!ready(form)||!check())return
    const next={...plan,type:isCut()?1:0}
    if(V('proteinGoal'))next.proteinGoal=+V('proteinGoal')
    else delete next.proteinGoal
    if(!change(()=>{
      if(next.type){
        S.cutDefaults={burn:+V('burn'),gap:+V('gap')}
        Object.assign(next,S.cutDefaults)
        if(calculateBurn())S.profile=readProfile()
      }
      S.plans??={}
      S.plans[day]=next
    },modes[next.type]+' applied'))return
    prefill=null
  }
}
function bar(frac,over=false){
  if(frac==null||!S.bars)return ''
  return '<i class="bar'+(over?' over':'')+'"><span style="width:'+Math.max(2,Math.min(100,100*frac))+'%"></span></i>'
}
function cell(cls,label,value,sub,meter,color){
  return '<div class="cell '+cls+'" style="--tone:'+color+'"><span class="label">'+label+'</span><strong>'+value+'</strong><small>'+sub+'</small>'+meter+'</div>'
}
// A compact three-up summary: protein, calories (or the Cut target) and daily CTP.
function summaryFor(plan,a){
  const [c,p,h,f]=total(a),dated=goalsFor(day),g=dated.goal,k=dated.cal,r=p?c/p:null
  const protein=cell('pro',p>g?'Protein over':'Protein left',fmt(Math.abs(g-p))+'<em>g</em>',fmt(p)+' / '+g+'g',bar(p/g),'var(--a)')
  const cue={good:'Good ratio',ok:'Okay ratio',high:'High ratio'}
  const ratio=cell('ctpCell','Daily CTP',p?ctp(c,p):'—',p?cue[tone(r,dated)]:a.length?'No protein yet':'Lower is better','',!p?'#a3aab2':r<=dated.low?'#92efb9':r<=dated.high?'#ffd275':'#ff8888')
  let second,line=''
  if(plan.type===1){
    // Today's intake is partial, so show what's left and the deficit you're on pace
    // for. Burn minus eaten is only an actual deficit for a finished (past) day.
    const target=plan.burn-plan.gap,left=target-c,when=day>date()?1:day<date()||S.dayMarks?.[day]==='complete'?-1:0
    second=cell('cal',c>target?'Over target':'Left to target',fmt(Math.abs(left)),fmt(c)+' / '+fmt(target)+' kcal',bar(c/target,c>target),'#b6a5ff')
    const deficit=plan.burn-Math.max(c,when?c:target)
    const note=when<0?(a.length?(deficit<0?'Surplus '+fmt(-deficit):'Deficit '+fmt(deficit))+' kcal':'Nothing logged'):
      when>0?'Planned deficit '+fmt(plan.gap)+' kcal':
      c<=target?'On pace · '+fmt(plan.gap)+' kcal deficit if you stop at target':(deficit<0?'Projected surplus '+fmt(-deficit):'Projected deficit '+fmt(deficit))+' kcal'
    line='<div class="goalLine">'+B(icon('settings',16)+'Maintenance '+fmt(plan.burn)+' · Deficit goal '+fmt(plan.gap)+' kcal','planEditor(1)','textButton')+'<small>'+note+'</small></div>'
  }else{
    second=cell('cal','Calories',fmt(c),k?fmt(Math.abs(k-c))+(c>k?' over':' left'):'kcal eaten',bar(k?c/k:null,k&&c>k),'#b6a5ff')
  }
  const extra=S.extra?'<small class="macroLine">Carbs '+(h==null?'incomplete':fmt(h)+'g')+' · Fat '+(f==null?'incomplete':fmt(f)+'g')+'</small>':''
  return '<div class="sumHead">'+B(icon(['target','bolt'][plan.type]||'target',15)+modes[plan.type]+icon('next',14),'dayTypes()','dayChip')+extra+'</div>'+
    '<div class="summary'+(a.length?'':' quiet')+'">'+protein+second+ratio+'</div>'+line
}
function dayLabel(d,c){
  const plan=planFor(d)
  if(!plan.type&&!plan.proteinGoal)return ''
  const delta=plan.burn-c,target=plan.burn-plan.gap
  return '<small>'+modes[plan.type]+(plan.type===1&&list(d).length?(d===date()&&S.dayMarks?.[d]!=='complete'?' · '+fmt(Math.abs(target-c))+' kcal '+(c>target?'over target':'to target'):' · '+fmt(Math.abs(delta))+' kcal '+(delta<0?'surplus':'deficit')):'')+(plan.proteinGoal?' · Goal '+plan.proteinGoal+'g':'')+'</small>'
}

// Optional one-time setup via a URL fragment. Remove it before any navigation.
let prefill
function startSetup(){
  const match=location.hash.match(/^#cut=(\d{2,3}),(\d{2}),(\d{2,3})(?:,([mf]),([1-4]))?$/)
  if(!match)return
  history.replaceState(null,'',location.pathname+location.search)
  const [,age,height,weight,sex,level]=match
  prefill={age,ft:Math.floor(height/12),inch:height%12,weight,sex,level}
  planEditor(1)
}
function calculator(){
  const p=prefill||S.profile||{}
  const select=(id,title,choices,current)=>'<label>'+title+'<select aria-label="'+title+'" id="'+id+'"><option value="">Choose</option>'+
    choices.map(([val,name])=>'<option value="'+val+'" '+(val===current?'selected':'')+'>'+name+'</option>').join('')+'</select></label>'
  return '<details id="calc" '+(prefill||!S.cutDefaults?'open':'')+'><summary>Calculate daily burn</summary>'+
    '<div class="grid">'+F('age','Age',p.age)+F('weight','Weight (lb)',p.weight)+F('ft','Height (ft)',p.ft)+F('inch','Inches',p.inch)+'</div>'+
    select('sex','Sex for equation',[['m','Male'],['f','Female']],p.sex)+
    select('level','Typical activity',[['1','Mostly seated'],['2','Light · 1–3 days/week'],['3','Moderate · 3–5 days/week'],['4','Very active · 6–7 days/week']],p.level)+
    '<p id="result" aria-live="polite"></p><small>Mifflin–St Jeor estimates resting burn. Daily burn includes typical activity. Saved on this device when you apply Cut.</small></details>'
}
function readProfile(){
  return Object.fromEntries(['age','ft','inch','weight','sex','level'].map(k=>[k,V(k)]))
}
function calculateBurn(){
  const p=readProfile(),factor=[0,1.2,1.375,1.55,1.725][p.level]
  const rest=10*p.weight*0.45359237+6.25*(12*p.ft+Number(p.inch))*2.54-5*p.age+(p.sex==='m'?5:-161)
  if(!factor||!p.sex||p.age<18||p.age>120||p.ft<1||p.ft>8||p.inch===''||p.inch>=12||p.inch<0||p.weight<=0||rest<=0)return null
  return {rest:Math.round(rest),burn:Math.round(rest*factor)}
}

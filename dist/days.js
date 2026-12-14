const modes=['Regular','Cut','Protein Pack']
function planFor(d){
  return S.plans?.[d]||{type:0}
}
function selectMode(type){
  const previous=planFor(day)
  if(previous.type===type){if(type)planEditor(type);else if(D.open)D.close();return}
  if(type===1&&!S.cutDefaults)return planEditor(type)
  change(()=>{
    S.plans??={}
    S.plans[day]={...previous,type}
    if(type===1&&!previous.burn)Object.assign(S.plans[day],S.cutDefaults)
    if(type===2&&!previous.pack)S.plans[day].pack=S.packGoal||goalsFor(day).goal
  },modes[type]+' selected')
}
function planEditor(type){
  const plan=planFor(day),cut=type===1
  const fields=cut?calculator()+F('burn','Daily burn (kcal) · editable',plan.burn??S.cutDefaults?.burn,'number','required')+
    F('gap','Target deficit (kcal)',plan.gap??S.cutDefaults?.gap,'number','required'):
    F('pack','Protein target (g)',plan.pack??S.packGoal??goalsFor(day).goal,'number','required')
  sheet(modes[type]+' · '+friendly(day),'<form id="planForm" onsubmit="return false" data-enter="#applyPlan">'+
    (cut?'<p>Intake target = daily burn − target deficit. Today shows what’s left; finished days show the actual deficit.</p>':'')+
    fields+'<p id="planFeedback" aria-live="polite"></p><p>Applies to this date and sets the default for new '+modes[type]+' days. Previous dates keep their targets.</p></form>',
    '<button type="button" id="applyPlan" class="primary wide">Apply '+modes[type]+'</button>')
  const form=$('#planForm')
  function check(){
    const valid=cut?+V('gap')>0&&+V('burn')>+V('gap'):+V('pack')>0
    $('#planFeedback').textContent=valid?(cut?'Intake target · '+fmt(V('burn')-V('gap'))+' kcal':''):cut?'Enter a positive deficit smaller than daily burn.':'Set a positive protein goal.'
    return valid
  }
  if(cut){
    function updateEstimate(apply){
      const estimate=calculateBurn()
      $('#result').textContent=estimate?'Resting '+estimate.rest+' · Daily '+estimate.burn+' kcal':'Complete the adult profile or enter daily burn below.'
      if(apply)$('#burn').value=estimate?.burn??''
    }
    updateEstimate(!!prefill)
    for(const node of form.querySelectorAll('#calc input,#calc select'))node.oninput=()=>updateEstimate(true)
  }
  form.oninput=check
  $('#applyPlan').onclick=()=>{
    if(!ready(form)||!check())return
    change(()=>{
      S.plans??={}
      const values=cut?{burn:+V('burn'),gap:+V('gap')}:{pack:+V('pack')}
      if(cut){
        S.cutDefaults=values
        if(calculateBurn())S.profile=readProfile()
        prefill=null
      }
      else S.packGoal=values.pack
      S.plans[day]={...plan,type,...values}
    },modes[type]+' applied')
  }
  if(!cut||V('gap'))check()
}
function modeSwitch(type){
  return '<div class="dayModes" role="group" aria-label="Day type">'+modes.map((name,i)=>
    '<button aria-pressed="'+(i===type)+'" onclick="selectMode('+i+')">'+name+'</button>').join('')+'</div>'
}
// Day type is an occasional choice, so it sits in a chip and opens a small sheet.
function dayTypes(){
  const type=planFor(day).type
  sheet('Day type · '+friendly(day),modeSwitch(type)+
    '<ul class="modeNotes"><li><strong>Regular</strong> Protein and calories against your goals.</li><li><strong>Cut</strong> Daily burn minus a deficit sets the calorie target.</li><li><strong>Protein Pack</strong> A higher protein target for the day, judged with CTP.</li></ul>'+
    (type?B(icon('settings',17)+'Edit '+modes[type]+' targets','planEditor('+type+')','wide'):''))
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
  const [c,p,h,f]=total(a),dated=goalsFor(day),g=plan.type===2?plan.pack:dated.goal,k=dated.cal,r=p?c/p:null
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
    line='<div class="goalLine">'+B(icon('settings',16)+'Burn '+plan.burn+' kcal','planEditor(1)','textButton')+'<small>'+note+'</small></div>'
  }else{
    second=cell('cal','Calories',fmt(c),k?fmt(Math.abs(k-c))+(c>k?' over':' left'):'kcal eaten',bar(k?c/k:null,k&&c>k),'#b6a5ff')
    if(plan.type===2)line='<div class="goalLine">'+B(icon('settings',16)+'Goal '+plan.pack+'g','planEditor(2)','textButton')+'<small>'+fmt(c)+' kcal eaten</small></div>'
  }
  const extra=S.extra?'<small class="macroLine">Carbs '+(h==null?'—':fmt(h)+'g')+' · Fat '+(f==null?'—':fmt(f)+'g')+'</small>':''
  return '<div class="sumHead">'+B(icon(['target','bolt','add'][plan.type]||'target',15)+modes[plan.type]+icon('next',14),'dayTypes()','dayChip')+extra+'</div>'+
    '<div class="summary'+(a.length?'':' quiet')+'">'+protein+second+ratio+'</div>'+line
}
function dayLabel(d,c){
  const plan=planFor(d)
  if(!plan.type)return ''
  const delta=plan.burn-c,target=plan.burn-plan.gap
  return '<small>'+modes[plan.type]+(plan.type===1&&list(d).length?(d===date()&&S.dayMarks?.[d]!=='complete'?' · '+fmt(Math.abs(target-c))+' kcal '+(c>target?'over target':'to target'):' · '+fmt(Math.abs(delta))+' kcal '+(delta<0?'surplus':'deficit')):plan.type===2?' · Goal '+plan.pack+'g':'')+'</small>'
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

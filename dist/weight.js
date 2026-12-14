// Store pounds, including for kg users. Date differences ignore DST.
const weightFactor=unit=>unit==='kg'?.45359237:1
const weightDays=(a,b)=>(Date.parse(b)-Date.parse(a))/86400000
const showWeight=lb=>(lb*weightFactor(S.weightUnit)).toFixed(1)+' '+S.weightUnit
function weightRow(d){
  if(d>date())return ''
  return B('<span>Weight</span><span>'+(S.weights[d]?showWeight(S.weights[d]):'Log weight')+' '+icon('next',16)+'</span>','weightEditor(&quot;'+d+'&quot;)','weightRow')
}
function weightEditor(d){
  if(!isDay(d)||d>date())return
  const prior=S.weights[d]
  let unit=S.weightUnit
  sheet('Weight · '+friendly(d),'<div id="weigh" class="grid">'+F('mass','Body weight',prior?exact(prior*weightFactor(unit)):'','number','required')+
    '<label>Unit'+pick('massUnit',['lb','kg'],unit)+'</label></div><p>One measurement per day. Your 7-day trend appears in Trends.</p>'+
    (prior?B('Remove weight','removeWeight(&quot;'+d+'&quot;)','danger'):''),
    B('Save weight','', 'primary wide" id="saveWeight'))
  $('#massUnit').onchange=()=>{
    const v=+V('mass'),next=V('massUnit')
    if(v>0)$('#mass').value=exact(v*weightFactor(next)/weightFactor(unit))
    unit=next
  }
  $('#saveWeight').onclick=()=>{
    if(!ready('weigh'))return
    const lb=+V('mass')/weightFactor(unit)
    if(!Number.isFinite(lb)||lb<=0)return sheetError('Enter a positive weight.')
    if(!change(()=>{S.weights[d]=lb;S.weightUnit=unit},'Weight saved'))return
  }
}
function removeWeight(d){
  if(!change(()=>{delete S.weights[d]},'Weight removed'))return
}
function weightSeries(){
  const out=[]
  for(const d of Object.keys(S.weights).sort()){
    if(d>date())continue
    const lb=S.weights[d],prev=out.at(-1)
    // EMA alpha 2/(7+1), decaying the prior trend over missed days.
    const trend=prev?lb+(prev.trend-lb)*.75**weightDays(prev.d,d):lb
    out.push({d,lb,trend})
  }
  return out
}
function weightEstimate(points=weightSeries()){
  const end=points.at(-1)
  const start=end&&points.findLast(x=>weightDays(x.d,end.d)>=14)
  if(!start)return null
  // Morning weigh-ins bound the intake period. Do not count the final partial day.
  const days=weightDays(start.d,end.d),intakes={}
  for(const x of S.log){
    if(x.d<start.d||x.d>=end.d||x.c==null||x.planned)continue
    intakes[x.d]=(intakes[x.d]||0)+x.c*x.s
  }
  const amounts=Object.values(intakes)
  if(amounts.length<10)return null
  const avg=amounts.reduce((a,b)=>a+b,0)/amounts.length
  const burn=Math.round(avg-(end.trend-start.trend)*3500/days)
  return Number.isFinite(burn)&&burn>0?{burn,days,count:amounts.length,avg}:null
}
function applyWeightEstimate(){
  const estimate=weightEstimate()
  if(!estimate)return
  const {burn}=estimate,plan=planFor(date())
  if(burn<=Math.max(S.cutDefaults?.gap||0,plan.type===1?plan.gap:0))return toast('Estimate is below the target deficit. Check your logs.',false)
  if(!change(()=>{
    S.adaptiveBurn=burn
    if(S.cutDefaults)S.cutDefaults.burn=burn
    if(plan.type===1)plan.burn=burn
  },'Cut burn updated'))return
}
function weightPanel(){
  const series=weightSeries(),last=series.at(-1)
  const points=series.filter(x=>x.d>=date(1-span)),estimate=weightEstimate(series)
  let chart=''
  if(points.length>1){
    const values=points.map(x=>x.trend),min=Math.min(...values),max=Math.max(...values)
    const xy=points.map(x=>[4+312*weightDays(date(1-span),x.d)/(span-1),36-(x.trend-(min+max)/2)*56/Math.max(1,max-min)])
    chart='<svg class="weightPlot" viewBox="0 0 320 72" aria-label="Weight trend over '+span+' days" role="img"><polyline points="'+xy.join(' ')+'" stroke="currentColor" stroke-width="2" fill="none"/>'+xy.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="3" fill="currentColor"/>').join('')+'</svg><header><small>'+friendly(date(1-span))+'</small><small>Today</small></header>'
  }
  const current=planFor(date()).type===1?planFor(date()).burn:S.cutDefaults?.burn??S.adaptiveBurn
  return '<section class="weightPanel">'+weightRow(date())+(last?'<small>7-day trend · '+friendly(last.d)+'</small><strong>'+showWeight(last.trend)+'</strong>'+chart+
    (estimate?'<p>Estimated burn · '+estimate.burn+' kcal/day</p><small>Based on '+fmt(estimate.avg)+' kcal/day across '+estimate.count+' logged days and '+estimate.days+' days of weight change. Partial logs can skew this estimate.</small>'+
    (current===estimate.burn?'<p>Matches your Cut burn</p>':'<p>Applies to today’s Cut and new Cut days.</p>'+B('Update burn to '+estimate.burn+'?','applyWeightEstimate()','wide primary applyBurn')):
    '<p>To estimate daily burn, record weights at least 14 days apart and log food on 10 days between them.</p>'):'')+'</section>'
}

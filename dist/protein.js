// A small offline slice of foods.json. Keep portions, macros and references in
// sync with the full index (checked by protein.test.cjs). Only shorten titles.
const stapleRows=[
  ["Grilled chicken breast, skinless","",176.0,29.62,0.0,5.45,2705968,[["1 medium breast",120.0],["1 cup, cooked, diced",135.0],["1 small breast",105.0],["1 large breast",135.0],["1 small or thin slice",30.0]]],
  ["Greek yogurt, plain nonfat","",59.0,10.19,3.6,0.39,170894,[["1 container",170.0]]],
  ["Egg, boiled or poached","",143.0,12.4,0.96,9.96,2707154,[["1 egg",50.0],["1 cup",135.0],["1 slice",5.0]]],
  ["Tofu, firm","",78.0,9.04,2.85,4.17,172448,[["0.5 cup",126.0],["0.25 block",81.0],["0.2 block",91.0]]],
  ["Cottage cheese, low fat","",82.0,11.0,4.31,2.3,2705756,[["1 cup",226.0]]],
  ["Light tuna in water, drained, no salt","",116.0,25.51,0.0,0.82,171986,[["3 oz",85.0],["1 can",165.0]]],
  ["Edamame, cooked","",140.0,11.54,8.63,7.58,2707436,[["1 cup",160.0],["1 pod, yields",2.0]]],
  ["Lentils, cooked without added fat","",115.0,8.97,20.01,0.38,2707425,[["1 cup",180.0],["1 oz dry, yield after cooking",70.0]]],
  ["Salmon, baked or broiled","",274.0,25.4,0.01,18.4,2706286,[["1 small/regular fillet",140.0],["1 large fillet",210.0],["1 steak",210.0],["1 cup",135.0],["1 oz yields",20.0]]],
  ["Shrimp, steamed or boiled","",90.0,17.19,1.15,1.28,2706363,[["3 oz",85.05],["1 tiny shrimp",5.0],["1 small/medium shrimp",10.0],["1 large/jumbo shrimp",15.0],["1 prawn",20.0],["1 cup",135.0]]],
  ["Skim milk","",34.0,3.43,4.92,0.08,2705388,[["1 cup",244.0],["1 fl oz",30.5]]],
  ["Egg white, cooked without added fat","",52.0,10.67,2.35,0.0,2707170,[["1 egg white",33.0],["1 cup",135.0]]],
]

function stapleFoods(){return stapleRows.map(r=>usdaFood(r,{}))}
function proteinBudget(d,a=list(d)){
  const [c,p]=total(a),g=goalsFor(d),plan=planFor(d)
  const cap=plan.type===1?plan.burn-plan.gap:g.cal||Infinity
  return {c,p,g,need:g.goal-p,left:cap-c}
}
function proteinChip(d,a){
  if(d!==date())return ''
  const {need,left}=proteinBudget(d,a)
  if(need<=0)return ''
  const budget=left===Infinity?'': ' · '+Math.max(0,Math.floor(left))+' kcal left'
  return B(icon('target',18)+'<span>Hit my protein<small>'+Math.ceil(need)+' g to go'+budget+'</small></span>'+icon('next',16),'proteinHelp()','proteinChip')
}
function proteinPicks(left){
  const seen=new Set()
  const ranked=foods=>foods.filter(x=>{
    const key=foodKey(x)
    if(x.type==='meal'||x.u==='meal'||!(x.p*x.s>0)||!(x.c>=0&&x.c*x.s<=left)||seen.has(key))return false
    seen.add(key)
    return true
  }).sort((x,y)=>y.p*y.s-x.p*x.s||x.c*x.s-y.c*y.s)
  return [ranked([...frequents(Infinity),...S.saved]).slice(0,8),ranked(stapleFoods()).slice(0,6)]
}
function proteinHelp(){
  // The dashboard action is explicitly for today, even during late-night logging.
  const d=date(),{c,p,g,need,left}=proteinBudget(d)
  const [personal,staples]=proteinPicks(left),choices=[...personal,...staples]
  const group=(title,foods,offset)=>!foods.length?'':'<h3>'+title+'</h3><div class="list">'+foods.map((x,i)=>{
    const kcal=x.c*x.s,protein=x.p*x.s
    const unit=x.s===1&&x.um?x.u:x.s===1&&x.measures?x.u:amountText(x)
    return '<div class="row proteinPick"><div><strong>'+esc(x.n)+'</strong><small>'+esc(unit)+'</small>'+
      '<small><b>+'+(protein<.5?'&lt;1':fmt(protein))+' g</b> protein · '+fmt(kcal)+' kcal</small></div>'+
      '<div class="projection"><small>Day CTP</small>'+ctp(c+kcal,p+protein,g)+'</div>'+
      '<button type="button" class="tool circle plus" aria-label="Log '+esc(x.n)+'" data-choice="'+(i+offset)+'">'+icon('add')+'</button></div>'
  }).join('')+'</div>'
  sheet('Hit my protein','<p>'+Math.ceil(need)+' g to go'+(left===Infinity?'':' · '+Math.max(0,Math.floor(left))+' kcal left')+'</p>'+
    (choices.length?'<label class="proteinDest">Today'+pick('proteinMeal',meals,meal())+'</label>'+
      group('Frequent & saved',personal,0)+group('USDA staples',staples,personal.length):
      '<p>None of these portions fit the calories left today.</p>'))
  for(const btn of D.querySelectorAll('[data-choice]'))btn.onclick=()=>{
    const x={...asNew(choices[+btn.dataset.choice]),d,m:V('proteinMeal'),t:Date.now()}
    delete x.times
    delete x.planned
    if(date()!==d||x.c*x.s>proteinBudget(d).left)return sheetError('Your day changed. Reopen suggestions.')
    if(S.review)return edit(x)
    if(!change(()=>S.log.push(x),'Added '+x.n+' to '+x.m.toLowerCase()))return
  }
}

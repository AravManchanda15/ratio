// Keep the two public data files independent. The smaller one can answer first.
// This factory also runs in short batches on the main thread if workers are blocked.
function foodIndex(reply){
  const index=[],unavailable=[]
  // Surface a familiar preparation before similarly named products, condiments or side dishes.
  const staples={
    'sour cream':2705614,
    almond:2707486,oat:2708489,yogurt:171284,chip:2709422,hamburger:2706920,'boiled egg':2707154,
    sushi:2708959,bean:173735,pb:172470,egg:2707154, pizza:2708614, 'cheese pizza':2708614, 'pizza cheese':2708614,
    pancake:2708299,tofu:172475,tuna:2706311,rice:2708408,'white rice':2708408,
    'brown rice':2708414, 'chicken breast':2705956,chicken:2705956, oatmeal:2708381,
    milk:2705385,'cottage cheese':2705756,'greek yogurt':2705423,
    salmon:2706287, bread:2707598, fry:2709458,apple:2709215,avocado:2709223,
    'ground beef':2705854, steak:2705824, cheeseburger:2706889, pasta:2708357,
    spaghetti:2708357, ramen:2709153,'ramen noodle':2709152,'chicken ramen':2709155,'ramen chicken':2709155,
    'beef ramen':2709154,'ramen beef':2709154
  }
  let latest=null,ready=0
  function words(s){
    return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g,'').replace(/[^a-z0-9]+/g,' ')
      .replace(/\b(ramyun|ramyeon)\b/g,'ramen')
      .replace(/\b(fries)\b/g,'fry').replace(/\b([a-z]{3,})s\b/g,'$1')
      .replace(/\b(with|from|and|the|of|a|in)\b/g,' ').replace(/\s+/g,' ').trim()
  }
  // A proprietary item can have USDA neighbors even when the brand has no
  // matching label. These terms only control discovery, never nutrient values.
  function alternatives(text){
    const dish=words(text)
    if(/\d|\b(no|without|vegan|vegetarian|gluten|free|diet|double|extra|allergy|allergen|halal|kosher|dairy|nut|keto|low)\b/.test(words(text)))return {dish:'',expanded:'',family:[],focus:[]}
    const expanded=dish
      .replace(/\bques[ao]rito\b/g,'cheese burrito')
      .replace(/\bcrunch ?wrap\b/g,'taco wrap')
      .replace(/\b(?:big mac|whopper|quarter pounder)\b/g,'hamburger')
      .replace(/\bmcchicken\b/g,'chicken sandwich')
      .replace(/\bmcnugget\b/g,'chicken nugget')
      .replace(/\bmcmuffin\b/g,'egg sandwich')
      .replace(/\bchalupa\b/g,'taco')
      .replace(/\b(?:harvest|crispy rice) bowl\b/g,'chicken salad')
    const types=expanded.match(/\b(?:burrito|taco|quesadilla|nacho|wrap|burger|hamburger|cheeseburger|sandwich|nugget|pizza|salad|soup|pasta|ramen|noodle|bagel|muffin|pancake|waffle|donut|doughnut|smoothie|milkshake|latte|coffee|sushi|wing|fry|steak|bowl|rice|cookie|brownie)\b/g)||[]
    const primary=types.at(-1)
    const family=primary&&['cheeseburger','hamburger','burger'].includes(primary)?['hamburger','cheeseburger','burger']:
      primary==='wrap'&&types.includes('taco')?['wrap','taco']:primary?[primary]:[]
    const focus=expanded.split(' ').filter(t=>t.length>=3&&!family.includes(t))
    return {dish,expanded,family,focus}
  }
  function run(){
    if(!latest)return
    const {q,seq,filter,limit,relatedQuery}=latest
    const needle=words(q)
    const tokens=needle.split(' ')
    const hits=[],near=[]
    const {dish,expanded,family,focus}=alternatives(relatedQuery??q)
    const other=dish.length>=3&&dish!==needle
    const exactDish=other?dish.split(' '):[]
    if(needle.length>=2)for(const item of index){
      if(filter&&item.kind!==filter)continue
      const best=staples[needle]===item.row[6]
      const base=(item.kind==='brand'?0.65:0)+item.length/220
      if(best||tokens.every(t=>item.key.includes(t))){
        const rank=best?-5:(item.exact===needle?0:item.key.startsWith(' '+needle+' ')?1:item.key.includes(' '+needle+' ')?2:3)+base
        hits.push({rank,item})
        continue
      }
      const full=other&&exactDish.every(t=>item.key.includes(' '+t+' '))
      if(!full&&!family.some(t=>item.key.includes(' '+t+' ')))continue
      const shared=focus.filter(t=>item.key.includes(' '+t+' ')).length
      const side=/\b(?:seasoning|mix|kit|shell|sauce|dressing|tortilla|flavor)\b/.test(item.exact)
      const rank=(full?-20:0)+(side?8:0)-shared*2+(item.exact.includes(expanded)?-1:0)+base
      near.push({rank,item})
    }
    hits.sort((a,b)=>a.rank-b.rank)
    near.sort((a,b)=>a.rank-b.rank)
    const rows=hits.slice(0,limit).map(x=>x.item.row)
    // Reserve space for alternatives even when a brand has plenty of hits.
    const related=near.slice(0,latest.relatedLimit||10).map(x=>x.item.row)
    reply({seq,total:hits.length,rows,related,relatedTotal:near.length,ready,unavailable,count:index.length})
  }
  async function load(file,kind){
    try{
      const res=await fetch(file)
      if(!res.ok)throw Error()
      const rows=await res.json()
      for(let i=0;i<rows.length;i++){
        const row=rows[i]
        const key=words(row[0]+' '+row[1])
        index.push({exact:key,key:' '+key+' '+key.replaceAll(' ',''),kind,row,length:row[0].length})
        if(i%4000===3999)await new Promise(r=>setTimeout(r,0))
      }
    }catch{unavailable.push(kind)}
    ready++
    run()
  }
  load('foods.json','generic')
  load('branded.json','brand')
  return msg=>{latest=msg;run()}
}
if(typeof document==='undefined'&&typeof self!=='undefined'){
  const searchIndex=foodIndex(data=>self.postMessage(data))
  self.onmessage=e=>searchIndex(e.data)
}

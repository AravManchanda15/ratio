// Sweetgreen ingredient estimates per listed portion, not whole dishes.
// The five main portions also match the restaurant's ingredient weights at
// https://www.sweetgreen.com/nutrition/bentonville/ . Location and recipe may vary.
const proteinPortions = [
  {id:'chicken',name:'Roasted chicken',c:110,p:23,h:0,f:3,unit:'100 g',source:'https://www.fatsecret.com/calories-nutrition/sweetgreen/roasted-chicken',estimate:true},
  {id:'blackened',name:'Blackened chicken',c:150,p:20,h:1,f:6,unit:'105 g',source:'https://www.fatsecret.com/calories-nutrition/sweetgreen/blackened-chicken',estimate:true},
  {id:'steak',name:'Caramelized garlic steak',c:220,p:25,h:2,f:13,unit:'104 g',source:'https://www.fatsecret.com/calories-nutrition/sweetgreen/caramelized-garlic-steak-super-premium-ingredients',estimate:true},
  {id:'salmon',name:'Miso glazed salmon',c:240,p:23,h:2,f:15,unit:'117 g',source:'https://www.fatsecret.com/calories-nutrition/sweetgreen/miso-glazed-salmon-super-premium-ingredients',estimate:true},
  {id:'tofu',name:'Roasted tofu',c:130,p:9,h:3,f:10,unit:'101 g',source:'https://www.fatsecret.com/calories-nutrition/sweetgreen/roasted-tofu',estimate:true},
  {id:'egg',name:'Hard-boiled egg',c:70,p:7,h:1,f:5,unit:'50 g',source:'https://www.fatsecret.com/calories-nutrition/sweetgreen/hard-boiled-egg',estimate:true}
]

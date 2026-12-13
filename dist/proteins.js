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

// Assumed extra weights, using USDA nutrient density. Adjustable in the review sheet.
const generalPortions=[
  {
    "id": "seasoned",
    "name": "Seasoned beef",
    "grams": 56,
    "unit": "56 g",
    "estimate": true,
    "source": "https://fdc.nal.usda.gov/food-details/2706393/nutrients",
    "c": 94.64,
    "p": 7.99,
    "h": 0.72,
    "f": 6.37,
    "per100": {
      "c": 169.0,
      "p": 14.27,
      "h": 1.28,
      "f": 11.38
    }
  },
  {
    "id": "beef",
    "name": "Ground beef",
    "grams": 85,
    "unit": "85 g",
    "estimate": true,
    "source": "https://fdc.nal.usda.gov/food-details/2705854/nutrients",
    "c": 221.85,
    "p": 21.72,
    "h": 0.0,
    "f": 14.3,
    "per100": {
      "c": 261.0,
      "p": 25.55,
      "h": 0.0,
      "f": 16.82
    }
  },
  {
    "id": "poultry",
    "name": "Chicken breast",
    "grams": 85,
    "unit": "85 g",
    "estimate": true,
    "source": "https://fdc.nal.usda.gov/food-details/2705956/nutrients",
    "c": 136.85,
    "p": 25.69,
    "h": 0.0,
    "f": 2.99,
    "per100": {
      "c": 161.0,
      "p": 30.22,
      "h": 0.0,
      "f": 3.52
    }
  },
  {
    "id": "sirloin",
    "name": "Steak",
    "grams": 85,
    "unit": "85 g",
    "estimate": true,
    "source": "https://fdc.nal.usda.gov/food-details/2705824/nutrients",
    "c": 194.65,
    "p": 22.95,
    "h": 0.0,
    "f": 10.95,
    "per100": {
      "c": 229.0,
      "p": 27.0,
      "h": 0.0,
      "f": 12.88
    }
  },
  {
    "id": "pulled",
    "name": "Pork shoulder",
    "grams": 85,
    "unit": "85 g",
    "estimate": true,
    "source": "https://fdc.nal.usda.gov/food-details/167850/nutrients",
    "c": 226.95,
    "p": 21.31,
    "h": 0.0,
    "f": 15.04,
    "per100": {
      "c": 267.0,
      "p": 25.07,
      "h": 0.0,
      "f": 17.69
    }
  },
  {
    "id": "shrimp",
    "name": "Shrimp",
    "grams": 85,
    "unit": "85 g",
    "estimate": true,
    "source": "https://fdc.nal.usda.gov/food-details/2706363/nutrients",
    "c": 76.5,
    "p": 14.61,
    "h": 0.98,
    "f": 1.09,
    "per100": {
      "c": 90.0,
      "p": 17.19,
      "h": 1.15,
      "f": 1.28
    }
  },
  {
    "id": "fish",
    "name": "Salmon",
    "grams": 85,
    "unit": "85 g",
    "estimate": true,
    "source": "https://fdc.nal.usda.gov/food-details/2706287/nutrients",
    "c": 220.15,
    "p": 22.03,
    "h": 0.0,
    "f": 14.01,
    "per100": {
      "c": 259.0,
      "p": 25.92,
      "h": 0.0,
      "f": 16.48
    }
  },
  {
    "id": "turkey",
    "name": "Turkey breast",
    "grams": 85,
    "unit": "85 g",
    "estimate": true,
    "source": "https://fdc.nal.usda.gov/food-details/171501/nutrients",
    "c": 107.1,
    "p": 18.84,
    "h": 0.0,
    "f": 2.94,
    "per100": {
      "c": 126.0,
      "p": 22.16,
      "h": 0.0,
      "f": 3.46
    }
  },
  {
    "id": "firm",
    "name": "Firm tofu",
    "grams": 85,
    "unit": "85 g",
    "estimate": true,
    "source": "https://fdc.nal.usda.gov/food-details/172475/nutrients",
    "c": 122.4,
    "p": 14.68,
    "h": 2.36,
    "f": 7.41,
    "per100": {
      "c": 144.0,
      "p": 17.27,
      "h": 2.78,
      "f": 8.72
    }
  },
  {
    "id": "beans",
    "name": "Black beans",
    "grams": 85,
    "unit": "85 g",
    "estimate": true,
    "source": "https://fdc.nal.usda.gov/food-details/173735/nutrients",
    "c": 112.2,
    "p": 7.53,
    "h": 20.15,
    "f": 0.46,
    "per100": {
      "c": 132.0,
      "p": 8.86,
      "h": 23.71,
      "f": 0.54
    }
  },
  {
    "id": "boiled",
    "name": "Egg",
    "grams": 50,
    "unit": "50 g",
    "estimate": true,
    "source": "https://fdc.nal.usda.gov/food-details/2707154/nutrients",
    "c": 71.5,
    "p": 6.2,
    "h": 0.48,
    "f": 4.98,
    "per100": {
      "c": 143.0,
      "p": 12.4,
      "h": 0.96,
      "f": 9.96
    }
  },
  {
    "id": "sausage",
    "name": "Pork sausage",
    "grams": 35,
    "unit": "35 g",
    "estimate": true,
    "source": "https://fdc.nal.usda.gov/food-details/2706191/nutrients",
    "c": 113.75,
    "p": 6.49,
    "h": 0.5,
    "f": 9.54,
    "per100": {
      "c": 325.0,
      "p": 18.53,
      "h": 1.42,
      "f": 27.25
    }
  },
  {
    "id": "bacon",
    "name": "Bacon",
    "grams": 20,
    "unit": "20 g",
    "estimate": true,
    "source": "https://fdc.nal.usda.gov/food-details/2705885/nutrients",
    "c": 96.8,
    "p": 7.48,
    "h": 0.38,
    "f": 7.16,
    "per100": {
      "c": 484.0,
      "p": 37.41,
      "h": 1.9,
      "f": 35.8
    }
  }
]

import numpy as np,pandas as pd,json,re,os,collections
x=pd.read_pickle('candidates.pkl')
x.category=x.category.fillna('Other')
def simplify(n,b):
 n=n.strip(', ')
 n=re.sub(r'^'+re.escape(b)+r'[, ]+','',n,flags=re.I).strip(', ') or n
 segs=n.split(', ')
 while len(segs)>1 and segs[-1].casefold() in ', '.join(segs[:-1]).casefold():
  segs.pop()
 n=', '.join(segs)
 return n
x['short']=[simplify(a,b) for a,b in zip(x.name,x.brand)]
x['key']=x.short.str.lower().str.replace(r'[^a-z0-9]','',regex=True)
x=x[x.key.str.len().gt(1)&x.maker.str.len().gt(0)&~x.name.str.contains(r'\b(?:cases? of|shelf display|pallet|sample only|case pack|food service|foodservice)\b',case=False)&(x.k*x.g>=3*100)]
x=x.drop_duplicates(['maker','key'])
x['tokens']=x.short.str.lower().str.findall(r'[a-z0-9]+').apply(lambda words:' '.join(sorted(set(words))))
x=x.drop_duplicates(['maker','tokens'])
x['ramen']=x.name.str.contains(r'\b(?:ramen|ramyun|ramyeon|ramyun|buldak|yakisoba|tonkotsu|cup noodles|instant noodle[s]?)\b',case=False)|x.brand.str.contains('maruchan|nissin|nongshim|samyang',case=False)
x['pizza']=x.name.str.contains(r'\bpizzas?\b',case=False)
x['important']=x.maker.str.contains('traderjoe|costco|kirkland|optimumnutrition|greatvalue|wegmans|questnutrition|onebrands|siggi|oikos|pureprotein|chobani|dannon|fage|fairlife|premierprotein|musclemilk|clifbar|rxbar|legendaryfoods|sargento|daveskillerbread|annieshomegrown|teddie|amys|tattooedchef|banza|bibigo|kodiak|kashi|cheerios|lennylarry|gardein|beyondmeat|impossiblefoods|stouffer|lean[c]?uisine|healthychoice|applegate|tyson|justbare|barebells|oscar[m]?ayer|boarshead|morningstarfarms|perdue|missionfoods|goodgather|benjerry|nutella|jif|skippy|reeses|kellogg|quakeroats|oreo|generalmills|campbells|cheetos|doritos|gerber|hershey|sweetgreen|chipotle|starbucks|traderjoes|wholefoods|bonappetit|hotpocket|siggis|birdseye|r[a]?os|tillamook|orgain|proteinbar')
x['protein']=x.short.str.contains(r'\b(?:protein|whey|greek yogurt|cottage cheese|chicken|tuna|turkey|tofu|salmon|lentil|edamame|egg white|sushi|birria|pho|burrito|pad thai|teriyaki|rotisserie|dumpling|gyoza|curr[y]|steak|tikka|kimchi|wonton|soba|rice bowl)s?\b',case=False)
rng=np.random.default_rng(401)
x['score']=rng.random(len(x))+.22*x.protein+.23*x.important+.09*(x.date>'2022')+.04*(x.date>'2023')-x.short.str.len()/1400
x=x.sort_values('score',ascending=False)
x['order']=x.groupby('category').cumcount()
x['brandrank']=x.groupby('maker').cumcount()
x['namerank']=x.groupby('key').cumcount()
x['score']+=np.minimum(np.maximum(0,50-x.order)/150,.33)-np.minimum(x.namerank*.17,.65)-np.minimum(x.brandrank*.00022,.27)
x['score']+=2*x.ramen+2*x.pizza
x=x.sort_values('score',ascending=False).head(76000)
def num(v):return int(v) if int(v)==v else round(float(v),4)
def clean(n):
 if n.isupper():
  n=re.sub(r"(['’])S\b",r"\1s",n.title())
  n=re.sub(r'\b(?:Bbq|Bl[t]|Usa|Usda|Gmo|Pbj|M&M|Kfc|Blt|Xl|Bpa|Ipa|Pb|B12|Dha|Pb&J)\b',lambda m:m[0].upper(),n)
 return n
def row(t):
 return [clean(t.short),clean(t.brand),*[num(v) for v in (t.k,t.p,t.h,t.f)],int(t.fdc_id),num(round(t.g,2))]
data=[row(t) for t in x.itertuples()]
assert len({a[6] for a in data})==len(data)
assert len(set(tuple(a[:2]) for a in data))==len(data)
with open('new.json','w') as f:json.dump(data,f,ensure_ascii=False,separators=(',',':'),allow_nan=False)
print(x.category.nunique(),x.maker.nunique(),x.pizza.sum(),x.ramen.sum(),x.short.str.contains(r'\bramen\b',case=False).sum())
print(x.category.value_counts()[:16]);print(x.brand.value_counts()[:20]);print(data[:8]);print(data[-6:]);print(os.path.getsize('new.json'))
os.replace('new.json','foods.json')

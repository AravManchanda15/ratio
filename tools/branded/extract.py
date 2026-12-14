# Rebuild dist/branded.json (run in a scratch folder, not inside the repo):
#  1. Download the FDC "Branded Foods" CSV zip from https://fdc.nal.usda.gov/download-datasets/
#     and save it as source.zip in the scratch folder.
#  2. python3 <repo>/tools/branded/extract.py   -> food_nutrient.pkl, food.pkl, branded_food.pkl
#  3. python3 <repo>/tools/branded/prep.py      -> candidates.pkl (validity, de-duplication by GTIN)
#  4. PYTHONPATH=<repo>/tools/branded python3 <repo>/tools/branded/final.py -> foods.json (76k rows, deterministic)
#  5. cp foods.json <repo>/dist/branded.json and run npm test plus the search harness.
# tools/branded/clean.py alone cleans an existing branded.json in place (names, brands, SKU clones).
import pandas as pd,zipfile,time,os
from concurrent.futures import ProcessPoolExecutor
def read(f):
 start=time.time()
 z=zipfile.ZipFile("source.zip")
 handle=z.open([n for n in z.namelist() if n.endswith('/'+f+'.csv')][0])
 if f=='food_nutrient':
  data=pd.concat(part[part.nutrient_id.isin([1008,1003,1004,1005])] for part in pd.read_csv(handle,usecols=[1,2,3],chunksize=500000))
  data=data.drop_duplicates(['fdc_id','nutrient_id']).pivot(index='fdc_id',columns='nutrient_id',values='amount')
 elif f=='food':
  data=pd.read_csv(handle,usecols=[0,2,4],index_col=0)
 else:
  data=pd.read_csv(handle,usecols=[0,1,2,4,7,8,10,15,16],index_col=0,dtype={'gtin_upc':'str'})
  print(data.serving_size_unit.value_counts())
  # Keep gram and millilitre servings (FDC also uses GDSN codes GRM and MLT). Branded
  # nutrients are per 100 g or per 100 mL to match, so serving x per-100 gives label totals.
  data['unit']=data.serving_size_unit.str.lower().map({'g':'g','grm':'g','gm':'g','ml':'ml','mlt':'ml'})
  data=data[data.unit.notna() & (data.market_country=='United States') & data.discontinued_date.isna() & (data.serving_size>0) & (data.serving_size<1500)].copy()
  data.brand_name=data.brand_name.fillna(data.brand_owner)
  data=data.drop(columns=['market_country','serving_size_unit','discontinued_date','brand_owner'])
 data.to_pickle(f+'.pkl')
 print(f,len(data),time.time()-start,flush=True)
with ProcessPoolExecutor(3) as pool:list(pool.map(read,['food_nutrient','food','branded_food']))

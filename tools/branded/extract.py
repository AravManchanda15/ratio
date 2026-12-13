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
  data=data[(data.serving_size_unit.str.lower()=='g') & (data.market_country=='United States') & data.discontinued_date.isna() & (data.serving_size>0) & (data.serving_size<1500)].copy()
  data.brand_name=data.brand_name.fillna(data.brand_owner)
  data=data.drop(columns=['market_country','serving_size_unit','discontinued_date','brand_owner'])
 data.to_pickle(f+'.pkl')
 print(f,len(data),time.time()-start,flush=True)
with ProcessPoolExecutor(3) as pool:list(pool.map(read,['food_nutrient','food','branded_food']))

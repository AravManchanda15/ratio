"""Prepare static FoodData Central data for in-app search.

Download FoodData_Central_sr_legacy_food_csv_2018-04.zip and
FoodData_Central_survey_food_csv_2024-10-31.zip from
https://fdc.nal.usda.gov/download-datasets/ as sr.zip and fndds.zip.
Run python build_foods.py /path/to/downloads. Nutrient values per 100 g.
FNDDS "Quantity not specified" is USDA's typical NHANES serving; it is kept as
"Typical serving". tools/foods_postprocess.py then cleans names, picks the
default portion and writes dist/foodwords.js (it can also run alone on an
existing foods.json when the zips are not available).
"""
import csv, io, json, re, sys, zipfile
from pathlib import Path
from collections import defaultdict
sys.path.insert(0, str(Path(__file__).resolve().parent / 'tools'))
import foods_postprocess

def rows(z,name):
    f=next(n for n in z.namelist() if n.endswith('/'+name+'.csv'))
    with z.open(f) as stream:
        yield from csv.DictReader(io.TextIOWrapper(stream,encoding='utf-8-sig'))

data=[]
for table,ids in [('fndds',['208','203','205','204']),('sr',['1008','1003','1005','1004'])]:
    with zipfile.ZipFile(Path(sys.argv[1])/(table+'.zip')) as z:
        nutrients=defaultdict(dict)
        for r in rows(z,'food_nutrient'):
            if r['nutrient_id'] in ids and r['amount']:
                nutrients[r['fdc_id']][r['nutrient_id']]=float(r['amount'])
        portions=defaultdict(list)
        for r in sorted(rows(z,'food_portion'),key=lambda x:int(x['seq_num'] or '99')):
            if table=='sr':
                label=(r['amount']+' '+r['modifier']).strip()
            else:label=r['portion_description']
            if label and re.match(r'quantity not specified',label,re.I):label='Typical serving'
            if not r['gram_weight'] or not label or len(label)>49 or foods_postprocess.JUNK.search(label) or 'not specified' in label.lower():continue
            grams=float(r['gram_weight'])
            if 1<=grams<2500 and label!='1 g':
                portions[r['fdc_id']].insert(0,[label,grams]) if label=='Typical serving' else portions[r['fdc_id']].append([label,grams])
        for r in rows(z,'food'):
            key=r['fdc_id']
            macros=[nutrients[key].get(n) for n in ids]
            if None in macros[:2] or any(v!=None and v<0 for v in macros):continue
            name=r['description'].replace(', NFS',', unspecified').strip()
            if name.startswith('Ramen bowl, unspecified'):name='Ramen bowl'
            data.append([name,'',*macros,int(key),portions[key][:6]])
data=foods_postprocess.process(data)
foods_postprocess.write(data)
print(len(data))

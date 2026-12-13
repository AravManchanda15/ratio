"""Build static restaurant index. Pass a folder with downloaded source documents.
sg = Sweetgreen menu HTML, sg3 = Bentonville nutrition HTML, cfa = Chick-fil-A
nutrition HTML, cava.txt = CAVA nutrition pdf via pdftotext -layout, ff = OpenIntro CSV.
"""
from pathlib import Path
import csv, html, json, re, sys
root=Path(sys.argv[1])
read=lambda file:(root/file).read_text()
menus={}
def register(brand, url, archive=False):
    rows=[]
    menus[brand]=dict(source=url,archive=archive,rows=rows)
    return rows

sg=register('Sweetgreen','https://www.sweetgreen.com/menu')
regional='https://www.sweetgreen.com/nutrition/bentonville/'
guide={}
for row in re.findall(r'<tr.*?</tr>', read('sg3'), re.S):
    title=re.search(r'<th scope="row">([^<]+)',row)
    if title:
        fields=dict(re.findall(r'<td data-label="([^"]+)">([^<]+)',row))
        guide[html.unescape(title[1])]=[int(fields[k].replace(',','')) for k in ('Calories','Protein (g)','Carbs (g)','Fat (g)')]
for group in read('sg').split('class="menu-list__title">')[1:]:
    cat=html.unescape(group.split('<')[0])
    if cat=='The Pawnee Wraps Department':cat='Wraps'
    for article in re.findall('<article.*?</article>',group,re.S):
        name=re.search('menu-item__title">([^<]+)',article)
        if not name:continue
        n=html.unescape(name[1])
        fields={k:int(v) for v,k in re.findall('stat-list__number">([0-9]+)G?</span>\\s*<span class="menu-item__stat-list__title">([^<]+)',article)}
        if 'Protein' in fields:
            sg.append([n,cat,*[fields[k] for k in ('Calories','Protein','Carbs','Fat')]])
        else:
            alias={'Open Water Still Water':'Still Water','Open Water Sparkling Water':'Sparkling Water','Harney + Sons Organic Lemonade':'Harney & Sons Organic Lemonade','Jasmine Green Tea':'Organic Jasmine Green Tea'}
            title=alias.get(n,n)
            if title in guide and guide[title][0]==fields['Calories']:
                sg.append([title,cat,*guide[title],regional])
            else:
                # Leave unknown protein blank. Require user to supply it before logging.
                sg.append([n,cat,fields['Calories'],None,fields.get('Carbs'),fields.get('Fat')])
sg.sort(key=lambda x:['Bowls','Salads','Warm Plates','Wraps','Featured',"Kids' Meals",'Sides','Sweets','Drinks'].index(x[1]))
assert len(sg)==48 and sg[0][0]=='Harvest Bowl'
cava=register('CAVA','https://assets.ctfassets.net/kugm9fp9ib18/Ki4gri5pvT2rtPcjBQPjR/c78bed9be8448e2ab700f440f6faa83e/KT6_26_AN_ANGUIDE_RETAIL_T_MKTAN11724.pdf')
for line in read('cava.txt').split('\fAllergen Guide')[0].splitlines():
    line=' '.join(line.split())
    if re.fullmatch('[A-Z +*]+',line):
        cat=line.strip('*').title().replace('Curated ','')
    values=line.rsplit(' ',11)
    if len(values)==12 and all(re.fullmatch(r'[0-9.]+',v) for v in values[1:]):
        cava.append([values[0],cat,*[float(values[i]) for i in (1,11,8,3)]])
cfa=register('Chick-fil-A','https://www.chick-fil-a.com/nutrition-allergens')
table,_=json.JSONDecoder().raw_decode(read('cfa').split('"nutrition-allergens-table-store":{"activeTableData":')[1])
for group in table:
    cat=group['menu']
    if cat.startswith(('Trays','Catering')):continue
    for parent in group['items']:
        for item in parent['sub_items'] or [parent]:
            fields={f['label']:f['value'] for f in item['fields']}
            n=html.unescape(item['title']).replace('®','').replace('™','').replace('Chick-fil-A ','').strip()
            if n.startswith("Gallon"):continue  # label only specifies a single cup
            x=[n,cat,*[fields[k] for k in ('Calories','Protein (g)','Carbohydrates (g)','Fat (g)')],None,fields['Serving Size']]
            if x not in cfa:cfa.append(x)
cfa.sort(key=lambda x:x[1] not in ('Entrées','Salads'))

for row in csv.DictReader((root/'ff').open()):
    if row['restaurant']=='Chick Fil-A':continue
    brand={'Mcdonalds':"McDonald's",'Arbys':"Arby's"}.get(row['restaurant'],row['restaurant'])
    if brand not in menus:register(brand,'https://www.openintro.org/data/index.php?data=fastfood',True)
    macros=[None if row[k]=='NA' else float(row[k]) for k in ('calories','protein','total_carb','total_fat')]
    if None in macros[:2] or macros[0] < macros[1]*3 or macros[0] < (macros[3] or 0)*7:continue
    c,p,h,f=macros
    if h is not None and f is not None and abs(4*p+4*h+9*f-c)>max(60,c*.22):continue
    entry=[row['item'].strip(),'Archive',*macros]
    if entry not in menus[brand]['rows']:menus[brand]['rows'].append(entry)
for brand,m in menus.items():
    print(brand,len(m['rows']),set(x[1] for x in m['rows']))
    for x in m['rows']:
        assert all(v is None or isinstance(v,(int,float)) and v>=0 for v in x[2:6]),x
Path('dist/menus.js').write_text('const menus='+json.dumps(menus,ensure_ascii=False,separators=(',',':'))+';\n')

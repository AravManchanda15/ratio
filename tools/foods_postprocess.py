"""Deterministic clean-up of dist/foods.json without the USDA source zips.

Run from the repository root:  python3 tools/foods_postprocess.py
build_foods.py calls the same functions after a full rebuild, so both paths agree.
The script is idempotent: running it twice gives byte-identical output.

What it does, per row [name, brand, kcal, protein, carbs, fat, fdc_id, measures]:
1. Names: decode HTML entities and turn SR-style ALL-CAPS brand tokens into
   title case ("McDONALD'S, McCHICKEN Sandwich" -> "McDonald's, McChicken Sandwich").
   Short acronyms (KFC, NFS, BBQ) are kept. FDC ids never change.
2. Portions: drop junk labels ("Guideline amount per ...", school containers),
   then move a realistic default portion to the front with simple rules
   (fats 1 tbsp, drinks 1 cup, nuts 1 oz, berries 1 cup, a regular/medium size
   otherwise, never a crumb-sized piece). Only measures already in the row are
   used, with two scaled exceptions that are labelled as such: meat rows whose only
   measures are crumbs get "3 oz" (85 g, the USDA reference amount for cooked meat),
   and the ramen bowl gets "1 bowl (2.5 cups)" from its own 1 cup weight.
   Nutrient values per 100 g are never changed.
3. Writes dist/foodwords.js, the set of words in generic names that menu search
   uses to avoid "correcting" ordinary foods into menu items.
"""
import html, json, re, sys
from pathlib import Path

# All-caps tokens that are real acronyms and stay as they are.
ACRONYMS = {'NFS', 'NS', 'USDA', 'KFC', 'BBQ', 'US', 'UHT', 'DHA', 'EPA', 'TV', 'AMP', 'NOS', 'EAS', 'KIND', 'PB', 'II', 'III', 'IHOP', 'MCT', 'RTD', 'UK', 'USA', 'GMO', 'MSG', 'NFDM', 'TCBY', 'XL', 'XXL', 'DQ'}
JUNK = re.compile(r'guideline amount|school', re.I)
TINY = re.compile(r'miniature|bite size|silver dollar|^1 (chip|pod|berry|grape|fry|nut|shoestring|tiny|floweret|leaf|cherry|piece/slice|strawberry|slice\b|straight cut|spiral|waffle$|pat\b|shrimp|small/medium shrimp|kernel|olive|almond|cashew|peanut|pecan|walnut)|^1 fl oz|oz yields|cubic inch|100 calorie', re.I)
FAT = re.compile(r'^(oil|olive oil|butter|margarine|lard|shortening|mayonnaise|ghee|vegetable oil|coconut oil)\b|, oil\b|^(peanut|almond|cashew|sunflower|nut) butter|^salad dressing|^dressing')
DRINK = re.compile(r'^(milk|juice|[a-z ]*juice\b|coffee|tea\b|latte|cappuccino|smoothie|milk shake|shake|soft drink|soda|beverage|[a-z ]*drink\b|lemonade|nutritional drink|protein shake|kombucha|almond milk|soy milk|oat milk|rice milk|chocolate milk|hot chocolate|cocoa)')
NUTS = re.compile(r'^(nuts|mixed nuts|almonds|pistachio|peanuts|cashew|walnut|pecan|pine nut|macadamia|hazelnut|brazil nut|trail mix|seeds|sunflower seeds|pumpkin seeds)')
CUP_FRUIT = re.compile(r'^(strawberr|blueberr|raspberr|blackberr|grapes|cherries|edamame|cranberr)')
MEAT = re.compile(r'^(beef|pork|lamb|veal|bison|venison|game meat|goat|fish|chicken|turkey|duck|ham|steak|shrimp|crab|lobster|scallop)')
SIZE = re.compile(r'\b(small/regular|regular|medium|1 serving|1 sandwich|1 burrito|1 taco|1 fillet|1 steak|1 chop|1 breast|1 thigh|1 drumstick|1 wing|1 egg|1 bar|1 package|1 container|1 individual container|1 bowl)\b', re.I)

def title_word(word):
    def part(p):
        letters = re.sub(r"[^A-Za-z]", '', p)
        if '&' in p or letters in ACRONYMS or len(letters) < 2 or not re.search(r'[A-Z]{2,}', p): return p
        if letters.upper() != letters and not re.search(r'[A-Z]{3,}', p): return p
        p = p[0] + p[1:].lower()
        return re.sub(r'^Mc([a-z])', lambda m: 'Mc' + m.group(1).upper(), p)
    return '-'.join(part(p) for p in word.split('-'))

def clean_name(name):
    name = html.unescape(name).replace('""', '"').strip()
    return ' '.join(title_word(w) for w in name.split(' '))

def default_index(name, kcal, measures):
    n = name.lower()
    def pick(*patterns):
        for pat in patterns:
            for i, (label, g) in enumerate(measures):
                if re.search(pat, label, re.I): return i
        return -1
    i = -1
    if FAT.search(n): i = pick(r'^1 (tbsp|tablespoon)', r'^2 tbsp', r'^1 pat')
    elif DRINK.search(n): i = pick(r'^1 cup(?!.*cooked)', r'^1 (can|bottle|drink|mug|glass)', r'\b8 fl oz', r'\b12 fl oz', r'\b(16|20) fl oz')
    elif NUTS.search(n): i = pick(r'^1 oz\b', r'^1 package', r'^(0?\.25|1/4) cup')
    elif CUP_FRUIT.search(n): i = pick(r'^1 cup')
    elif n.startswith('ramen bowl'): i = pick(r'^1 bowl')
    elif MEAT.search(n): i = pick(r'^1 (small/regular |medium |regular )?(fillet|steak|chop|breast|thigh|drumstick|patty|regular|medium)\b', r'^3 oz$', r'^4 oz')
    if i < 0: i = pick(r'quantity not specified|typical serving')
    if i < 0:
        for j, (label, g) in enumerate(measures):
            if SIZE.search(label) and not TINY.search(label) and g >= 25: i = j; break
    if i < 0:
        for j, (label, g) in enumerate(measures):
            if not TINY.search(label) and g >= 25: i = j; break
    if i < 0: return 0
    # Never default to a cup of oil or a whole pie: prefer a portion under 900 kcal.
    if kcal * measures[i][1] / 100 > 900:
        smaller = [j for j, (label, g) in enumerate(measures) if 60 <= kcal * g / 100 <= 900 and not TINY.search(label)]
        if smaller: i = max(smaller, key=lambda j: measures[j][1])
    return i

def fix_measures(name, kcal, measures):
    measures = [m for m in measures if not JUNK.search(m[0])]
    n = name.lower()
    if n.startswith('ramen bowl') and not any(l.startswith('1 bowl') for l, g in measures):
        cup = next((g for l, g in measures if l == '1 cup'), None)
        if cup: measures.append(['1 bowl (2.5 cups)', round(cup * 2.5, 1)])
    meat_size = r'^(1 (small/regular |medium |regular )?(fillet|steak|chop|breast|thigh|drumstick|patty|regular|medium)\b|3 oz$|4 oz)'
    if MEAT.search(n) and not re.search(r'sandwich|salad|soup|stew|casserole|sauce|gravy|pie|nugget|dinner|patty|burger|sausage|broth', n) and not any(re.search(meat_size, l) for l, g in measures):
        measures.append(['3 oz', 85.05])
    if not measures: return measures
    i = default_index(name, kcal, measures)
    return [measures[i]] + measures[:i] + measures[i + 1:]

# Hand-picked defaults that the rules cannot infer (id -> label pattern).
DEFAULTS = {2707486: r'^1 oz', 2709422: r'small single serving bag', 2708299: r'^1 medium pancake', 2705956: r'^1 medium breast'}

def process(rows):
    out = []
    for r in rows:
        name, brand, kcal, p, h, f, fid, measures = r
        name = clean_name(name)
        measures = fix_measures(name, kcal, [list(m) for m in measures])
        if fid in DEFAULTS:
            k = next((j for j, (l, g) in enumerate(measures) if re.search(DEFAULTS[fid], l)), 0)
            measures = [measures[k]] + measures[:k] + measures[k + 1:]
        out.append([name, brand, kcal, p, h, f, fid, measures])
    return out

def food_words(rows):
    words = set()
    for r in rows:
        for w in re.sub(r"[^a-z0-9]+", ' ', re.sub(r"['’]", '', r[0].lower())).split():
            if len(w) >= 3 and not w.isdigit(): words.add(w)
    return sorted(words)

def write(rows, dist=Path('dist')):
    (dist / 'foods.json').write_text(json.dumps(rows, separators=(',', ':'), ensure_ascii=False))
    (dist / 'foodwords.js').write_text(
        '// Generated by tools/foods_postprocess.py from foods.json names. Lets menu search tell ordinary foods from proprietary menu terms.\n'
        'const foodWords=new Set(' + json.dumps(' '.join(food_words(rows))) + '.split(" "))\n')

if __name__ == '__main__':
    dist = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('dist')
    rows = process(json.loads((dist / 'foods.json').read_text()))
    write(rows, dist)
    print(len(rows), 'rows')

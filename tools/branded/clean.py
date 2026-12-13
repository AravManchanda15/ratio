"""Name, brand and duplicate clean-up for branded rows.

final.py uses these functions during a full rebuild. Run alone to clean an
existing file in place (deterministic and idempotent):
    python3 tools/branded/clean.py dist/branded.json
Rows: [name, brand, kcal, protein, carbs, fat, fdc_id, serving(, 'ml')].
"""
import collections, html, json, re, sys

# Brand spellings that the generic rules below cannot join.
BRAND_ALIASES = {
    'questbar': 'Quest', 'questprotein': 'Quest', 'questproteinpowder': 'Quest', 'questnutrition': 'Quest',
    'kirklandsignature': 'Kirkland Signature', 'kirkland': 'Kirkland Signature',
    'fairlife': 'fairlife', 'premier': 'Premier Protein', 'premierprotein': 'Premier Protein',
    'notabrandeditem': 'Store brand', 'oikos': 'Oikos', 'greatvalue': 'Great Value',
}
SUFFIX = re.compile(r'[\s,.]+(inc|llc|l\.l\.c|co|company|corp|corporation|ltd)\.?$', re.I)
PACK = re.compile(r'^\s*(\d+(\.\d+)?\s?(oz|ounces?|ct|count|lb|lbs|pk|pack|g|grams?|fl oz|z)\b[\s\d.x/zZ-]*|\d+(\.\d+)?z/\d+)\s*$', re.I)

def strip_suffix(b):
    b = html.unescape(b).strip()
    while True:
        s = re.sub(r'[\s,]+(and|&)$', '', SUFFIX.sub('', b)).strip(' ,')
        if s == b or not s: return b
        b = s

def brand_key(b):
    return re.sub(r'[^a-z0-9]', '', strip_suffix(b).lower())

def clean_name(n):
    n = html.unescape(n).replace('""', '"').replace('’', "'").strip(' ,-')
    # Drop trailing pack-size segments: "Protein Bar, 1.83 Oz, 10 Count" -> "Protein Bar".
    parts = re.split(r'(\s+-\s+|,\s*)', n)
    while len(parts) > 2 and PACK.match(parts[-1]):
        parts = parts[:-2]
    return ''.join(parts).strip(' ,-') or n

def canonical_brands(brands):
    """Map every spelling to the most common spelling in its group."""
    counts = collections.Counter(brands)
    groups = collections.defaultdict(list)
    for b in counts: groups[brand_key(b)].append(b)
    out = {}
    for key, names in groups.items():
        # Prefer the common spelling, then one without a company suffix, then an apostrophe, then shorter.
        best = max(names, key=lambda b: (counts[b], not SUFFIX.search(b), "'" in b, -len(b), b))
        best = strip_suffix(best)
        for b in names: out[b] = BRAND_ALIASES.get(key, best)
    return out

def tokens(n): return set(re.findall(r'[a-z0-9]+', n.lower()))

def dedupe(rows):
    """Collapse SKU clones: same brand, macros and serving, names with token Jaccard >= 0.6. Keep the newest fdc_id."""
    groups = collections.defaultdict(list)
    for r in rows: groups[(r[1], *r[2:6], r[7])].append(r)
    keep = set()
    for group in groups.values():
        kept = []
        for r in sorted(group, key=lambda r: -r[6]):
            t = tokens(r[0])
            if any(len(t & k) / max(1, len(t | k)) >= .6 for k in kept): continue
            kept.append(t); keep.add(r[6])
    return [r for r in rows if r[6] in keep]

def clean_rows(rows):
    brands = canonical_brands([r[1] for r in rows])
    out = [[clean_name(r[0]), brands[r[1]], *r[2:]] for r in rows]
    out = dedupe(out)
    seen, unique = set(), []
    for r in out:  # the app keys rows by name + brand
        if (r[0], r[1]) in seen: continue
        seen.add((r[0], r[1])); unique.append(r)
    return unique

if __name__ == '__main__':
    path = sys.argv[1] if len(sys.argv) > 1 else 'dist/branded.json'
    rows = json.load(open(path))
    out = clean_rows(rows)
    with open(path, 'w') as f: json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    print(len(rows), '->', len(out))

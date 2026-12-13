# Data and search quality review (`data`)

**Re-run the harness after any fix (about 30 s each, no server needed):**
```sh
cd /home/user/ratio-work/data
node search_harness.cjs [/path/to/repo]      # 216 queries: P@1, P@5, Success@5, latency, failures -> results.json
node portion_check.cjs  [/path/to/repo]      # unit, measure and double-protein math in the real UI (17 assertions)
node spot_check.cjs     [/path/to/repo]      # 53 items vs USDA SR / labels / official menus
node data_audit.cjs     [/path/to/repo]      # 4/4/9 consistency, implausible rows, default servings, duplicates, names
node --expose-gc index_cost.cjs              # parse, index build, retained heap
node encoding_probe.cjs                      # sizes of cheaper encodings
# throttled phones (needs: python3 -m http.server 8104 --bind 127.0.0.1 --directory /home/user/ratio/dist)
node perf_mobile.cjs
```
The repo path defaults to `/home/user/ratio`. Point it at `/home/user/ratio-work/data/patched` to score the prototype fixes. `overrides.cjs` holds my manual top-1 judgments where the regex grader is too generous. An override applies only while the same top-1 result is shown, so re-runs stay honest.

## Scorecard

216 realistic queries, judged on what the user actually sees in DOM order (Common foods, then menus, then USDA).

| | Today | With prototype fixes (`patched/`, all 11 repo tests still pass) |
|---|---|---|
| **P@1 (strict)** | **66.7%** | **80.6%** |
| P@1 (good or ok) | 83.3% | 89.8% |
| P@5 | 74.4% | 80.9% |
| Success@5 | 85.2% | 88.9% |
| Everyday foods P@1 (n=104) | 69% | 89% |
| Brands P@1 (n=33) | 82% | 85% |
| **Restaurants P@1 (n=44)** | **52% (10 zero-result)** | 52% (data gap, not ranking) |
| Quantities/units P@1 (n=15) | 60% (3 zero-result) | 100% |
| Variants/typos P@1 (n=20) | 65% | 75% |
| Search latency, node desktop, per keystroke | p50 22 ms, p90 37 ms (+100 ms debounce) | p50 26 ms, p90 44 ms |

The prototype is in `/home/user/ratio-work/data/prototype.diff` (about 160 lines across `foodindex.js`, `database.js` and `search.js`, plus a generated 21 KB `foodwords.js`). It is a starting point, not production code.

The math is sound. `portion_check.cjs` passes 17 of 17: g/oz/measure switching, gram-mode extras (the extra stays at 85 g when servings change), per-serving extras, the Sweetgreen 790/48 contract, and the stored per-gram value times s. **I found no double multiplication.** The problems are relevance, coverage, default portions and load cost.

---

## Findings, ranked by user impact

### 1. Restaurant coverage is the biggest gap. Most top chains return nothing or a substitute (P@1 52%)
- **What:** Only 3 official menus (Sweetgreen, CAVA, Chick-fil-A) and 7 OpenIntro archives from about 2017. These queries return **zero results**: Panda Express orange chicken, Starbucks egg bites or protein box, In-N-Out double double, Wendy's Baconator, DQ Blizzard, Shake Shack, Jersey Mike's, Raising Cane's, Wingstop. Others return the wrong thing:
  - `chipotle` gives a Subway "Chipotle Southwest wrap".
  - `chipotle chicken bowl` gives an Old El Paso **kit (78 g, 256 kcal)**.
  - `popeyes chicken sandwich` gives "Chicken salad sandwich wrap" or the CFA sandwich.
  - `in-n-out` gives **Croutons**.
  - `panda express` gives a retail sauce.

  These break the HANDOVER rule "never silently substitute one restaurant for another". Archive values are also stale: Big Mac 540 vs about 590 today, McChicken 350 vs 400.
- **Where:** `build_menus.py`, `dist/menus.js`, and the hard-coded `needle==='chipotle'` notice in `search.js find()`.
- **Why it matters:** For a protein-focused US audience at scale, chain meals are a large share of logged foods. MFP and Lose It win here.
- **Fix:**
  1. Add official-menu parsers to `build_menus.py` for the top 30 US chains by sales: Chipotle, Starbucks, Panda Express, Wendy's, plus current McDonald's, Taco Bell and Subway (replacing the archives), then Popeyes, KFC, Raising Cane's, Wingstop, Panera, Jersey Mike's, Five Guys, In-N-Out, Shake Shack, Dunkin', Domino's, Pizza Hut, Jimmy John's, Whataburger, Culver's, Zaxby's, Jack in the Box, Buffalo Wild Wings, Qdoba, Dairy Queen (current), Arby's (current), Sonic (current), Little Caesars and Papa John's. About 3.5k rows is roughly 200 KB, which is trivial next to `branded.json`.
  2. Chipotle and Qdoba need an ingredient builder (base + protein + toppings). The existing extras/proteins mechanism is the right shape: per-ingredient rows from the official calculator, with "double chicken" falling out for free.
  3. Generalise the Chipotle notice into a `knownChains` alias table: `{'panda express':['panda','pandaexpress'], "in-n-out":['in n out','innout','in and out'], "raising cane's":['canes','raising canes'], ...}`. When a known but unindexed chain is named, show "X isn't indexed yet · Estimate from ingredients", and suppress branded or USDA rows whose match relies only on the chain word.
- **Effort:** L for the first 10 chains (each PDF parser is about an hour) and XL for all 30. The alias table and notice are S.

### 2. The branded import drops most RTD protein shakes, and the 76k subset is chosen partly at random
- **What:** `premier protein shake`, `fairlife protein shake`, `core power` and `ensure max protein` find **no ready-to-drink shake**; only powders and bars come back. `fairlife` returns 4 rows. The branded data has 0 Core Power rows, 0 Fairlife Nutrition Plan rows and 2 Ensure rows (a cupcake and a powder). There are two root causes:
  - `tools/branded/extract.py` keeps only `serving_size_unit.str.lower()=='g'`. Every mL-labelled product is dropped: RTD shakes, milks, juices and coffee drinks. FDC also uses GDSN codes (`GRM`, `MLT`) in this column. Run the `value_counts()` that `extract.py` already prints to see how many `GRM` rows are lost too.
  - In `final.py`, `score = rng.random() + .22*protein + .23*important + …` then `.head(76000)`. A uniform random term in [0,1) outweighs the relevance boosts, so whether a popular product is present is close to a coin flip.
- **Why it matters:** RTD shakes are the single most-logged item for this audience.
- **Fix:**
  1. In `extract.py`, accept units in `{'g','grm','ml','mlt'}`. FDC branded nutrients are per 100 g **or per 100 mL** to match the unit, so `serving_size` mL × per-100 values gives correct label totals. Display the label as "Label serving (325 mL)".
  2. In `final.py`, replace `rng.random()` with a deterministic popularity prior: a much larger `important` brand list (top ~500 US grocery and protein brands; Open Food Facts scan counts are a free proxy), plus protein density, plus recency. Keep `rng` only as a tie-breaker. Add `premierprotein|fairlife|corepower|ensure|muscle milk|orgain|owyn|quest|built|oikos|chobani|...` to the list.
- **Effort:** M (rebuild needs `source.zip`).

### 3. Default portions are often absurd (the first FNDDS portion is usually the smallest)
- **What:** `usdaFood()` defaults to `measures[0]` unless the id is in `defaultSize` (5 ids). The data audit flags **1,466 generic rows (11%)** whose default is a crumb. In the search top-1 results:

  | Query | Default |
  |---|---|
  | steak | "1 piece/slice" 30 g, 69 kcal |
  | ground beef | "1 oz yields" 20 g, 52 kcal |
  | edamame | **1 pod (2 g)** |
  | blueberries | **1 berry, 1.3 kcal** |
  | grapes | 1 grape |
  | strawberries | 1 fruit |
  | OJ and coffee | 1 fl oz |
  | burrito / bagel | "miniature" |
  | shrimp | 1 shrimp |
  | ramen | 1 cup, 311 kcal, against a real bowl of about 850 kcal |

  At the other end: **olive oil defaults to 1 cup = 2,016 kcal**, butter 1 cup = 1,637 kcal, mixed nuts 1 cup = 875 kcal (146 energy-dense rows default to 100 g or more). 174 rows expose junk labels such as "Guideline amount per fl oz of beverage" and "1 individual school container".
- **Root cause:** `build_foods.py` drops FNDDS's **"Quantity not specified"** portion (`'quantity' in label.lower()`). That is USDA's NHANES-derived typical serving, which is exactly the default we want.
- **Fix:**
  1. In `build_foods.py`, keep that portion, relabel it "Typical serving", move it first, and drop the "Guideline amount…"/"school" labels.
  2. Add a `defaultMeasure(name,kcal,measures)` in `database.js`, prototyped in `patched/dist/database.js`:
     - oils, butter and nut butters: 1 tbsp
     - beverages: 1 cup
     - nuts: 1 oz
     - berries, grapes and edamame: 1 cup
     - meats with only crumb measures: ounces (ideally 4 oz)
     - otherwise prefer "regular/medium/small/regular", and skip measures under 25 g or labelled miniature, chip, pod, berry or fl oz
  3. Give `Ramen bowl` the "individual container"/2.5 cups.
  4. The 12 hard-coded "Common foods" in `data.js` all use 100 g. Map them to USDA staple ids with realistic portions, or hide them once the index is ready (see finding 6).
- **Effort:** M.

### 4. Generic single-word queries get hijacked by restaurant rows and spelling "corrections"
- **What:** Ranked first today:
  - `pizza`: Arby's Pizza Slider
  - `bacon`: CFA Hash Brown Scramble Burrito w/ Bacon
  - `chili`: CFA Chili Lime Pepitas
  - `waffles`: CFA Waffle Potato Fries
  - `jalapeño`: Sweetgreen wrap
  - `yoghurt`: CAVA salmon bowl
  - `toast`: **"toast → roast"**, then Sweetgreen roasted sweet potatoes
  - `brown rice`, `spinach`, `hummus`, `grilled chicken`: CAVA or Sweetgreen components
- **Where:** In `search.js menuSearch()`, `priority` is true on any exact title match (CFA has a "Bacon" topping), on any menu-vocabulary spelling correction, or when ≤8 hits contain the word. `spelling()` corrects against menu words only, so real food words get "fixed".
- **Fix (prototyped):**
  1. Build-time `foodWords` (2,849 words from `foods.json` names, 21 KB) in a new `dist/foodwords.js`, generated by `build_foods.py`.
  2. In `spelling(w)`, return `''` when `foodWords.has(w)` (or its singular).
  3. Compute `menuOnly = relatedQuery.split(' ').some(w=>menuWords.has(w)&&!foodWords.has(w))`, then `priority = brand || brandCorrection || (menuOnly && <old exact/≤8 rule>)`.

  The quesarito, mcchicken, "sg crispy rice" and "Harvest bowl" tests still pass.
- **Effort:** S.

### 5. USDA ranking prefers the shortest name, and token matching is raw substring
- **What:**
  - `shrimp`: **Shrimp toast**
  - `steak`: #2 **Steak sauce**
  - `sweet potato`: tots
  - `potato`: patty
  - `black beans`: black bean salad, then sauce
  - `tacos`: fish taco, then **taco sauce**
  - `in-n-out`: **Croutons** (tokens `n`,`out` match inside "croutons")
  - `oats` also matches "goat" and "boat"
  - `2 eggs` #2: Egg burrito ×2 = 896 kcal

  In `foodindex.js run()`, `tokens.every(t=>item.key.includes(t))` is substring matching with 1-char tokens allowed, and the rank inside a tier is `length/220`.
- **Fix (prototyped in `patched/dist/foodindex.js`):**
  1. `tokens=needle.split(' ').filter(t=>t.length>1||/\d/.test(t))`.
  2. Word-prefix match: `key.includes(' '+t)`. The joined no-space key is kept, so `chickenbreast` still works. Trade-off: `burger` no longer matches "cheeseburger"; add a small compound alias list if that matters.
  3. `rank += 1.2` when the non-query part of the name contains a derivative term (`sauce|seasoning|mix|dip|dressing|chip|toast|tot|paste|flour|syrup|juice|spread|kit|salad|soup|sandwich|patty|…`) the user didn't type.
  4. `rank -= 0.6` for short generic names that start with the query.
  5. Extend `staples` with about 25 entries: shrimp, potato, sweet potato, black bean, taco, bacon, banana, spinach, broccoli, hummus, waffle, chili, toast, butter, skim milk, egg white, scrambled egg, omelet(te), hard boiled egg, bagel, burrito, chicken thigh, chicken wing, turkey breast, pork chop. The ids are verified in the diff.
- **Effort:** S. This and finding 4 account for most of the 66.7% → 80.6% P@1 gain.

### 6. Quantity parsing only handles a leading number, which causes zero-result or wrong-portion searches
- **What:** Zero results today for `rice 1 cup`, `half cup oats`, `2 tbsp peanut butter` and `1 scoop whey`. Wrong results for:
  - `1/2 cup oats`: a Quaker product, by matching "1.51Z/12"
  - `1 lb ground beef`: 1 × 112 g label instead of 454 g
  - `2 large eggs`: a Lucerne product

  `foodAmount()` uses `^(\d+(?:\.\d+)?)\s*(g|grams?|oz|ounces?|cups?)?\s+(.+)$`.
- **Fix (prototyped in `patched/dist/database.js`):**
  1. Accept leading **or trailing** amounts, fractions (`1/2`, `1 1/2`, `½`), and words (`half`, `quarter`, `one`…`six`).
  2. Accept units `lb|pound|kg` (converted to Grams, ×453.592), `tbsp|tsp|slice|scoop|piece|large|medium|small`, each mapped to a matching measure regex.
  3. Keep the count when the size word is missing from the record.

  Quantities P@1 goes from 60% to 100%. Known remaining issue (pre-existing): `5 guys burger` and `7 layer burrito` lose the number for the USDA half only. The menu search still uses the full query.
- **Effort:** S.

### 7. No typo tolerance in USDA search
- **What:** `protien bar`, `chik fil a nugets` and `chiken breast` return no direct USDA rows. `chiken breast` only shows up under "Similar".
- **Fix (prototyped):** When `hits.length===0` after both files load, correct each token of 4+ characters by one edit against a lazily built index vocabulary (`near1()` in the diff), then re-run once. For menus, singularise generic plurals before `spelling()` so `nugets` can reach `nugget`.
- **Effort:** S.

### 8. Load cost on low-end phones: 8.2 MB of JSON before branded results, fetched only on first keystroke
Measured with `perf_mobile.cjs`: Pixel 5 emulation, Chromium, CDP throttling, no compression from `http.server`.

| Profile | First USDA rows (generic) | Both files indexed |
|---|---|---|
| Desktop | 0.5 s | 0.8 s |
| Fast 4G + 4× CPU | 3.7 s | 8.4 s |
| Slow 4G + 6× CPU | **19 s** | **43 s** |

- Index build costs about 0.5 s desktop CPU (roughly 3 s on a low-end phone, in the worker) and **about 47 MB of retained heap** (`index_cost.cjs`). Each row stores the name three times (`exact`, `key`, and a joined copy).
- Warm keystrokes take about 200 ms including the debounce. CDP CPU throttling may not apply to the worker, so treat that as a lower bound.
- `estimate.js` fetches and parses `foods.json` **a second time on the main thread** and keeps a 13k-entry Map.
- Results reorder under the user's finger when `branded.json` arrives.

**Fixes, in order of payoff:**
1. **Serve compressed.** gzip takes branded from 6.46 MB to 2.49 MB, and brotli takes it to 1.57 MB; foods goes from 1.78 MB to 0.26 MB with brotli. Check the ChatGPT Sites and artifact hosts with `curl -sI -H 'Accept-Encoding: br' …/branded.json`. If they don't compress, ship pre-compressed data and inflate with `DecompressionStream('gzip')` in the worker. Effort S.
2. **Prefetch** by starting the worker on Find-food open or `requestIdleCallback` after first paint, skipping it when `navigator.connection?.saveData`. Effort S.
3. **One copy of foods.json.** Have the worker answer `estimate.js` id lookups via `postMessage({ids})` instead of a second fetch and parse. Effort S.
4. **Smaller index.** Store `exact` once. Derive the joined key on demand, or keep one big string with an `Int32Array` of offsets. Expect roughly half the heap. Effort M.
5. **Encoding.** TSV plus a brand dictionary only reaches 1.32 MB brotli (−16%), so encoding alone isn't enough. The real win is **lazy sharding**: split names and brand indexes from numbers, and shard by the first two characters of each token (median shard about 16 rows, or about 1 KB; p90 2.3k rows). A first query then downloads tens of KB, and per-row numbers arrive on tap. That also makes room for more than 76k branded rows. Effort L.
6. For the sandboxed claude.ai artifact, same-origin JSON fetch should work. If the host blocks Workers, the main-thread fallback (`foodIndex(showFoods)`) yields every 4,000 rows. It works, but the first index build will cause visible jank on phones.

### 9. Nutrition accuracy: mostly good, with specific bad rows (`spot_check.cjs`: 53 items, 15 flagged)
**Accurate:** USDA staples for chicken, egg, Greek yogurt, cottage cheese, rice, oats, peanut butter, almonds, avocado, ground beef and turkey, 2% milk and lentils. Labels for Quest, Barebells, Premier bar, Chobani, Oikos Pro, Good Culture, ON Gold Standard, Kirkland bar and Kodiak all match to within 5%. Official CFA rows match exactly. Proteins.js extras check out (generic 85 g chicken is 137 kcal / 25.7 g, which agrees with USDA).

**Flagged:**

| Item | Problem | Fix |
|---|---|---|
| Tofu staple 172475 (SR "prepared with calcium sulfate") | 144 kcal / 17 g per 100 g, about 65–75% above typical US retail firm tofu (≈88 / 10) | Point the `tofu` staple at a retail-typical row, and change the Common foods "Tofu firm 144/17" |
| Salmon staple 2706287 "grilled" (FNDDS, fat added) | 259 / 25.9, which is +26% kcal vs SR farmed Atlantic cooked (206). The app also disagrees with itself: Common foods says 206 / 22 | Use an unseasoned baked salmon row as the staple |
| Shrimp 2706363 | 17.2 g protein / 100 g vs SR 24 g (−28%) | Prefer SR 175180 |
| Common foods "Oats dry" | 17 g protein vs the app's own USDA staple 13.15 (+29%) | Replace the hard-coded values with staple ids |
| Muscle Milk RTD (SR) | 2010s formula, 215 kcal vs 160 today | Mark it dated, or drop it once mL branded rows exist |
| Oikos Triple Zero (Dannon rows) | 120 kcal vs 100 on the current label; the same product also appears as the "Oikos" brand at 90 kcal | Dedupe and prefer the newest `date` |
| Fairlife "Milk, Ultra-Filtered" | 100 kcal; the 2% product is 120 | Verify against the label |
| Archive menus | McChicken −13%, Big Mac −8% vs current US menus | Replace with official current menus (finding 1) |
| Premier Protein shake, Core Power, Fairlife Nutrition Plan | **Missing** | Finding 2 |

**4/4/9 consistency is clean:** generic 1.6% flagged (alcohol, sweeteners and extracts, which are legitimate), branded 0.4% (sugar alcohols and fiber), menus 1 row (CAVA Pita Crisps, 70 kcal vs 127 Atwater; probably a column-shift in the PDF parse, so recheck that row). Implausible rows: 14, all legitimate fats and oils at about 900 kcal or sweeteners at 0 kcal.

### 10. Duplicates, brand variants and names clutter results
- **Near-duplicates:** 5,457 groups or 13.8k branded rows (18%) share a brand prefix, identical macros and the same serving. Some are flavour variants, but many are SKU or pack-size clones (Daily's bacon ×34, Oreo ×33 including "Cookies 1X20 Oz"). Brand spellings split, for example Quest / Quest Bar / Questbar, Kirkland / Kirkland Signature, fairlife / Fairlife, and Chobani / Chobani, Inc.
  - **Fix:** In `final.py`, canonicalise brands (a lowercase alias map plus stripping `inc|llc|company|signature`). Merge rows with the same brand, identical per-100 macros and serving, and a token Jaccard of at least 0.6, keeping the newest. In the UI, collapse same-brand, same-macro flavour variants into one row with a "+N flavours" chip. Effort M.
- **Names:**
  - 958 generic SR names carry caps brand tokens ("McDONALD'S, McCHICKEN Sandwich", "Yogurt, Greek, Blueberry, CHOBANI", "JIMMY DEAN, …"). Normalise them in `build_foods.py` to "McChicken (McDonald's)". Don't move them into `row[1]`, because `usdaFood` would then treat them as branded.
  - 104 branded rows contain HTML entities or doubled quotes (`Siggi &#39;s`, `Good &#38; Gather &#8482;`, `""Fried Rice""`). Add `html.unescape` and `.replace('""','"')` to `final.py clean()`.
  - 4,265 (5.6%) carry pack sizes ("… - 32 OZ", "1.51Z/12", "Protein Bar, 1.83 Oz, 10 Count").
  - 3,646 are over 80 characters.
  - 58 have the brand "Not A Branded Item". Map these to "Store brand".
  - Branded names are already title-cased; the ALL-CAPS problem is SR-only. Effort S.
- **Trust labels:** USDA lab data is shown as "Estimate" (`x.maker||'Estimate'` in `showFoods`; Common foods `u:'100 g · Estimate'`). That undercuts the provenance the HANDOVER asks for. Use "USDA" for generic rows and reserve "Estimate" for archives, ingredient estimates and extras. Effort S.

### 11. Smaller relevance issues
- **Menu order wins over title fit inside a restaurant.** `chick-fil-a sandwich` lists 8 Deluxe variants before the flagship "Chicken Sandwich". Sort direct menu hits by (exact compact title, then fewest extra title tokens), then menu order. Effort S.
- **"Similar USDA foods" noise for named dishes.** `chick fil a cool wrap` brings "Cool Beans" wraps, and `big mac` brings "Mac & Chicken Sausage Bowl". In `alternatives()`, exclude `focus` tokens that are brand or adjective words (cool, big, mac, harvest, power). Effort S.
- **Quantity applies to every row.** `2 eggs` shows "Egg burrito ×2 = 896 kcal". Apply the count only to rows whose default measure is a countable unit of the queried noun (`/^1 (egg|…)/`). Effort S.

## What I did not cover
- I checked iPhone Safari behaviour only through Chromium device emulation. CDP CPU throttling likely does not slow the search Worker.
- Reference values come from USDA SR Legacy, current labels and official chain sites as I know them. Re-verify the flagged rows against live pages before editing data.
- The judged query set reflects one person's labelling. `overrides.cjs` makes each judgment explicit so you can dispute it and re-run.

## Files
All in `/home/user/ratio-work/data/`:
- Harness: `search_harness.cjs`, `queries.cjs`, `overrides.cjs`
- Checks: `portion_check.cjs`, `spot_check.cjs`, `data_audit.cjs`
- Performance: `perf_mobile.cjs`, `index_cost.cjs`, `encoding_probe.cjs`
- Outputs: `results.json` and `top5.txt` (today), `results_patched.json`, `harness_output*.txt`
- Prototype: `prototype.diff`, applied in `patched/dist`

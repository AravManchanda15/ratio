# Ratio: product and feature review (reviewer: product)

Method: I read every feature's code (data.js, log.js, ui.js, days.js, transfer.js, extras.js, estimate.js, database.js, search.js, perks.js, and the Franchise hooks) and drove the app in Playwright on an iPhone 15 and an iPhone SE with seeded fake data. Scripts are in /home/user/ratio-work/product/t1.js and t2.js; screenshots are in /home/user/ratio-work/product/shots/. npm test passes. I've applied the updated mandate: the tracker comes first, this is a product for hundreds of thousands of users, and nothing is sacred. The Drive is covered only where it ties into the diary.

## Verdict
The math core is solid. Daily CTP is computed as sum(kcal)/sum(protein) rather than an average, unknown macros stay null, quick calories carry 0 g protein, and log entries are snapshots, so editing a saved food doesn't rewrite history. Search breadth is unusually good.

The product loop is weak for a mass-market tracker. Re-logging the same food is slow. There is no onboarding and no backup. Several displays undermine trust in the numbers: the midday "deficit", trends that average in half-logged days, and goals that change retroactively. There is also one real contract bug in double protein.

The biggest wins are cheap. They're all re-logging speed and trust fixes, not new surfaces.

---
## A. Bugs and contract violations (verified)

### A1. Double protein is multiplied by servings on weight-like units, violating "one matching portion, never double the meal". High impact, effort S
- **Where:** `withExtra` in extras.js. `byWeight()` only recognises the unit labels `Grams` and `Ounces`. Units like `100 g`, the common foods' `100 g · Estimate`, and any "N g" measure are treated as per-serving, so the extra is added once per serving.
- **Repro 1:** Search "beef burrito", open El Monterey, set the portion to `100 g`, tap Double beef, set servings to 3. The sheet shows **1409.55 kcal / 86.4 g protein**. The same 300 g on the `Grams` unit shows **965.85 kcal / 42.96 g**. That is 3 × 85 g beef added instead of 1.
- **Repro 2:** Common food "Chicken breast cooked", servings 2 (200 g), tap Double chicken. You get 2 × 85 g extra (+51 g protein).
- **Fix:** treat the extra as per-entry whenever the unit is mass-based: `/^\d+(\.\d+)? ?g\b|Grams|Ounces|100 g/`. Better, store `extra.per:'entry'|'serving'` explicitly. Keep per-serving only for discrete units (label serving, bowl, burrito), and say so in the breakdown ("per burrito × 3"). Add regression tests next to the Sweetgreen and Quesarito tests.
- **Also:** hide "Double chicken" when the food *is* the protein (a plain chicken breast). Offer the servings stepper instead.

### A2. Changing the measure throws away the quantity. High impact (silent wrong totals), effort S
- **Where:** the `#measure` onchange handler in `edit()` (log.js) sets `s` to 100 for Grams and 1 for everything else.
- **Repro:** search "2 cups rice". It opens as 2 × 1 cup (316 g, 407 kcal). Switch to Grams and it shows **100 g / 129 kcal**. The user believes they changed the unit, not the amount.
- **Fix:** convert, don't reset: `s_new = s_old * grams_old / grams_new`, rounded to 1 g or 0.05 units. Also make the Ounces step 0.5 oz; 0.25 oz is useless.

### A3. Cut shows an "Est. deficit" of burn minus eaten so far. Mid-day this reads as a huge deficit. High impact on trust, effort S
- **Repro:** Cut day with burn 2400 and target deficit 500. At noon after 1008 kcal it shows **Est. deficit 1392** next to **Target deficit 500**. That reads as "you're crushing it" when it only means "you haven't eaten dinner yet" (shots/07-cut.png). Trends and history show the same number for today.
- **Fix:** for today, headline "Remaining to target: 892 kcal" and show the deficit as "Projected deficit 500 if you hit target". Show the actual deficit only for completed past days, or after the user taps "Day complete" (see F5).

### A4. Goals are retroactive. Medium impact, effort M
- **Repro:** a past day shows 110/130 g. Change the protein goal to 180 and the past day now shows "70 g left" (t1 output). `S.goal`, `S.cal` and the CTP cutoffs are global. Only the Cut and Pack values are snapshotted per date, so the two systems behave inconsistently.
- **Fix:** add `S.goalHistory=[{from:'YYYY-MM-DD',goal,cal,low,high}]`, appended on Apply with `from = today`. Resolve a date's goals with "the last entry where from ≤ date". Migrate the current values as `{from:'0000-01-01',...}`. Perks and trends read the same resolver. This also unifies Regular with the per-date Cut and Pack plans.

### A5. Default meal is by clock, and the day boundary is midnight. Medium impact, effort S
- `meal()`: anything before 11:00 is Breakfast and anything from 21:00 on is Snacks. A 00:30 late-night snack lands in tomorrow's Breakfast, and a 21:15 dinner lands in Snacks. If the sheet is left open across midnight, the entry silently goes to the old date (the date field was prefilled).
- **Fix:** add a Settings option "Day ends at" (default 03:00) that `date()` respects. Make the meal-hour cutoffs editable. If the target meal already has entries and the next one is empty, prefer the next meal.

### A6. Another tab permanently blocks writes, and new entries say "Unsaved". Medium impact, effort M
- **Repro:** log quick calories in tab 2. Tab 1 shows "Diary changed in another tab. Reload before editing." Anything logged in tab 1 afterwards shows "Unsaved" and is lost on reload (shots/11-multitab.png). This is data-safe, but users lose entries that look logged.
- **Fix:** on the `storage` event, if this tab has no unsaved change, re-read `S` and re-render silently. If a change happens while the tab is stale, merge by entry id (needs F1 ids), then save.

### A7. Smaller verified issues, effort XS each
- Servings has no sanity check. 9999 cans of soda is accepted (1.4 M kcal). Warn above ~20 servings or 3 kg.
- The `edited` flag is never cleared, even when the values are restored.
- `goals()` accepts a negative green cutoff.
- The Settings button "Edit past days" goes to Trends. Rename it or remove it.
- Settings → Day targets edits the currently viewed diary date, which may not be today. Show the date prominently or drop this entry point; it's duplicated by the diary switch.
- Recent rows in the Log sheet have no one-tap ＋. Saved rows inside Search also lose their ＋, because the rows are copies and `S.saved.includes` fails.

---
## B. Trust in numbers

### B1. Trends average incomplete days. High impact, effort S
- The 7/30 averages include today and any half-logged day. In the test, the average was 101 g protein while 130 g complete days were being dragged down by a partial today.
- **Fix:** exclude today by default ("Includes today" toggle). Flag a day as incomplete when it is under 50% of its calorie target or has fewer than 2 meals (dimmed bars, excluded from averages, count shown). Draw goal lines on the chart: protein goal, calorie goal, and the CTP cutoffs. Add "days protein goal hit: 5/7".

### B2. Provenance in the diary. Medium impact, effort S
- Rows only say "Estimate" for archive, extra or estimate items. Edited official data and ChatGPT pastes look identical to official values in the diary.
- **Fix:** add a small badge per row: Official, Label, Estimate, Edited, AI-pasted. Add a day footer: "3 of 9 items estimated".

### B3. Saved meals flatten to one blob. Medium impact, effort M
- `bundle()` turns a meal into a single "Breakfast plate" with the summed macros. You can't adjust one component, there's no item breakdown, and the name is generic.
- **Fix:** save `{type:'meal',items:[snapshots]}`. Logging it inserts each item (as MFP and Lose It do), with a "×servings" scale on the whole meal. Old single-entry plates keep loading.

---
## C. Retention loop: what's missing vs MacroFactor / MFP / Cronometer / Lose It

| Capability | MFP | MacroFactor | Cronometer | Lose It | Ratio |
|---|---|---|---|---|---|
| Recents / frequents one-tap | yes | yes (smart history) | yes | yes | 5 recents, buried, 2+ taps |
| Copy yesterday's meal | yes | yes | yes | yes | yes, via a heavy transfer sheet with a backwards default |
| Onboarding / goal setup | yes | strong | yes | yes | none |
| Weight log + trend | yes | core (expenditure algorithm) | yes | yes | none |
| Adaptive TDEE | no | core | no | no | static Mifflin |
| Barcode | yes | yes | yes | yes | no (camera unavailable in artifact sandbox; possible on Sites via BarcodeDetector + getUserMedia on Safari 17+, so treat as a later phase) |
| Backup / restore | cloud | cloud | cloud | cloud | CSV only, no import, blocked in artifact |
| Protein-per-kcal lens | weak | weak | weak | weak | **unique strength** |

Ratio's moat is the protein-efficiency lens (CTP, double protein, restaurant menus). The basics around it need to reach parity.

---
## D. Proposals, with specs (ranked)

### F1. One-tap re-logging: Recents, Frequents, Favourites. Effort M
- **Where:** the Log sheet (top), the Search empty state (above the restaurant rail), and each meal group's ＋ sheet.
- **Behaviour:** tabs Recent | Frequent | Saved. Frequent counts the last 60 days, keyed by name, macros and unit, weighted by time-of-day meal match. Each row has ＋ (logs instantly to the target meal and date with the last-used servings) and a tap-to-review action. Long-press or the ⋯ menu offers "Log with servings…".
- **Defaults:** 8 rows. "Review saved items first" stays off.
- **Interactions:** logs a snapshot copy. Keeps the extra/base. Add `id` (random) and `t` (timestamp) to new entries. This also enables true chronological display, which HANDOVER promises but the app can't deliver today: groups-off is insertion order, not time.

### F2. "Copy meal from yesterday" inline, and fix the Transfer default. Effort S
- **Behaviour:** an empty meal group shows a ghost row: "Copy yesterday's Lunch · 640 kcal · 28 g". One tap logs it, with Undo.
- **Transfer default:** when viewing today, always From = the most recent earlier logged day and To = today. Today the default is today → yesterday whenever today already has entries, which is backwards for the common case (verified: "Copy 3 entries → Yesterday").
- Keep the full sheet for meal prep.

### F3. Backup and restore (JSON), artifact-safe. Effort M
- **Where:** Settings → Data.
- **Behaviour:**
  - Export all of `ratio` (log, saved, plans, goal history, settings) plus optionally `ratio.franchise.v1` as versioned JSON (`{app:'ratio',v:2,exported,data}`).
  - Offer Download, Copy to clipboard and Share (navigator.share). Clipboard and Share are the fallbacks when downloads are blocked in the claude.ai iframe.
  - Restore by choosing a file or pasting. Show a preview ("1,284 entries, 2025-03-01 → 2026-12-13, 42 saved foods"), then Merge (dedupe by id, or by d+m+n+c+p+s) or Replace, with confirmation and an automatic pre-restore snapshot.
  - Add a monthly nudge: "Last backup 34 days ago". CSV stays as an analysis export.
- **Why:** browser storage is the only copy. Safari evicts storage for Home-Screen-less sites after 7 days without use (ITP). This is the single biggest data-loss risk at scale.

### F4. First-run onboarding and goal presets. Effort M
- **Today:** a first-run user lands on "130 g left / 0 kcal / no protein" with no explanation of CTP (shots/13-firstrun.png).
- **Flow (3 screens, skippable):**
  1. Goal: Lose fat / Maintain / Build muscle / Just track protein.
  2. Body: the existing Mifflin calculator, units US or metric (add metric).
  3. Targets: protein = 0.8 g/lb goal-weight (lose and build) or 0.7 (maintain). Calories = TDEE − 500 / ±0 / +250. CTP cutoffs default 10/15, with a one-line explainer ("Chicken breast ≈ 5, a burrito ≈ 20").
- **Results:** Lose fat defaults new days to Cut. The others default to Regular. Everything is written to goal history (A4). The existing 130 g / no-calorie defaults remain when skipped. Store nothing beyond the device.

### F5. Weight log + adaptive burn for Cut. Effort L
- **Where:** a weight row on the diary (optional), plus a Trends metric.
- **Behaviour:** one number per day. Show a 7-day EMA trend weight. After 14 days with ≥10 logged days, estimate expenditure as avg intake − (Δtrend × 3500 / days) and offer "Update burn to 2310?" (one tap, never automatic).
- **Interactions:** feeds the Cut `burn`. Completed-day deficits (A3) become honest. CSV and backup include weights.

### F6. "Hit my protein" helper. Effort M
- **Where:** a chip under the protein dial when protein is short: "38 g to go · 520 kcal left".
- **Behaviour:** ranks the user's own frequents and saved foods, then generic staples, by the protein they can add within the remaining kcal. Each suggestion shows its resulting daily CTP and has a one-tap ＋. Respects the day type: on Cut, stay within target; on Pack, minimise CTP.
- This is the feature no competitor does well, and it fits the brand.

### F7. Streaks and weekly summary (non-currency). Effort S
- **Diary header:** a "5-day logging streak" counter. A day counts if it has ≥1 entry, or is explicitly marked "Fasting / not tracking". A "Day complete" button marks the day and unlocks the honest deficit.
- **Monday card:** last week's avg protein, days the goal was hit, combined CTP, and weekly deficit (Cut days).
- **Interactions:** Franchise's "3 consecutive days" should reuse the same streak function. Today it counts any entry dated that day, including a 14-day copy-ahead from meal prep, which can unlock perks without eating. Count only entries created on or before their date (`t` ≤ end of `d`), or entries marked "Planned → eaten".

### F8. Day types: simplify. Effort S–M
- **Cut:** add the protein goal dial back on Cut days. On a cut, protein matters most, and right now it is a small line of text (shots/07-cut.png).
- **Protein Pack vs Regular:** they differ only in a separate protein target and showing CTP instead of calories. Merge them: Regular becomes "Maintain". Pack becomes a per-day protein-target override, available on any day type via the protein dial's settings. That leaves two clear modes (Maintain, Cut), plus a Bulk mode with a surplus if onboarding offers Build.

### F9. Quick calories with optional protein. Effort XS
- Quick add should accept "kcal + optional protein". This is the most common MFP quick-add complaint. Default protein to 0 (the contract holds), but let users enter it.
- Keep carbs and fat null. Today any quick entry blanks the day's carbs and fat, which is acceptable but should be explained with an "incomplete" marker when "Show carbs & fat" is on.

### F10. Check: make it a real comparison tool. Effort S
- Add a servings/size field and "per 100 kcal: X g protein".
- Show the impact on today ("today's CTP 21 → 18").
- Allow up to 3 side-by-side items (a grocery-aisle use case).
- Optionally merge it into Search as "Compare" to free up the header slot.

### F11. Estimate / ChatGPT
- The flows are honest and confirm before logging. Keep them.
- **Additions:** let the pasted JSON carry `items[]` for multi-item meals and a `protein_source` field, so double protein works on the result.
- **Artifact sandbox:** `navigator.clipboard.writeText` may be blocked. The current select-text fallback is right. The chatgpt.com link needs `allow-popups`; otherwise show the URL as text.

## E. Cut or merge
- Settings → Day targets: duplicate of the diary switch. Remove.
- "Edit past days": misleading. Remove.
- The 12 hardcoded "Common foods" at 100 g with no gram picker (they cause A1 and A2 issues). Replace them with the user's frequents, or the USDA staples that have measures.
- Protein Pack becomes a per-day override (F8).

## F. Interference matrix (verified or by code)
- Day-type snapshots vs goal edits: inconsistent (A4).
- Saved food vs later edits: safe. Entries are copies.
- Deleting a saved food: past entries are unaffected (good).
- Double protein × servings: wrong on mass units (A1).
- Cut with no calorie goal: fine. Cut ignores `S.cal`, and perks use burn − gap.
- Transfer vs date goals: transfer correctly leaves plans alone. But the destination day's type/goal can differ from the source with no notice. Show "To: Cut day · target 1900".
- Perks reading the diary: copy-ahead or copy-yesterday into today earns perks (F7).
- Rounding vs exact totals: correct. Totals are exact, and display rounding is labelled at the cutoffs (≤10 / >10).
- Undo after navigation: works within 4.2 s, then the bar disappears. A single global snapshot means a second change overwrites the first undo. Acceptable.

## Top 8 to do first
1. **A1:** fix double protein on mass units, plus a test. Contract bug, wrong numbers.
2. **F1 + F2:** Recents/Frequents with one-tap ＋, "copy yesterday's meal" ghost rows, and the transfer default fix. This is the daily-use loop.
3. **F3:** JSON backup/restore with clipboard/share fallbacks. The data-loss risk is high in Safari and the artifact.
4. **A2:** keep the quantity when switching measures.
5. **A3 + F8 (Cut part):** an honest Cut display ("remaining to target", projected deficit) and the protein dial on Cut days.
6. **B1:** trends exclude today and incomplete days, add goal lines and "days goal hit".
7. **A4:** per-date goal history (prerequisite for onboarding and honest history).
8. **F4:** first-run onboarding with goal presets. Then F6, the "Hit my protein" helper, as the signature feature.

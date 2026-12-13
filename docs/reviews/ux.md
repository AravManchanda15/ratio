# Ratio UI/UX review (ux)

Scope: visual design and interaction, weighted toward the calorie tracker as the UPDATED MANDATE asks. The Drive gets a light pass only. I drove the real app in Playwright (Chromium) on an iPhone 15, an iPhone SE and a 1280x800 laptop, with seeded fake data (empty day, light day, full day, a Cut day and a Pack day). Screenshots are in `/home/user/ratio-work/ux/shots/` and scripts in `/home/user/ratio-work/ux/`.

Key screenshots: `diary-S-i15.png`, `diary-S-i15-full.png`, `diary-empty-se.png`, `diary-S-lap.png`, `diary-cut-yesterday-i15.png`, `sheet-add-i15.png`, `search-empty-i15.png`, `search-ramen-i15.png`, `search-quesorito-full-i15.png`, `food-sweetgreen-double-i15.png`, `food-usda-se.png`, `sheet-quick-plus100-se.png`, `sheet-transfer-i15.png`, `trends7-full-i15.png`, `settings-open-full-i15.png`, `drive-i15.png`.

## Overall verdict
The visual language is good: restrained dark surfaces, nice type pairing, coherent icons, and tap targets that are almost all 44px or larger. The structure is the problem. On a phone, the diary's first screen shows **no food at all**: header, week strip, day-type switch, dials and shortcuts use the full 852px. Logging pulls you out of a sheet onto a full page. Recent foods can't be re-logged in one tap. Numbers show false precision (2758.66 kcal). Nothing greets a first-time user. Fixing these five things moves Ratio from "pretty personal tool" to something you could ship to a large audience.

---

## Ranked findings

### 1. The diary's first screen shows no food at all (highest impact)
- **Where:** `ui.js home()`, `days.js modeSwitch()`, CSS `.dayhead`, `.week`, `.dayModes`, `.dashboard`, `.shortcuts`. Screenshots `diary-S-i15.png` and `diary-empty-se.png`.
- **What:** On the iPhone 15 the fold falls just below "Quick calories / Saved foods". On the SE it falls in the middle of the dashboard, and "Daily CTP" is half hidden behind the nav. The Meal log, which is the diary itself, always starts below the fold. The Regular/Cut/Protein Pack segmented control is a once-in-a-while setting, but it takes 62px of prime space on every view. The dials are 130px tall to show three numbers.
- **Fix (redesign spec):**
  - Header row (56px): the large date title on the left ("Today"; past days as "Sat, Dec 12"). On the right, a calendar icon button (44px) and a Settings button. Drop the logo wordmark on the Diary tab. Brand it on first run and in the app icon instead. Move "Check" into the Log sheet (see #4).
  - Week strip: keep it, but at 52px tall: `.week button{min-height:52px;padding:6px 2px 10px}`. Swipe left or right on the strip changes week, and a swipe on the dashboard changes day. Add a tiny "Today" pill at the far right only when you are off today, replacing the floating textButton next to the h1.
  - Day type: remove the segmented control from the diary. Show it as a small chip inside the dashboard header ("Regular ▾", 32px tall with a 44px hit area via padding or `::after` inset). Tapping it opens a small sheet with the three types plus the editor.
  - Dashboard: make it a compact 3-up summary of about 150px instead of 2 dials at about 330px. Each column has a 56px ring (or a 6px linear bar), the value at 24px/700, and a 12px label. The columns are Protein (eaten / goal), Calories (eaten / goal or "eaten"), and CTP (colour-coded). Keep the dials as an option ("Progress dials") but default to compact. Pseudo-CSS: `.summary{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:14px 12px}.summary .ring{width:56px;height:56px}`.
  - Delete the "Quick calories / Saved foods" shortcut row from the diary. Both already live in the Log sheet, so the row duplicates it.
  - Result: on the iPhone 15 the first meal group starts at about y=380px, so Breakfast and its items show on the first screen. On the SE, at least one group header with its + shows.
- **Effort:** M (half a day of CSS and render changes).

### 2. False precision everywhere: "2758.66", "36.63g", "311.15 kcal", "166.63g"
- **Where:** `data.js fmt()` is used for display everywhere: dashboards, rows, search rows, the transfer summary, trends ("60.75g") and Cut ("2156.6"). Screenshots `diary-S-i15.png`, `search-ramen-i15.png`, `sheet-transfer-i15.png`.
- **Why:** It looks like a spreadsheet, not a polished product. It also makes the reader distrust the numbers: no label is accurate to 0.01 kcal.
- **Fix:** Add display-only formatters and keep `fmt` for storage, CSV and Edit fields, which keeps the HANDOVER's "calculations independent of rounding".
  - `kcal(n)` = `Math.round(n).toLocaleString()`, which shows 2,759.
  - `g(n)` = whole numbers at 10 and above, one decimal below 10. That gives 37g, 8.5g and 0.3g.
  - CTP keeps 1 decimal ("16.6"), with the existing threshold-safe `ctpText` logic adjusted for one decimal.
  - Servings: up to 2 decimals, trimmed.
  - Use tabular numerals, which are already set.
- **Effort:** S.

### 3. No first-run experience; the empty state is a wall of zeros
- **Where:** `ui.js render()` / `home()` when `S.log` is empty and there is no stored `ratio`. Screenshots `diary-empty-i15-full.png` and `diary-empty-se.png`.
- **What:** A new user sees "130g Protein left", "0 kcal eaten", "Daily CTP no protein" in big grey type, and four empty meal rows. Nothing explains CTP, the default 130 g goal assumes one particular body, and there is no calorie target.
- **Fix (spec):** Show a 3-step first-run flow as a full-height sheet, only when the `ratio` key is absent.
  1. **What Ratio does.** One line, "Track calories per gram of protein. Lower is better.", plus a live demo chip: "Greek yogurt · 5.9 CTP" in green, "Bagel · 26 CTP" in red. Button: "Set my goals".
  2. **Goals.** Three goal cards: Lose fat, Maintain, Build. Under them, optional "Calculate for me" fields (age, height, weight, activity), reusing `calculator()` from days.js. This produces a calorie target and a protein target (default 0.7–1 g/lb of goal weight). Show the result as two big editable numbers and a "Use these" button. Add a "Skip, I'll set later" text button.
  3. **Log your first food.** Open the Log sheet with search focused.
  - Then put a one-line empty-day nudge inside the meal list instead of empty groups: "Nothing logged yet. Tap + or search above." Add "Copy yesterday" when yesterday has entries. That uses the transfer import that already exists, with one tap and Undo.
  - Grey out the dials on an empty day and replace "no protein" with "—". "no protein" in a 26px heading weight reads as an error.
- **Effort:** M.

### 4. Logging flow: the Log sheet leads to a full page, and "Recent" is not one-tap
- **Where:** `log.js add()`, `startSearch()` → `go(1,true)`, `row()` (the + only renders for saved items). Screenshots `sheet-add-i15.png` and `search-empty-i15.png`.
- **What:**
  - Tapping "Find a food or restaurant" closes the sheet and moves to the Search tab: a full page with a 32px "Find food" title, an "Adding to" select and the search field at y≈320pt. That is the top third of the screen, far from the thumb, and the user loses their place.
  - The Recent rows have no + button. Re-logging yesterday's yogurt means tap row → review sheet → Log food, and the meal and date fields sit below the fold on the SE.
  - Search and Log exist as two separate entry points, a nav tab and the FAB, that lead to nearly the same screen.
- **Taps today:**
  - Re-log a recent food: + → row → Log food = **3 taps**.
  - Re-log a saved meal: + → Saved → (+) = **3 taps**.
  - Log a food you ate yesterday: + → Find → type → result → date control → native picker → Log food = **7 or more taps**, unless you first went to yesterday in the week strip.
  - Restaurant item with double chicken: + → Find → type → result → Double → Log = **5 taps plus typing**.
  - Quick calories: + → Calories → type → Log = **3 taps plus typing**.
  - Fix a mistake: scroll → row → Edit nutrition → change → Save = **4 or more taps**.
- **Fix (spec): one "Log" sheet, full height (92dvh), that owns search.**
  - The sheet header shows the destination chip: "Lunch · Today ▾". One tap opens a compact popover with 4 meal chips and Yesterday/Today/chosen-date chips. This chip replaces the per-food meal and date row, and you can still override it per item.
  - The search field is pinned at the **top of the sheet body**, autofocused, 52px tall, with one border only (see #8). Below it, a row of tabs: **Recent · Saved · Meals · Quick add** (horizontal pills, 36px tall with 44px hit areas).
  - Every row in Recent and Saved has a trailing 44px "+" circle that logs instantly to the destination. The toast then reads "Added Greek yogurt to Lunch · Undo". Tapping the row body opens the detail sheet.
  - Typing replaces the tab content with results in place. Restaurant, USDA and branded results all share the same row template.
  - Retire the Search nav tab. The FAB opens this sheet. The nav becomes **Diary · Trends · (+) · Drive · Settings**, or keep 4 items and put Settings in the header. The "Check" tool becomes a "Check a food" row inside Quick add, not a header button.
  - Taps after the change: re-log a recent food = **2**; a saved meal = **2**; a food eaten yesterday = **+ → date chip "Yesterday" → + on Recent row = 3**; double chicken with typing = **+ → type → result → Double → Log = 4**; quick add = **+ → Quick add → number → Add = 3** (or 2 with the +100/+200 chips).
- **Effort:** L (1–2 days), but this is the biggest win for retention.

### 5. Food detail sheet: the primary decision is buried below a dense control stack, and the Daily CTP preview hides behind the footer
- **Where:** `log.js edit()` review branch; `extras.js extraControls()`; CSS `.extras`, `.portion`, `.place`, `.dayPreview`. Screenshots `food-sweetgreen-double-i15.png` and `food-usda-se.png`.
- **What:**
  - On the iPhone 15 the "Daily CTP 16.56 → 16.56" preview is cut off under the footer: you can see the clipped red numbers at y≈1730px.
  - The SE shows the same clipping. The stack below the macro card runs: Double chicken, protein select, breakdown card, Extra grams field, servings stepper, measure select, meal select and date. That is 6–8 controls before the commit button, and it is visually all one weight.
  - The "Extra grams" row duplicates the breakdown's "105 g".
  - The measure select wraps "1 medium breast (120 g)" onto 2 lines.
  - Long USDA names take 3 lines at 31px ("Chicken breast, baked, broiled, or roasted, skin not eaten, from raw").
- **Fix (spec):**
  - Title at 22px/1.2, clamped to 2 lines (`display:-webkit-box;-webkit-line-clamp:2`), with the full name on tap or in Edit. Put the source line under it at 13px.
  - Hero row: the macro card stays. Move CTP into it as a fifth cell, or keep it top-right but at 28px, not 50.
  - **Amount row (most important):** quantity stepper (50%) + unit select (50%) on one row, 52px tall. The quantity is a text input with `inputmode=decimal` (not `type=number`, see #9). Add quick chips under it: ½, 1, 1½, 2.
  - Protein add-on: one row. "Double chicken" is a toggle chip on the left, "Other ▾" on the right. When it is on, a single inline line reads "+ Blackened chicken 105 g · +150 kcal · +20 g [edit g] [×]". Remove the separate Extra grams row and edit grams inline.
  - Drop the meal and date controls from the body. They come from the sheet's destination chip (#4). For edits of existing entries, show them as a compact "Lunch · Today" chip row.
  - Make the Daily CTP preview **part of the sticky footer**, above the button: `footer .impact{display:flex;justify-content:space-between;font-size:13px}` with "Today 16.6 → 16.4 CTP · 2,759 → 3,549 kcal". You see the impact at the moment you commit, and it can no longer be clipped.
  - Primary button label: "Add to Lunch" instead of "Log food". The bookmark button keeps its 52px size but gets a visible label on first use ("Save"), because a bare bookmark icon is ambiguous.
- **Effort:** M.

### 6. Search results: too much chrome above the results, inconsistent rows, no loading state
- **Where:** `search.js search()`, `find()`, `menuRow()`; `database.js showFoods()`. Screenshots `search-ramen-i15.png`, `search-quesorito-full-i15.png`, `search-none-full-i15.png`.
- **What:**
  - On the iPhone 15, results start at y≈1200 of 1970 device px. Only 1.5 rows show above the nav.
  - The restaurant header puts the source note, "Suggested matches", the jump chips, the sort select and the category rail in front of the results.
  - The "Estimate from ingredients / Use ChatGPT" link pair sits above the food database results even when the results are good.
  - USDA rows print "311.15 kcal · 17.47g protein".
  - While the 1.7 MB and 6.4 MB JSON files load, the only signal is "Searching USDA foods…" / "Loading more foods…" text, with no skeletons.
  - "No direct USDA match" returns four stacked full-width buttons (More similar / Estimate / ChatGPT / Enter nutrition) plus "Search packaged foods". That is a button wall.
- **Fix:**
  - One unified results list with section headers ("Taco Bell · 3", "Other at Taco Bell", "USDA", "Branded").
  - Row spec: 64px minimum height. Name at 15px/600, max 2 lines. Meta line at 12px: "Taco Bell · 1 serving · 620 kcal · 24 g P". Trailing CTP pill: 13px/700 on a tinted background (`background:color-mix(in srgb,var(--tone) 14%,transparent);border-radius:8px;padding:4px 8px`) plus a 44px "+" quick-add for exact matches.
  - Sort and category chips go in one horizontal rail that sticks under the search field (`position:sticky;top:0`).
  - Fold the provenance note into a single "ⓘ Archive estimate" chip that opens a popover.
  - Loading: 4 skeleton rows (`background:linear-gradient(90deg,#1e2326,#262c2f,#1e2326);background-size:200%;animation:shimmer 1.2s`, static under reduced motion) plus a thin progress line under the search field while the index loads. Start fetching the JSON in idle time after first paint, so search is warm by the time it opens.
  - No match: one card with "Nothing for ‘xqzzv’", a primary "Enter nutrition" button, and secondary text links "Estimate from ingredients · Search packaged foods · Ask ChatGPT".
- **Effort:** M.

### 7. Laptop layout wastes 740px and the nav floats in the middle
- **Where:** CSS `body{max-width:540px}`, `nav{max-width:540px}`. Screenshot `diary-S-lap.png`.
- **Fix:** At `@media (min-width:900px)`:
  - `body{max-width:1080px;display:grid;grid-template-columns:340px 1fr;gap:28px}`.
  - The dashboard, week strip and Trends mini go in a sticky left column. The meal log goes on the right.
  - Turn the nav into a left rail (`nav{position:fixed;left:0;top:0;bottom:0;width:76px;grid-auto-flow:row}`).
  - Show sheets as centred dialogs (`dialog{bottom:auto;top:50%;transform:translateY(-50%);max-width:520px;border-radius:24px}`).
  - Add keyboard shortcuts: `/` focuses search, `n` opens Log, ←/→ changes day.
- **Effort:** M.

### 8. Focus and visual bugs
- **Double focus ring on search:** `.lookup:focus-within` border plus the global `input:focus-visible` outline draw two mint rectangles, offset from each other (`search-empty-i15.png`). Fix: `.lookup input:focus-visible{outline:none}` and keep the container ring.
- **`.dayModes` buttons are 42px tall:** the only sub-44 targets the audit found (`s3.js` output). This goes away with #1. Otherwise set `min-height:44px`.
- **The undo toast covers content** and sits above the nav with no safe spacing on short screens (`trends7-full-i15.png` shows it over History). That's acceptable, but give it `role=status`, which the aside has. Move focus to nothing, but make sure "Undo" is reachable: today it vanishes after 4.2s, which fails WCAG 2.2.1 for slower users. Show a shrinking progress bar and pause the timer on hover or focus.
- **The Drive lobby:** "Game situation" is jammed against its select with no gap (`drive-i15.png`). `#game .row{gap:10px}` or stack the label. (Light pass only.)
- **The "Today" textButton beside "Yesterday"** reads as a second heading (`diary-cut-yesterday-i15.png`). Restyle it as a 32px pill with an arrow icon, "↩ Today".
- **Week strip dots** use the accent at 4px. On the Pearl accent the dot vanishes on the selected day. Use `currentColor` at 60% opacity.
- **Effort:** S.

### 9. Inputs: `type=number` everywhere
- **Where:** `data.js F()`, `log.js stepper()`.
- **Why:** On iOS, `type=number` with `inputmode=decimal` works, but `type=number` silently drops text such as "1,5" in comma locales, gives scroll-wheel changes on desktop, and causes value-reflow bugs. The servings field shows its spinner hidden but still reacts to the wheel.
- **Fix:** `type=text inputmode=decimal pattern="[0-9]*[.,]?[0-9]*"`, and parse with comma→dot. Add `enterkeyhint="done"` on the last field and `enterkeyhint="next"` on the others.
- **Effort:** S.

### 10. Trends is thin and the History rows repeat the diary
- **Where:** `ui.js trends()`. Screenshot `trends7-full-i15.png`.
- **What:**
  - The bars have no goal line, no values, no weekday labels (only "Dec 7 … Today"), and no distinction between incomplete days and zero days.
  - "Daily average 60.75g" averages over logged days without saying so prominently.
  - CTP for a 30-day view is a single number.
  - A 1-day spike flattens every other bar.
- **Fix:**
  - Draw a dashed goal line (protein goal or calorie target) across the chart.
  - Put weekday initials under each bar, and the value on tap (a tooltip) or on hover.
  - Show unlogged days as a hollow outlined bar, not empty space.
  - Use a CTP line chart with green, yellow and red bands for the CTP metric.
  - Add a "Streak · 6 days logged" chip at the top as a retention loop.
  - In the History rows: date left, CTP pill right, and a 2-segment mini bar (protein vs goal) instead of the dense "490 kcal · 64g P · 8.5g C · 22.2g F" line.
- **Effort:** M.

### 11. Settings: one long accordion with forms that apply in different ways
- **Where:** `ui.js settings()`. Screenshot `settings-open-full-i15.png`.
- **What:**
  - Goals need an explicit "Apply goals" button, but toggles save instantly and the accent swatches save on tap without feedback.
  - "Day targets" sends you to sheets for a date you may not be looking at.
  - "Edit past days" is a button that navigates to Trends.
  - "The Drive" section duplicates the nav tab.
  - The settings icon toggles into a close (X) icon in the header, which is unusual navigation.
- **Fix:**
  - Use a flat iOS-style grouped list (rows 52px tall, chevrons) with sub-pages: Goals, Day types, Search, Diary, Appearance, Data, About.
  - Goals auto-save on blur and confirm with a toast ("Protein goal 150 g · Undo").
  - Remove the Drive and "Edit past days" rows.
  - The accent swatches need a selected state (a ring plus `aria-pressed`). Today the only indicator is `:focus`.
  - Add a backup (JSON export/import) next to CSV. It's needed for trust at scale.
- **Effort:** M.

### 12. Accessibility details
- **Week strip:** `aria-label` is the raw ISO date ("2026-12-07"). Use "Monday, December 7, has entries".
- **Dashboard dials:** each one is a `div` with no grouping. Wrap it in `role=group aria-label="Protein: 166 of 130 grams, 37 over"`.
- **Meal rows:** the button name is the full concatenation, "Greek yogurt nonfat118 kcal · 20g P · 2 × 100 g · Estimate", followed by an orphan CTP span. Put an `aria-label` on the row button: "Greek yogurt nonfat, 118 calories, 20 grams protein, CTP 5.9, edit".
- **CTP colour** is the only signal for good or bad, and the red #ff8888 and yellow #ffd275 are both bright. Add a shape: ● ▲ ■, or a small "good / ok / high" text under the hero values. Contrast against #171b1d is fine (all above 7:1). The dim text #a0a9ac reaches about 7:1, and the placeholder #92999e reaches about 6:1, which is OK.
- **Sheet focus:** focus moves to the title, which is good, but focus is not returned to the trigger on close. Store `document.activeElement` before `showModal` and restore it on `close`.
- **Reduced motion:** honoured through `movingUI()` and the CSS. The confetti uses `disableForReducedMotion`. That's good.
- **Effort:** S–M.

### 13. Copy / Move sheet is solid, with polish needed
- **Where:** `transfer.js`. Screenshot `sheet-transfer-i15.png`.
- **What:** Seven controls sit before the first entry. "Yesterday" appears twice (the To field and the quick chip). The footer summary shows "2858.66 kcal".
- **Fix:**
  - Combine the To field and the quick chips into one chip row: Yesterday · Today · Tomorrow · 📅. Delete the separate To date button.
  - Move "Destination meal" and "Copy to N days" behind an "Options" disclosure.
  - Round the footer numbers.
  - Add a one-tap "Copy yesterday" entry point on empty days (see #3).
- **Effort:** S.

### 14. Cut day presentation can mislead
- **What:** In `diary-cut-yesterday-i15.png`, "Est. deficit 2156.6" shows at 34px for a day with only 443 kcal logged. With partial logging the deficit looks huge.
- **Fix:** Until the day is closed (it's in the past, or the user marks it "Done logging"), show "If you stop here: ~2,157 deficit" in muted type. Give the hero spot to "kcal left to target". Add a "Mark day complete" action. Incomplete days are also a trust signal in Trends.
- **Effort:** S.

### 15. Quick calories is good; small refinements
- The big number field and the +100…+500 chips work well (`sheet-quick-plus100-se.png`).
- Make the chips additive with visible accumulation ("+100 ×2"), and add a "−" (long-press to reset).
- Allow optional protein: a "+ protein" link reveals a grams field, because "Quick calories = 0 g protein" punishes CTP for users who know the protein.
- The button label should say "Add 100 kcal to Lunch".
- **Effort:** S.

---

## Redesign summary for an implementer (target IA)
- **Nav (bottom, 64px plus safe area):** Diary · Trends · [+ Log FAB, 56px] · Drive · You (settings and profile). Remove the Search tab. Search lives in the Log sheet.
- **Header:** the date title plus a calendar icon only.
- **Diary:** week strip at 52px, then the compact summary at about 150px (day-type chip inside), then the meal groups. Each group header has a 44px "+". Rows have a CTP pill and swipe-left to Delete or Duplicate (with Undo).
- **Log sheet:** the destination chip, the pinned search field, the Recent/Saved/Meals/Quick tabs, one-tap "+" per row, and results in place.
- **Food sheet:** title (2-line clamp), macro card, amount row (stepper + unit + chips), protein add-on row, Edit nutrition collapsed, and a sticky footer showing the day impact and the "Add to Lunch" button.
- **Tokens:** spacing scale 4/8/12/16/24/32. Type scale 12/13/15/17/22/28 (headings in Manrope 700, body in DM Sans 450/600). Radius 12 (controls), 16 (cards), 24 (sheets). Keep the 46px control height.

## Top 5 to do first
1. **Show the meal log on the first screen** (#1): compact summary, day type in a chip, remove the shortcuts row.
2. **One Log sheet that owns search, with one-tap "+" on Recent and Saved** (#4), plus a "Copy yesterday" button on empty days.
3. **Display rounding** (#2): whole kcal and grams, CTP to 1 decimal, display only.
4. **Food sheet clean-up** (#5): day impact in the sticky footer, amount row first, merged extra-grams, clamped long titles.
5. **First-run onboarding and goal setup** (#3), plus the quick fixes in #8 (double focus ring, Undo timer, 42px targets).

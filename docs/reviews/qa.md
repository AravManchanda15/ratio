# QA / bug hunt: Ratio (reviewer: `qa`)

Baseline: `npm test` gives 29/29 passing. I ran a Playwright sweep of every screen at iPhone 15, iPhone SE and a 1280x800 laptop viewport. It produced **no console errors, page errors or horizontal overflow**. The bugs below come from targeted probes. Per the updated mandate, the calorie tracker comes first and I treated it like a product with many users. I only touched The Drive in passing.

**Failing regression tests (runnable):**
- `/home/user/ratio-work/qa/qa.test.cjs`: 9 jsdom tests (QA-1 to QA-9), in the same style as `diary.test.cjs`. Run it from the repo with `cd /home/user/ratio && node --test /home/user/ratio-work/qa/qa.test.cjs`. All 9 fail today. I checked that the tests respond to fixes: a 3-line patch to `data.js` makes QA-1, QA-8 and QA-9 pass. `RATIO_REPO=<path>` points the tests at another checkout.
- `/home/user/ratio-work/qa/sandbox.pw.test.cjs`: 2 Playwright tests (SBX-1, SBX-2). Each one serves `dist/` on a random port inside a sandboxed iframe. Both fail today. Run with `node --test /home/user/ratio-work/qa/sandbox.pw.test.cjs`.
- Probe scripts are in `/home/user/ratio-work/qa/probe-*.js` (shared helper `lib.js`). Screenshots are in `/home/user/ratio-work/qa/shots/`.

Severity order is data loss > wrong numbers > broken flow > cosmetic. Within each level, findings are sorted by how many users they hit.

---

## DATA LOSS

### 1. The storage ceiling: an active user's diary fills localStorage within a few years, and then every new entry is silently dropped
- **Repro:** `probe-scale.js` and `probe-quota.js`. I seeded a realistic mix of USDA, Sweetgreen and simple entries at 9 per day.
  - The stored string grows by about **1.24 M characters per year**: 1 year = 1.24 M, 2 years = 2.48 M, 3 years = 3.72 M.
  - Chromium's per-origin limit measured **5,242,308 characters**. The save after that fails with "Storage unavailable. Export before leaving." and the aside shows "Unsaved". Safari's quota is also about 5 MB and may be counted in bytes (UTF-16), which would make the ceiling roughly half. That is unverified and needs a device test.
- **Expected:** logging keeps working indefinitely, or the user is warned long before the limit and has a path out.
- **Actual:** after the limit, every add, edit and delete is lost on reload. The only escape is CSV export, which cannot be re-imported. It is also blocked inside a sandboxed iframe (see finding 5).
- **Root cause:** each diary entry stores a full copy of the food. A USDA entry is about 449 bytes and carries the whole `measures` array (`database.js usdaFood` → `edit` → `read()` spreads `...x`). A menu entry is about 542 bytes and carries `title`, `brand`, `category`, `archive`, `base`, and an `extra` object with a long `source` URL. `save()` writes the whole of `S` into one key.
- **Fix (M–L):**
  1. Slim stored entries. Keep `n, c, p, h, f, s, u, d, m, src`, plus `fdc` and `{measure label, grams}` instead of the `measures` array, plus `extra: {id, grams, c, p, h, f}`. Rebuild `measures` from `foods.json` when the entry is edited. A one-time migration on load shrinks existing data by about 60%.
  2. Move the log to IndexedDB, keeping localStorage as a fallback and a small settings mirror.
  3. Show a persistent warning when `JSON.stringify(S).length > 3.5e6`.
  4. Add a JSON backup and restore. REVIEW.md already asks for this.
- **Regression test sketch:**
  ```js
  test('stored USDA entry is slim', t => { const {w,set,submit,data}=diary(t)
    const row=JSON.parse(read('foods.json')).find(r=>r[6]===2705956); w.eval("query='200 g chicken'"); w.edit(w.usdaFood(row)); submit()
    assert.ok(JSON.stringify(data().log[0]).length < 260); assert.equal(data().log[0].measures, undefined) })
  ```

### 2. A slightly different stored shape hides the whole diary and puts the app into "session only" mode
- **Repro:** set `localStorage.ratio = '{"log":[…valid entries…]}'` (no `saved` key) and load the app. Test **QA-1**; also `probe-storage.js`.
- **Expected:** the diary loads, and `saved` defaults to `[]`.
- **Actual:** the app shows the banner "Could not read your diary… New entries are session only." No entries are visible, everything the user logs after that is lost on reload, and nothing in the app can export or repair the raw stored string. Truncated JSON behaves the same way.
- **Root cause:** `data.js` top-level load: `if(!Array.isArray(stored?.saved)||!Array.isArray(stored?.log))throw Error()`.
- **Fix (S):**
  - Add a `migrate(stored)` step. It requires only `log` to be an array, defaults `saved` to `[]`, and normalizes entries (see finding 9).
  - If parsing really fails, copy the raw string to `ratio.backup.<timestamp>` and add "Download raw data" and "Start fresh (keeps backup)" buttons to the banner. That stops the app from silently running in session-only mode.

### 3. When a save fails, the entry still appears as logged and then disappears on reload
- **Repro:** make `Storage.prototype.setItem` throw for the `ratio` key (quota full, Safari private mode, or a sandbox), then log a food. Test **QA-2**; also `probe-storage.js`.
- **Expected:** the sheet stays open with an error, as the bookmark and transfer flows already do. Otherwise the user needs a persistent, obvious "not saved" state with a retry.
- **Actual:** the sheet closes and the entry is drawn in the diary and counted in the totals. The only signal is an "Unsaved · Undo" toast for 4.2 seconds and a grey line at the top that scrolls away. The entry is gone on reload.
- **Root cause:** `change()` in `data.js` runs `fn()`, mutating `S`, then `save()`, and then always runs `D.close(); render()`. Transfer (`transfer.js apply.onclick`) and the bookmark path (`log.js form.onsubmit`, branch `copy`) roll back correctly. `change()` does not.
- **Fix (S):** in `change()`, if `!ok`, set `S=JSON.parse(prev)`, keep the dialog open, and write the reason into `#preview`. Alternatively, keep a `pending` queue, show a sticky red banner with Retry and Export, and add a `beforeunload` warning.

### 4. Two tabs: any write in one tab permanently freezes the other, and entries added there look saved but vanish
- **Repro:** `probe-tabs.js` and test **QA-3**.
  1. Open tab A and tab B.
  2. Add an entry in A.
  3. B immediately shows "Diary changed in another tab. Reload before editing" (`shots/tabs-B-stale.png`). B keeps showing its stale diary without A's entry.
  4. Add an entry in B. B draws it and shows "Unsaved".
  5. Reload B: B's entry is gone, and A's entries appear.
- **Expected:** a tab with no unsaved work adopts the new data automatically. A tab with unsaved work merges or asks.
- **Actual:** B stays blocked until a manual reload, offers no Reload button, and keeps accepting input it will drop. A change as trivial as an accent-colour tap in another tab is enough to trigger this.
- **Root cause:** `data.js`: `window.addEventListener('storage',…changedElsewhere())` sets `blocked=true` for good, and `save()` returns false from then on. The guard prevents the overwrite, but it turns a sync problem into data loss.
- **Fix (M):**
  - On a `storage` event (or a mismatch inside `save()`): if nothing is pending, run `S=migrate(JSON.parse(newValue)); lastRead=newValue; render()`.
  - If something is pending, merge by entry id. Add `id: crypto.randomUUID()` to entries in the migration. Then re-save.
  - Keep the hard block only for a real conflict on the same id, and add a Reload button to the banner.

### 5. Hosted as a claude.ai artifact: without `allow-forms`, nothing can be logged, and CSV export (the only backup) fails silently
- **Repro:** `probe-sandbox.js`; tests **SBX-1** and **SBX-2**.

  | sandbox | Log food / Goals / Cut / Pack | storage | USDA search | CSV | Clipboard |
  |---|---|---|---|---|---|
  | `allow-scripts allow-same-origin` | **dead**: Chrome logs "Blocked form submission… 'allow-forms' permission is not set"; the sheet stays open | ok | ok | **silent no-op** | falls back to select-text (ok) |
  | `allow-scripts` (opaque origin) | dead | banner "Could not read your diary", session only | fonts and JSON blocked by CORS; shows "No direct USDA match" | silent no-op | fallback |
  | `+allow-forms` | ok | ok | ok | silent no-op | fallback |
  | `+allow-forms allow-popups allow-downloads` | ok | ok | ok | downloads | fallback |

  Open Food Facts could not be tested here because the network proxy blocks it. The app showed "Search unavailable. Try manual entry." correctly.
- **Root cause:**
  - Every primary action is a `<form onsubmit>`: `log.js edit()` (`#entry`), `ui.js settings()` goals, and `days.js planEditor()` (`#planForm`). In a sandbox without `allow-forms`, the browser blocks submission **before** the `submit` event fires.
  - `data.js csv()` calls `a.click()` and never checks whether the download happened.
- **Fix (S–M):**
  - Make the footer buttons `type=button`. Their click handler should call `form.reportValidity()` and then run the existing submit logic, with `e.submitter` replaced by the clicked button. Keep the Enter key working with a keydown handler.
  - For CSV, also open a sheet with the CSV in a read-only `<textarea>` plus "Copy" (and `navigator.share` with a File where available). Do this always, or at least when `!('download' in a)` or when running inside an iframe.
  - Feature-detect storage at startup. When it is unavailable, show a sticky "This copy can't save" banner instead of the generic read error.

---

## WRONG NUMBERS

### 6. A sheet left open across midnight logs to yesterday under a "Today" label, and the new entry then "disappears"
- **Repro:** test **QA-4**; `probe-clock.js` uses `page.clock`.
  1. At 23:59, open Log → Manual.
  2. Let the clock pass midnight. On an iPhone this is the realistic case: the app is backgrounded overnight with a sheet open, then resumed in the morning.
  3. The date chip still says **Today**, but `#d` is yesterday's date, and the meal is still last night's "Snacks".
  4. Submit. The entry is saved to yesterday, and the diary immediately jumps to the new today, so the user sees an empty day.
- **Expected:** a pristine sheet moves to the new day (date and meal default), or the chip shows the real date, and after saving the diary shows the day the entry went to.
- **Root cause:**
  - `dateCheck()` returns early `if(D.open)`, so nothing updates the open sheet.
  - The "Today" text in `dateControl()` is computed once, at render time.
  - After saving, `change()` → `D.close()` fires the `close` listener → `dateCheck()` sees `day===lastDay` and overwrites the `day=y.d` that the submit had just set.
- **Fix (S):**
  - In `dateCheck()`, when `D.open` and `#d` still holds `lastDay` and is untouched, set it to the new date and re-run `friendly()` for the label. Also refresh `#m` if the user never changed it.
  - Update `lastDay` before `change()` runs in the submit path, or skip the auto-jump when `day` was set by a save in the same tick.

### 7. Switching the portion unit throws away the amount (200 g → 1 oz)
- **Repro:** test **QA-5**; `probe-measure.js`. Search "200 g chicken breast" and open the USDA row: it shows 200 Grams, 322 kcal. Switch the unit to Ounces: the serving becomes **1**, and calories drop to **45.64**. Switching back to Grams resets the amount to 100. This happens on every USDA entry.
- **Expected:** the same physical amount: 7.05 oz and still 322 kcal.
- **Root cause:** `log.js edit()` → `$('#measure').onchange`: `const quantity=grams?100:1 … $('#s').value=quantity`.
- **Fix (XS):** `$('#s').value = +( (+V('s')||1) * x.measures[measure][1] / x.measures[next][1] ).toFixed(3)` (compute this before reassigning `measure`), then `preview()`.

### 8. The same add-on counts once or twice depending on which weight unit you pick
- **Repro:** test **QA-6**. Take 200 g of USDA chicken breast and add seasoned beef (56 g):
  - Unit "Grams", amount 200: **416.64 kcal**.
  - Unit "100 g", amount 2 (the same 200 g): **511.28 kcal**.
  - "1 small breast" × 2: 527.38 kcal.
- **Expected:** one 56 g add-on adds 94.64 kcal however the base is measured. HANDOVER says "Use one matching portion, never double the entire meal."
- **Root cause:** `extras.js withExtra()`: `y[k]+=p[k]/(byWeight(y)&&y.s?y.s:1)`. `byWeight` is true only for `u` of 'Grams' or 'Ounces'. For "100 g" and every household measure, the extra is treated as per serving and gets multiplied by `s`.
- **Fix (S):** treat the extra as a total for every USDA (`x.fdc`) entry, dividing by `s` whatever the unit. Keep per-serving behaviour only for restaurant items, where "2 bowls with double chicken" really is two add-ons. The breakdown text should say "total" or "per bowl" to match.

### 9. Entries from older, imported or hand-edited data break the day: NaN totals and rows that cannot be seen or deleted
- **Repro:** test **QA-7**; `probe-storage.js`, `shots/shape.png`.
  - One entry with no `s` makes the whole dashboard read "Protein left NaNg · NaN / 130g · Calories NaN".
  - An entry with `m:'lunch'` (lowercase) or no `m` is counted in the totals but never listed in grouped view, so it cannot be edited or deleted.
- **Root cause:**
  - `data.js total()` multiplies `x[k]*x.s` without a default.
  - `ui.js home()` filters `x.m===m` against the exact strings in `meals`.
- **Fix (S):** the `migrate()` from finding 2 should, for each entry: set `s=+s>0?+s:1`; coerce `c, p, h, f` to numbers or null; match `m` case-insensitively against `meals` and fall back to `'Snacks'`; drop entries without a valid `d`. Unknown fields stay untouched so nothing is lost.

---

## BROKEN FLOW

### 10. The CSV turns into mojibake in Excel, and formula neutralisation is incomplete
- **Repro:** tests **QA-8** and **QA-9**. Every menu and USDA-estimate entry contains "·" ("Sweetgreen · Crispy Rice Bowl", "100 g · Estimate"). Without a byte-order mark, Excel on Windows and Mac decodes the UTF-8 file as 1252 and shows "Â·". Emoji break the same way.
- **Root cause:** `data.js csv()` builds `new Blob([t])` with no `﻿`. The neutralising regex `/^[=+@-]/` misses leading `\t` and `\r` (OWASP list).
- **Fix (XS):**
  - `new Blob(['﻿'+t],…)` and `.replace(/^[=+@\t\r-]/,"'$&")`.
  - While there: sort rows by `d`, then meal order; `URL.revokeObjectURL` after the click; and put a date in the filename, e.g. `ratio-2026-12-13.csv`.

### 11. Focus is lost after any sheet closes (keyboard and VoiceOver users)
- **Repro:** `probe-misc.js`. Focus "Add to Lunch", press Enter, then Escape. `document.activeElement` is `BODY`.
- **Root cause:** `log.js sheet()` calls `document.activeElement.blur()` **before** `showModal()`, so the dialog has nothing to restore focus to.
- **Fix (XS):** record `opener=document.activeElement` instead of blurring, and on `close` run `opener?.isConnected&&opener.focus({preventScroll:true})`.

### 12. Back gesture or button does not close sheets
- There is no `history.pushState` when a sheet opens. On Android, or in a browser tab, Back leaves the app or the hash route instead of closing the sheet, and anything typed is lost. This is low priority on iOS Home Screen.
- **Fix (S):** push `{sheet:1}` on open, call `history.back()` on programmatic close, and close on `popstate`.

### 13. Search Retry leaks workers
- `database.js showFoods`: Retry runs `foodQuery=null;lookupFoods()` and builds a **new** `Worker`. The old one, which holds a partial 89k-row index, is never terminated. On low-end phones, repeated retries pile up memory.
- **Fix (XS):** keep a `worker` reference and call `worker.terminate()` before rebuilding.

---

## COSMETIC / LOW
- **Diary rows for weighed food read "150 × Grams"** (`log.js row()`: `x.s+' × '+x.u`). Show "150 g" or "5.3 oz" when the unit is Grams or Ounces. XS.
- **The live preview shows negative values** ("-100 kcal · -10g protein") for negative servings before validation blocks the save. Show "Enter a serving greater than zero" for `s<=0`, as it already does for blank. XS.
- **There is no sanity check on huge servings.** 999 and `1e3` are accepted, giving 99,900 kcal. Validation stops at 10000. Add a soft confirmation above about 20 servings or about 5,000 kcal per entry. XS.
- **Trends say "No data" for a day that has entries but 0 g protein** (CTP metric bar `aria-label`). Use "No protein". XS.
- **Quick calories store `h/f=null`**, so turning on "Show carbs & fat" blanks the day's carbs and fat with no explanation. That follows the contract, but say "incomplete (quick calories)" instead of an empty field. XS.
- **Generic USDA SR Legacy and FNDDS rows are labelled "Estimate"** in search results (`database.js showFoods`, `esc(x.maker||'Estimate')`), which blurs official data with estimates. Use "USDA". XS.

---

## Verified OK (no bug found)
- **XSS:** I logged `"><img src=x onerror=…>'<script>…` with an emoji and a 180-character name, saved it, and viewed it across the diary, saved list, search, transfer, trends, edit sheet and CSV. Nothing executed. Every sink in that path goes through `esc()` or `textContent`: `row`, `menuRow`, `showFoods`, `sourceLine`, `extraInfo`, transfer rows, `drawIngredients`. The Open Food Facts code also routes through `row()`; that is from code review only, because the proxy blocks the host. `esc` does not escape `'`, but no single-quoted attribute takes user data.
- **Servings:** 0, blank, negative, 0.0001 and 10001 are blocked by validation. 0.25, 1.5 and 999 are stored exactly. "1,5" is rejected as blank in Chrome; iOS behaviour with a comma-decimal locale still needs checking on a device.
- **Add, edit, delete, undo:** all round-trip correctly. A no-op edit of a double-protein bowl keeps 790/48 × 1.5. Toggling double off restores the base and snapshot.
- **Sweetgreen double chicken:** 790 kcal / 48 g; 1.5 servings gives 1185 / 72.
- **Transfer:** the duplicate warning needs a second tap; copying over 14 days works; Undo restores and returns to the origin day; when storage throws, the transfer rolls back with a clear message.
- **Dates:** DST spring-forward and fall-back (America/New_York), week navigation across month and year boundaries, UTC+14 and UTC−11 all correct. The idle midnight rollover moves "Today" correctly.
- **Search:** punctuation, regex characters and 200-character queries work, with no errors. Rapid typing shows results for the final query. A failed `branded.json` shows generic results plus Retry. A slow `foods.json` shows "Loading more foods…".
- **Performance**, iPhone SE emulation with CPU throttled 6×: diary render 19–29 ms; Trends 30–45 ms; `save()` 74 ms at 1 year of data and 169 ms at 3 years, growing linearly because every change re-stringifies everything (another reason for finding 1); one search keystroke takes 35–73 ms.
- **Franchise:** a corrupted `ratio.franchise.v1` (`{`, `[]`, `null`, wrong types) shows "Season paused" with no errors. Game logic itself was out of scope.

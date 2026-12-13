# Ratio • project handover

## Intent
Ratio is a mobile-first food diary for comparing calories per gram of protein (CTP). Lower is better. The user wants daily logging to feel fast enough to use one-handed on iPhone in Safari or from the Home Screen. They also work from a laptop. The running app is hosted privately through ChatGPT Sites. Preserve that audience, URL, and storage key during updates. The Sites Git repository and GitHub are separate remotes. Keep this document and the GitHub source in step with development. Source publication never includes personal food logs or credentials.

## Product preferences
- Polished, restrained dark design with distinctive typography, subtle movement, purposeful icons, and occasional playful feedback. Avoid filler, stock imagery, generic forms, and excessive explanatory copy. Support narrow and wide screens without assuming a specific model.
- Make common tasks one or two taps. Use settings for meaningful choices. Prefer independent testing and repeated reviews over long rounds of clarification. Test the entire task from a phone user's point of view.
- The reference failure was the Sweetgreen Crispy Rice Bowl screen. It showed a redundant serving unit field, every editable macro, an overflowing date, and a clipped close control. Show dish name, CTP, nutrition, portions and meal first. Tuck corrections behind Edit. Support natural requests like double chicken by adding only the ingredient, with a clear breakdown and reversible action.
- Keep search in-app. Find a whole restaurant menu by name and tolerate spelling, spacing, accent, and punctuation variants. Show serving and nutrition provenance. Distinguish official data, archive estimates, and user edits. Never silently substitute one restaurant or preparation for another.
- Goals default to 130 g protein and no calorie target. CTP cutoffs are green through 10, yellow through 15, red above. All are editable. Preserve grouped meals with optional chronological display.

## Data and feature contract
Daily CTP is the sum of eaten calories divided by the sum of protein grams, never an average of item CTPs. Show no protein when the denominator is zero. Unknown carbs/fat stay null and daily totals stay blank if incomplete. Quick calories have 0 g protein. Store per-serving macros and multiply by servings exactly once. Diary snapshots must survive later edits to saved foods. Support past dates, deletion and undo, saved foods and meals, a standalone checker, 7/30 day trends, and CSV.

The requested AI description and label photo review, general online recipe and restaurant search with estimated fallback, and cross-device sync have no configured service yet. Do not present simulated results. Ask for explicit confirmation before logging any AI result. Keep personal data local until an appropriate private store is configured.

## Maintenance
Static application in dist, no runtime build. Local browser storage uses the ratio key. Keep existing log and saved arrays compatible. Menu snapshots come from build_menus.py and dist/menus.js. Open Food Facts is optional packaged-food search. Recheck seasonal and regional changes. See REVIEW.md for prior audit. Install dev dependencies and run npm test with jsdom 26 available. Verify the UI separately on iPhone including keyboard, bottom safe area, decimal input, scrolling, long names, and date fields.

## December 2026 update
The GitHub mirror is AravManchanda15/ratio on main. Keep it private. The Git remote called origin in the hosted workspace is the separate Sites repository. Push tested changes to both and verify the Sites deployment. Never commit actual diary data.

- Manrope headings, DM Sans body, grouped meal icons, week navigation, dials, fixed sheet header and footer. Portion adjustment is independent of ingredient customization. Keep secondary edits collapsed for existing foods.
- Sweetgreen supports extra portions by tap or phrases like “Crispy Rice Bowl double chicken”. Its default is blackened chicken. The 640 kcal, 28 g base plus the estimated extra yields 790 kcal, 48 g protein. Keep base and extra snapshots separate. FatSecret ingredient estimates and location limits are documented in dist/proteins.js.
- Search includes 13,224 generic and 76,000 branded USDA records. The user expects everyday dishes such as ramen, quantities, branded labels and realistic defaults. Worker search is local after the data files load. Gram, ounce and USDA measures update macros. Keep daily calculations independent of rounding.
- The branded build uses the USDA October 29 2026 branded CSV archive as source.zip. Run extract.py, prep.py and final.py in order in a separate scratch directory with pandas and numpy. Copy the resulting foods.json to dist/branded.json. Only use intermediate pickles created by the local build. Generic sources are specified in build_foods.py.
- Prioritize a hands-on iPhone sweep. Preview relay timed out during this update. Automated jsdom tests are behavioral only. Outstanding service features are described above. User requests parallel work and repeated independent review where useful.

## Ingredient fallback
Find food offers Estimate from ingredients for USDA searches. dist/estimate.js matches common food names and meal patterns against USDA IDs and proposes editable grams. No AI or paid API calls. Pulled pork breakfast burrito assumes 85 g braised shoulder, 70 g flour tortilla, 100 g scrambled egg and 28 g cheddar. Only selected ingredients count. Arbitrary descriptions can miss ingredients. Confirm before logging and preserve the chosen weights. The user prefers an option to use ChatGPT directly without separate API billing.
The separate ChatGPT button copies a request and accepts a pasted JSON reply. A person must send and return the request and review the result. It never uses a subscription automatically.

## Double protein is a general meal feature
Sweetgreen was an example. Keep protein controls visible outside Edit nutrition across the diary, including restaurant archives, database results, manual and saved foods. Use one matching portion, never double the entire meal. Offer a picker for unidentified ingredients. Taco Bell Beef Quesarito uses an assumed 56 g of USDA seasoned ground beef (2706393). Show the estimate, its source, removable portion and editable grams. Preserve both the base and the chosen add-on on save. Keep the Quesarito regression test alongside Sweetgreen tests.

## Day types
Choose per date. Regular prioritizes protein and calories, Protein Pack uses a separate protein goal plus CTP, and Cut shows eaten and estimated deficit equally. Cut uses estimated full-day maintenance less logged calories, switching to surplus when appropriate. Settings offers an adult Mifflin–St Jeor calculator in US units with activity, editable burn and user-selected deficit. Never commit personal measurements. An optional #cut=age,heightInches,pounds fragment prefills locally and clears from the URL. Cut and Pack settings snapshot by date and seed future selections. Regular remains the default.

## The Drive
The user wants challenging 2010s onward NFL trivia around 80/100, thousands of questions, scenarios and clear right/wrong feedback. The first 21-question demo was too easy. Now dist/drive.js has 12 situations with 7,129 generated questions over 2010–24. Difficulty is a design target pending player testing. Rebuild with nflverse/nfldata data/games.csv at /tmp/games.csv, then python3 tools/games.py and python3 tools/bank.py. Weekly stats and draft data come from nflverse-data. Automated checks cover bank structure and gameplay, not manual historical fact checking. Session storage rotates questions per tab.
Practice has all three perks and skips diary access. Regular mode opts into local read-only eligibility at kickoff. Log a food to preview topics, reach protein for one audible, and come within 5% of calorie target for one 50/50. Cut uses burn minus deficit. Protein Pack and days without a calorie goal require meeting protein and green CTP for 50/50. No additional reward for going further. Progress resets each drive, no persistent currency. Open via the Drive tab or /#drive.

## Navigation update
Drive is the bottom-right tab. Check stays one tap away in the header. The original drive.html link redirects into /#drive. Load game scripts only on first visit and retain the active question across tab switches. Do not bury the game in Settings.

## Franchise and search preferences
The user wants control over familiar food tracker features, near matches even outside a named brand, and meaningful optional gamification. Direct restaurant matches come first for restaurant queries, with visible spelling suggestions, other restaurant alternatives, and separate similar USDA entries. Settings → Food search can suppress related dishes and change default restaurant sort. Keep typo, spacing, brand order, restrictions, quantity and double protein tests. In particular “Taco Bell quesorito” must bring up the chicken, steak and beef versions without menu browsing. Archive entries remain estimates.

Franchise is a third Drive mode alongside Practice and Regular (formerly Diary drive). A dedicated design review favored playable fourth-quarter scenarios over calendar gating or a currency grind. All 32 teams use 2025 opponent order from nflverse, with simulated scores and postseason. Generate dist/fixtures.js via tools/fixtures.py with /tmp/games.csv. Win equivalents 9 and 13 unlock playoffs and a Wild Card bye. Tied playoff games resolve with a decisive deep question. Today's three standard perks plus five yards for both targets and an optional second possession once per day after three consecutive days of logging. No nutritional gate to play. State saved on each action under ratio.franchise.v1 in local storage, including active question and perk usage. Keep the bank order stable for saved deck indices. Season history stores a summary. The /#franchise link opens the mode directly.

## Bulk diary controls and motion
The user prioritizes customization, quick day corrections, meal prep, playful animations, and a current handover in GitHub. Diary → Meal log → Copy / Move opens dist/transfer.js. All source entries start selected. Select a meal or individual foods even with grouped display off. Change From or To, swap dates, choose Yesterday/Today/Tomorrow, keep meal categories or reassign. Empty days offer import from the most recent earlier day. Copy offers 1, 2, 3, 5, 7 or 14 consecutive dates. Move targets one date. Preserve the original nutrition snapshot including servings, source, unknowns and extras. Never transfer date goals, settings, saved foods or Franchise progress. Warn on probable duplicates and require confirmation. Save once, roll back on failure, and offer one Undo for the whole batch for 8.5 seconds. The diary opens the first target date.

Settings → Appearance controls Motion and Skip celebrations. Respect system reduced motion. The small locally hosted dist/effects.js bundle uses Motion Mini (motiondivision/motion) for tab, day, selection, field and transfer feedback and canvas-confetti (catdad/canvas-confetti) for crossing today's protein goal and winning a Franchise championship. Rebuild from repository root with sh tools/build-effects.sh. Retain dist/effects-licenses.txt. No runtime CDN needed. Verify animation timing on physical iPhone, as jsdom does not render animations.

## Overnight run, December 13 2026 (branch claude/overnight-improvements)
New mandate from the user: the tracker comes first. Nothing is sacred. Design for hundreds of thousands of users at SVP-of-product level. The game should feel "5-dimensional". Four reviews (UX, product, QA, data/search) plus game design and handover notes are in `docs/reviews/`. They are the backlog. Read them first.

**Landed on this branch (tests 80/80):**
- Storage v2 (`S.v=2`): tolerant `migrate()`, entry ids `e…` and timestamps `t`, slim snapshots rebuilt by `hydrate()`, safe saves that roll back, multi-tab merge by id, raw backup on parse failure, and a storage-near-full warning.
- Math fixes: add-ons count once for every unit, changing the unit keeps the amount, midnight sheets log to the right day, and displays round to whole numbers (CTP 1 decimal) while stored values stay exact.
- Per-date goal history (`S.goalLog`, `goalsFor(date)`), an honest Cut display with protein progress, the default meal by time of day, and a late-night (before 3 am) rule that logs to yesterday.
- Full JSON backup and restore (`dist/backup.js`), CSV with a BOM and a copyable fallback, and sandbox-safe forms (no native submit, no alert/confirm/prompt).
- Smaller fixes: focus returns when a sheet closes, Back closes sheets, the worker Retry leak, and a sensible Copy/Move default.
- The Drive round 1: play-calling, ten question formats, defense, clock, 4th-down decisions, Daily drive, Locker room, and Franchise as full fourth quarters (`dist/game/*`, `tools/drive_data.py`, new key `ratio.drive.v1`).

**Unmerged / interrupted (the usage limit hit at about 12:20 UTC):**
- Branch `claude/search-data-wip` (on GitHub), search and data. Its 3 commits cover whole-word ranking, quantity parsing ("rice 1 cup", "half cup oats", lb/tbsp/scoop), typo fallback, realistic default portions (`tools/foods_postprocess.py`), ml-serving branded products, and cleaned names. Merging it conflicts with this branch in `dist/database.js` (`foodAmount`) and `database.test.cjs`: keep the branch's parser together with this branch's unit-keeps-amount tests. Its unfinished work was prefetching on sheet open and sharing `foods.json` with `estimate.js`. The harness reports P@1 rising from 66.7% to about 80%.
- The game round 2 (playtest and depth) only got started. It produced no commits.

**Next, in priority order (from the reviews):**
1. Merge the search branch, then add a known-chain table ("not in Ratio yet", never substitute) and real menus for the top chains from cited sources.
2. UX redesign (`docs/reviews/ux.md` #1–5): show the meal log on the first screen with a compact summary, one full-height Log sheet with Recent/Saved/Meals/Quick and a one-tap "+", Copy yesterday, a food sheet with the amount first and the day impact in the footer, and first-run onboarding.
3. Product (`docs/reviews/product.md`): Recents/Frequents/Favourites, a "Hit my protein" helper, a weight log for Cut, trends that exclude incomplete days with goal lines, streaks and a weekly summary, and folding Protein Pack into a per-day protein override.
4. IndexedDB for the log, with localStorage as a mirror. Load performance: lazy shards and starting the load on sheet open.
5. Game round 2: a harsh playtest, play-by-play situational questions, commentary, momentum, overtime and two-point logic, and the Daily grid on the final screen.

Also hosted as a private claude.ai artifact. There, downloads and Open Food Facts are blocked, so use backup and CSV through Copy. The Sites deployment was not updated from this session.

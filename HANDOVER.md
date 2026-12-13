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
Static application in dist, no runtime build. Local browser storage uses the ratio key. Keep existing log and saved arrays compatible. Menu snapshots come from build_menus.py and dist/menus.js. Open Food Facts is optional packaged-food search. Recheck seasonal and regional changes. See REVIEW.md for prior audit. Run node search.test.cjs with jsdom 26 available. Verify the UI separately on iPhone including keyboard, bottom safe area, decimal input, scrolling, long names, and date fields.

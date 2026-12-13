# Ratio review, December 13, 2026

## Regression checks
Run node search.test.cjs with jsdom 26 installed. It runs only local HTML and uses stubs for dialog visibility and scrolling. It does not check layout, Safari, or remote service availability.

The tests cover restaurant and dish names including spacing, case, accents, aliases, some misspellings, counts, category filters, missing protein, sources, CTP order, blank macros, fractional servings, no-protein handling, threshold rounding, undo, snapshots, day rollover, stale writes, and checker dismissal.

## Outstanding work
- Add an opt-in service for meal descriptions, nutrition label images, recipe and restaurant lookup with source attribution, editable review, and explicit confirmation. Keep uncertain data labeled Estimate. No such service is configured today.
- The menu index is a US snapshot. Refresh and recheck it against the sources listed in dist/menus.js. Use build_menus.py on a directory of downloaded data. Check individual store differences, seasonal availability, and portion variants. OpenIntro entries can be discontinued or outdated. Exclude implausible entries. Unknown protein requires manual input before logging.
- Check iPhone home screen and Safari independently for keyboard, safe areas, scrolling, search latency, CSV downloads and storage separation. Browser storage is local and is not a backup. Test multi-device use before promising sync. Add a full backup and restore path for logs, settings and saved foods.
- Improve diary and trend visualization, distinguish incomplete days, test smaller displays and larger text, and verify screen reader names for icon actions. The current changes focus on food search and log integrity.

# Ratio

Ratio tracks meals and daily macros. CTP is total calories divided by total grams of protein. A lower ratio means more protein per calorie. Zero protein displays as “no protein.” Unknown carb and fat values stay blank.

## Run locally

Serve the checked-in static files from the project root. No build or API key is required.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open [Ratio locally](http://127.0.0.1:8000/). HTTP lets the search worker fetch the JSON files. For deployment, serve the entire `dist/` directory from one origin over HTTPS.

## Test

Use Node.js 22 or newer and npm.

```sh
npm install
npm test
```

The jsdom tests exercise search, portion changes, custom orders, saved foods, and diary updates. Check keyboard behavior, scrolling, and safe areas separately in mobile Safari.

## Data and attribution

- [USDA FoodData Central](https://fdc.nal.usda.gov/download-datasets/) supplies SR Legacy (April 2018), FNDDS (October 2024), and selected US branded products (October 2026). USDA releases [FoodData Central data under CC0](https://fdc.nal.usda.gov/data-documentation/). Keep food IDs and source links when refreshing the snapshots.
- `build_foods.py` produces the everyday food index. The branded import uses `tools/branded/` with Python, pandas and NumPy. In a clean working directory, save the USDA branded CSV archive as `source.zip`, then run `extract.py`, `prep.py`, and `final.py` in order. Copy the resulting `foods.json` to `dist/branded.json`. Use only locally generated intermediate pickle files.
- `build_menus.py` builds restaurant snapshots from official menus and the OpenIntro archive. Extra protein portions in `dist/proteins.js` cite secondary estimates. Recipes, portion sizes, and availability vary. These sources have their own terms.
- Manrope and DM Sans are bundled with their respective license files in `dist/`.

## Scope and privacy

The app includes manual and calorie-only logging, saved foods and meals, a food checker, trends, and CSV export. Diary data lives in browser storage for the current origin. Clearing site data removes it. The optional packaged-food lookup sends the search query to Open Food Facts. Restaurant customization supports specific menu items and recognized modifiers. Cloud sync, AI meal and photo analysis, and live recipe search are unavailable.

## Vercel

[Import this GitHub repository](https://vercel.com/new/import?s=https%3A%2F%2Fgithub.com%2FAravManchanda15%2Fratio) using the repository root. The checked-in vercel.json publishes dist directly. Connect main for production and use other branches for preview deployments.

Browser storage is separate for each origin. Use Settings → Data & export → Transfer Ratio to move your own encrypted backup to a new site. Keep the file and transfer code private. Only restore files you made yourself.

# Tests

GitHub runs all of these on every push (see `.github/workflows/checks.yml`). On Windows PowerShell, use `npm.cmd` and `npx.cmd`. Run the commands below in `frontend/`.

## Quick checks

```bash
npm run typecheck
npm test
```

`ranking.cjs` covers scores, comparisons, edits, list filters, dates and reading saved data. `native-text.cjs` catches loose text that would crash on a phone but not in a browser.

## Browser test

Install the browser once:

```bash
npm install --no-save playwright@1.66.1
npx playwright install chromium
```

Then build the web version and test it. Port 8095 must be free.

```bash
npx expo export --platform web
npm run test:web
```

`current-flows.js` covers the sample feed, missing photos, the hike search, the log form, comparisons, the seven-hike score unlock, editing, filters, settings, saving across a refresh and two tabs, a 320px screen and the laptop layout. Sample photos are blocked and the hike search is faked on purpose, so the test does not depend on another website. It tests the shared code in a browser and does not replace trying the app on a phone.

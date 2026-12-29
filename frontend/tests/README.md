# Tests

GitHub runs all of these on every push (see `.github/workflows/checks.yml`). On Windows PowerShell, use `npm.cmd` and `npx.cmd`. Run the commands below in `frontend/`.

## Quick checks

```bash
npm run typecheck
npm test
```

`ranking.cjs` covers scores, comparisons, edits, list filters, dates and reading saved data. `sync.cjs` plays out devices sharing one account: bringing hikes in, retries and ranking on two at once. `native-text.cjs` catches loose text that would crash on a phone but not in a browser.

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

`current-flows.js` covers the sample feed, missing photos, the hike search, the log form, comparisons, the seven-hike score unlock, editing, filters, settings, saving across a refresh and two tabs, a 320px screen, the laptop layout and the demo, including that it leaves saved hikes alone. Sample photos are blocked, and the hike search and suggestions are faked on purpose, so the test does not depend on another website. It tests the shared code in a browser and does not replace trying the app on a phone.

## Suggestions test

The Python service has its own tests. From the main folder, with Python 3.12 or newer:

```bash
pip install -r backend/suggestions/requirements-dev.txt
python -m pytest backend
```

## Account test

This runs sign-up, sign-in and saving against a real copy of the database on your own computer. It needs [Docker](https://www.docker.com/) and `psql`, and never touches the live database. Start the copy from `backend/`, then test the access rules:

```bash
npx supabase@3.8.0 start
psql -v ON_ERROR_STOP=1 -q postgresql://postgres:postgres@127.0.0.1:54322/postgres -f supabase/tests/access_rules.sql
```

`access_rules.sql` signs in as an owner, a stranger, a pending follower, an accepted follower and a signed-out visitor, and checks what each can read, change and delete, including profile and hike photos. It also checks that nobody else can see someone’s Want to hike list. `account-flows.js` also has one person find, follow and be removed by another, and checks the feed before, during and after, using only the app.

Then, in `frontend/`, build the app with `EXPO_PUBLIC_SUPABASE_URL` set to `http://127.0.0.1:54321` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` set to the publishable key that `npx supabase@3.8.0 status` prints, and run `npm run test:accounts`. Build again without them before you use `dist` for anything else.

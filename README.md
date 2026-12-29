# Viewpoint

**Try it now: [viewpoint-kohl.vercel.app](https://viewpoint-kohl.vercel.app)**

![Rankings in the demo, with a score for each trail](docs/rankings-laptop.png)

A social hiking journal for the web and phones. Log a hike, choose between it and one you did before, and Viewpoint works out your personal ranking. Press **Try the demo** on the site to look around without an account.

- **Rank by comparing.** Scores come from choosing between two of your own hikes, not from stars.
- **Remember every visit.** Log the same trail again, and each visit keeps its own date, rating, notes and photos.
- **Find your next hike.** Viewpoint suggests real trails like the ones you loved, and says why.
- **See your friends' hikes.** Follow people, and their hikes show in your feed once they accept.
- **Private by default.** Only followers you approve can see your hikes.
- **Honest reviews.** Hikes can be edited but never deleted.

Works in a browser on laptops and phones. Google sign-in is open to invited testers only for now, and email sign-up doesn't work for everyone yet. The demo is open to everyone.

## Contents

- [How it works](#how-it-works)
- [Ranking](#ranking)
- [Suggestions](#suggestions)
- [Screens](#screens)
- [Privacy](#privacy)
- [Built with](#built-with)
- [Development](#development)
- [Credits](#credits)

## How it works

- **Find the hike:** search for a trail in the United States, or add it by hand.
- **Rate it:** pick how much you liked it and how hard it felt. Date, time, length, notes and up to five photos are optional. Photos need an account.
- **Compare it:** answer a few "Which do you prefer?" questions, and the hike takes its place in your list.
- **Unlock scores:** they appear after seven different trails, when there is enough to compare.

| Compare two hikes | Look back at every visit |
| --- | --- |
| <img src="docs/compare-phone.png" alt="Choosing between two hikes" width="300"> | <img src="docs/hike-phone.png" alt="A hike with its score, notes and earlier visits" width="300"> |

## Ranking

| Rating | Score range |
| --- | --- |
| Loved it | 7.0 to 10 |
| It was okay | 4.5 to 6.9 |
| Not for me | 0 to 4.4 |

- **Few questions:** a new hike is compared with the middle of its rating group, and each answer halves what is left (a binary search). Placing a hike among 15 others takes at most 4 questions.
- **Difficulty:** a hard hike only loses points if you didn't enjoy it.
- **Repeat visits:** a trail has one place in the ranking, set by the newest visit. Press its score to see the earlier ones.

The code is in [frontend/src/ranking.ts](frontend/src/ranking.ts).

## Suggestions

**Hikes you might like** compares about 29,000 real trails across the United States with your own ratings. One tab covers your state, and the other covers the rest of the country. It is a small Python service, and the demo uses it too.

![Suggested hikes in the demo, each with a reason](docs/suggestions-laptop.png)

- **Closest match:** each trail gets a similarity from 0 to 1 to every hike you loved. Length counts 40%, difficulty 40% and being in the same county 20%.
- **What you disliked counts too:** a trail loses points for being like one you rated Not for me.
- **Variety:** your loved hikes take turns, favorite first, so one of them doesn't fill the list.
- **Your state:** it is the one most of your hikes are in. From other states you only see trails run by the National Park Service and National Recreation Trails, one per state.
- **Real data:** a Python script reads trail lines from US Geological Survey maps, measures each trail's length and climb, and turns them into a difficulty with [Shenandoah National Park's formula](https://home.nps.gov/shen/planyourvisit/how-to-determine-hiking-difficulty.htm).

Lengths and climbs are estimates, and the maps can miss a trail or part of one.

The code is in [backend/suggestions/](backend/suggestions): `recommend.py` picks the trails, `api.py` answers the app, and `build_trails.py` makes the trail lists.

## Screens

| Screen | What it's for |
| --- | --- |
| Feed | Hikes from the people you follow, newest first. Signed out, it shows labeled samples |
| Your lists | Your ranked hikes with filters, a private Want to hike list, and hikes you might like |
| Log a hike | Search, rate and compare |
| Rankings | Your trails in order, with their scores |
| Profile | Your account, photo and bio, friends and follow requests, and settings |

## Privacy

| Who | What they can see |
| --- | --- |
| You | Everything you added |
| Followers you approved | Your profile, hikes, notes and hike photos |
| Anyone else signed in | Your name, profile photo and bio |
| Signed-out visitors | Nothing about you |

- **Rules in the database:** every table has row level security, which checks each row before anyone can read or change it. The rules hold even if the app has a bug.
- **Photos:** they are shrunk on your device, which also removes hidden details such as location, and kept in private storage.
- **Suggestions:** the service gets the name, place, rating, difficulty and length of your hikes when you open them. It isn't told who you are, and it stores nothing.
- **Tested:** a test tries to read, change and delete data as an owner, a stranger, a pending follower, an approved follower and a signed-out visitor.

## Built with

| Part | Tools |
| --- | --- |
| App | Expo, React Native and TypeScript, with one codebase for the web and phones |
| Accounts, database and photos | Supabase (Postgres) |
| Suggestions | Python and FastAPI, tested with pytest |
| Hike search | A Vercel function that calls Geoapify |
| Hosting | Vercel |
| Automatic checks | GitHub Actions and Playwright |

Hikes are saved on the device first and then sent to the account, so a bad connection doesn't lose them.

## Development

Requires Node 22.13 or newer.

```sh
cd frontend
npm install
npm run web        # http://localhost:8081/
```

This uses the live database and the live site's hike search and suggestions. To open the app on a phone, run `npm start` and scan the QR code with Expo Go. Google sign-in works on the website only.

| Script | What it does |
| --- | --- |
| `npm run web` | Starts the website on your computer |
| `npm start` | Starts Expo, for a phone or a browser |
| `npm run typecheck` | Checks the TypeScript types |
| `npm test` | Tests ranking, saved data and syncing, without a browser |
| `npm run test:web` | Clicks through the built website in a real browser |
| `npm run test:accounts` | Tests accounts, friends and the feed against a local copy of the database |

To test the suggestions, run this in the main folder with Python 3.12 or newer:

```sh
pip install -r backend/suggestions/requirements-dev.txt
python -m pytest backend
```

`test:web` and `test:accounts` need some setup first: see [frontend/tests/README.md](frontend/tests/README.md). GitHub runs all the checks on every push.

To host your own copy, add a free [Geoapify](https://www.geoapify.com/) key in Vercel as `GEOAPIFY_API_KEY`. Secret keys never go in this repository. The Supabase key in the app is a publishable one, which is meant to be public.

### Project layout

```
frontend/            the app
frontend/src/        screens, ranking, and saving and syncing hikes
frontend/tests/      tests
backend/             the hike search
backend/suggestions/ the Python service that suggests hikes
backend/supabase/    database tables, access rules and their tests
api/                 one-line links to backend/, where Vercel looks for server code
docs/                pictures on this page
vercel.json          how Vercel builds the site
```

More docs:

- [PRODUCT.md](PRODUCT.md): who the app is for and what it should do
- [DESIGN.md](DESIGN.md): look, layout and how each screen behaves

## Credits

- Hike search by [Geoapify](https://www.geoapify.com/), with data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
- Suggested trails and county borders from the [US Geological Survey](https://www.usgs.gov/national-digital-trails) (public domain). Heights are 3DEP and SRTM terrain data courtesy of the U.S. Geological Survey, through [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) on AWS.
- Sample feed photos from [Unsplash](https://unsplash.com/). They show scenery, not the named trails.
- Icons from Feather and Font Awesome, through Expo.

Code: MIT, see [LICENSE](LICENSE).

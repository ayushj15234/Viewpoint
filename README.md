# Viewpoint

Viewpoint is a mobile app built with React Native and Expo.

## Folders

- `frontend/`: the Expo app for phones and the web, with its tests
- `backend/`: the code that runs on the server, and the database set-up in `backend/supabase/`
- `api/`: a one-line link to `backend/`, because Vercel only looks for server code there
- `vercel.json`: tells Vercel how to build the site from `frontend/`

## Get started

1. Install [Node.js](https://nodejs.org/) if it is not already installed.
2. Install the project dependencies in `frontend/`:

   ```bash
   cd frontend
   npm install
   ```

3. Start the Expo development server:

   ```bash
   npx expo start
   ```

4. Install **Expo Go** on your phone and scan the QR code shown in the terminal. Your phone and computer should be on the same Wi-Fi network.

## Hike search

The search runs in `backend/hikes.ts` on Vercel and needs a free [Geoapify](https://www.geoapify.com/) key. Set it in Vercel as `GEOAPIFY_API_KEY` for Production and Preview. Never put the key in this repository. It lists hikes while you type, with the chosen state first. Naming the state matters: Geoapify lists towns before lakes and peaks. On localhost, the app uses the live site's search.

## Accounts and the database

Accounts and hikes live in [Supabase](https://supabase.com/), a hosted Postgres database with sign-in built in. `backend/supabase/migrations/` holds the tables and the row level security rules, which decide who can read or change each row. The app talks to Supabase directly with a publishable key, which is meant to be public. Secret keys never go in this repository or the app. Profile and hike photos are shrunk on the device, which also removes hidden details such as location, and are kept in private storage. A hike holds up to five photos, and they open only for people who can read that hike.

Hikes are saved on the device first and then sent to the account, so nothing is lost on a bad connection.

Edit `frontend/App.tsx` to start building the app. The existing `LICENSE` file is unchanged.
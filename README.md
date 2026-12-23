# Viewpoint

Viewpoint is a mobile app built with React Native and Expo.

## Get started

1. Install [Node.js](https://nodejs.org/) if it is not already installed.
2. In this folder, install the project dependencies:

   ```bash
   npm install
   ```

3. Start the Expo development server:

   ```bash
   npx expo start
   ```

4. Install **Expo Go** on your phone and scan the QR code shown in the terminal. Your phone and computer should be on the same Wi-Fi network.

## Hike search

The search runs in `api/hikes.ts` on Vercel and needs a free [Geoapify](https://www.geoapify.com/) key. Set it in Vercel as `GEOAPIFY_API_KEY` for Production and Preview. Never put the key in this repository. It lists hikes while you type, with the chosen state first. Naming the state matters: Geoapify lists towns before lakes and peaks. On localhost, the app uses the live site's search.

Edit `App.tsx` to start building the app. The existing `LICENSE` file is unchanged.
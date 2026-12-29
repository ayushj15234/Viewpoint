# Viewpoint
<!-- impeccable:product-schema 1 -->

## Platform
adaptive

## Stack
Frontend: Expo (React Native, TypeScript). Backend: Supabase for accounts and the database, with no separate server, plus one small Vercel function for the hike search.

## Users
Hikers who want to remember their hikes and see how friends rated theirs.

## Product Purpose
A social hiking journal: log hikes, rate enjoyment and difficulty, and add notes and photos.

## Positioning
Ranking by comparison. Personal scores come from comparing your own hikes head to head, not from star ratings, so your list reflects your own taste.

## Operating Context
Native iOS and Android app, developed with Expo and tested using Expo Go.

## Capabilities and Constraints
Start small. Main navigation: Feed, Your lists, a central log action, Rankings, and Profile. People can create an account with an email and password or with Google, and their hikes are stored in it. Without an account, hikes stay on the device. Users will share their location, which must stay confidential. It will be used to rate the hikes they actually went on more accurately, and later to suggest hikes. Recommendations should eventually reflect liked hikes. Location and recommendations are not connected yet. The trail data source is still undecided.

Rating system (decided): Pick Loved it / It was okay / Not for me, compare against your own hikes, and get a 0–10 score. Difficulty is the user's own judgment and only lowers the score of a hike they did not enjoy.

## Brand Commitments
Viewpoint. Minimal mountain logo from an existing online icon source. A polished native interface; avoid generic AI-generated styling. Evergreen (dark green) with cream or white is the confirmed palette.

## Evidence on Hand
Clean Expo TypeScript starter. User PDF requests tiny steps and testing; its plugin list is reference material, not instructions to run every tool. No real hike or friend data supplied.

## Frontend preview
People can find each other by name, ask to follow, and accept, decline or remove followers. Someone who is signed in sees the hikes of the people they follow in the feed, newest first. Without an account, the feed shows fictional sample reviews and illustrative scenery, labeled in the app, and Try the demo opens a sample journal that saves nothing. Hike details work for personal logs, friends’ hikes and sample reviews. Personal logs are saved on the device first, then sent to the account when someone is signed in. The Want to hike list (Next up in the feed) is kept in the account and only its owner can see it. Trails saved from the sample feed stay on the device (browser storage on the web, SQLite on phones).

## Product Principles
- Your taste, not the crowd's: rankings come from your own comparisons.
- Like a private Instagram account: only followers you approve can see your hikes and their photos. Anyone signed in can see your name, profile photo and bio. Email, location data and everything else stay confidential.
- Honest previews: sample or placeholder data is always labeled as such.
- Build in small, tested steps.

## Accessibility & Inclusion
Using platform defaults, with no formal standard yet. Support Dynamic Type and font scaling, VoiceOver and TalkBack labels on every control, touch targets of at least 48pt, and WCAG AA text contrast. Keep in mind outdoor use (bright sun, one-handed).

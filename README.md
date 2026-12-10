# The Pump

Personal workout tracker: exercise library, weight progression, routine builder, weekly planner and workout player.

- **App:** https://pibcury.github.io/the-pump/ (the old the-pump-627f3.web.app address redirects here)
- **Stack:** static ES modules (Preact + htm, no build step) · Firebase Auth (Google) · Firestore (offline cache) · GitHub Pages
- **Deploy:** every push to `main` deploys the site to GitHub Pages; Firestore rules (and the old-address redirect) deploy to Firebase via keyless Workload Identity Federation.
- **Demo mode:** add `?demo=1` to the URL to run against local storage without signing in.

## Layout
- `js/data/exercises.js` — exercise catalog (muscle group, equipment, rep ranges, cues)
- `js/engine.js` — progression (double progression + e1RM re-anchoring), routine generator, weekly planner
- `js/player.js` — in-workout player
- `js/app.js` — screens
- `img/ex/` — exercise images, derived from [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (public domain): background removed, monochrome
- `firestore.rules` — only pibcury@gmail.com can read/write their own data

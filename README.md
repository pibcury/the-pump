# The Pump

Personal workout tracker: exercise library, weight progression, routine builder, weekly planner and workout player.

- **App:** https://the-pump-627f3.web.app
- **Stack:** static ES modules (Preact + htm, no build step) · Firebase Auth (Google) · Firestore (offline cache) · Firebase Hosting
- **Deploy:** every push to `main` deploys via GitHub Actions using keyless Workload Identity Federation (no stored secrets).
- **Demo mode:** add `?demo=1` to the URL to run against local storage without signing in.

## Layout
- `js/data/exercises.js` — exercise catalog (muscle group, equipment, rep ranges, cues)
- `js/engine.js` — progression (double progression + e1RM re-anchoring), routine generator, weekly planner
- `js/player.js` — in-workout player
- `js/app.js` — screens
- `img/ex/` — exercise images, derived from [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (public domain): background removed, monochrome
- `firestore.rules` — only pibcury@gmail.com can read/write their own data

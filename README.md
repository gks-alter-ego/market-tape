# Market Tape data

This branch holds the briefings the Market Tape app reads. Netlify does not deploy it, so adding a briefing costs nothing.

To add one: put `briefings/d-YYYY-MM-DD.json` (daily) or `briefings/w-YYYY-MM-DD.json` (weekly) here, run `node build.mjs`, commit both the new file and `briefings.json`, and push to the `data` branch.
The app reads `briefings.json` from this branch.

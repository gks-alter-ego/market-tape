# Market Tape data

This branch holds the briefings the Market Tape app reads. Netlify does not deploy it, so adding a briefing costs nothing.

To add one: put `briefings/d-YYYY-MM-DD.json` (daily) or `briefings/w-YYYY-MM-DD.json` (weekly) here, run `node build.mjs`, commit both the new file and `briefings.json`, and push to the `data` branch.
The app reads `briefings.json` from this branch. It holds the newest 60 briefings in full, an index of every briefing ever made (older ones are fetched one by one from `briefings/<id>.json`), a dated calendar timeline merged from all briefings (`events`: planned events plus `outcome` once known) and merged earnings reports (`earnings`).

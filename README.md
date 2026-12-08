# Market Tape

A calm daily and weekly briefing on markets and the economy, installable on a phone home screen.

- `public/` the app (static page, install manifest, MT icons, offline worker)
- `data/briefings/` one JSON file per briefing: `d-YYYY-MM-DD.json` (daily), `w-YYYY-MM-DD.json` (weekly)
- `scripts/build.mjs` merges the briefing files into `briefings.json` at build time (newest 90)
- `netlify.toml` build settings: command `node scripts/build.mjs`, publish `dist`

Adding a briefing = adding one JSON file to `data/briefings/` and pushing; Netlify rebuilds and the app shows it.

## Briefing file shape
`kind` ("daily"|"weekly"), `date` (YYYY-MM-DD), `generatedAt` (ISO UTC), `mood` ("risk-on"|"risk-off"|"mixed"), `headline`, `summary`, optional `tilesNote`,
`tiles` [{label, value, change (percent number or null)}],
`top` [{title, why, cls ("stocks"|"commodities"|"crypto"|"macro"|"fx"), impact ("high"|"med"|"low"), assets[]}],
`calendar` [{day (weekly only), time ("HH:MM" Athens or ""), event, importance (1-3), note?}],
optional `sectors` [{name, change, note}], `watch` [], `sources` [{title, url (https)}].

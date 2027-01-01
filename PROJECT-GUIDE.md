# Rota: developer guide

Every record in this repository is invented.

## Where to start

| Area | Source |
| --- | --- |
| Addresses and server | `worker/server-head.js`, `worker/server-tail.js` |
| App shell and menus | `worker/navigation.js`, `worker/unified-ui.js`, `worker/unified-client.js`, `worker/route-client.js` |
| Home screen and operations | `worker/reference-dashboard.*`, `worker/ui.html` |
| Groups and day-by-day programme | `worker/groups*.js`, `worker/groups.html` |
| Regions, balloon, Chios | `worker/region-design.*`, `worker/calendars-*.js` |
| Transfers and vehicles | `worker/transfer-*.js`, `worker/fleet-*.js` |
| Contracts and documents | `worker/contracts*`, `worker/docs*` |
| Settings | `worker/settings-workspace.js`, `worker/device-preferences.js` |
| Languages | `worker/translate.js`, `worker/english-messages.json`, `worker/interface-messages.json` |
| Each agency's own lists | `worker/catalog*.js` |
| Missing items, deleted groups | `worker/check*`, `worker/trash.js` |
| Accounts, agencies, change log | `standalone/site.mjs`, `standalone/accounts.mjs`, `standalone/audit.mjs` |
| Colour, type and shared look | `worker/tokens.css`, `worker/design-system.css` |
| Running locally and online | `standalone/local.mjs`, `standalone/cloudflare.mjs`, `standalone/storage.mjs` |

You need Node.js 24. Run `npm run setup` once, `npm run build` whenever the source changes and `npm start` to open the program. `scripts/build.mjs` joins the files in `worker/` into one program and writes `dist/server/index.js`. If you add a source file, add it to the list there too.

New examples must be clearly invented: DEMO codes, `.invalid` e-mail addresses, made-up staff and business names. Never commit a real source URL, account details or a secret. The local SQLite file stays out of Git.

## Languages

Texts in the source are Turkish. `worker/translate.js` shows them in English before the browser paints them, using `worker/english-messages.json`; stored records do not change. A key may hold a changing part: `"{} grup": "{} groups"`. When you add a text to a screen, add its English line as well. If one Turkish word needs a second English one, set `data-rota-english` on the element. Mark parts with a language of their own, such as printed letters, with `translate="no"`. The other languages cover only the menus, from `worker/interface-messages.json`. The demo records are written in English and shown in Turkish through `worker/demo-turkish.json`.

## Rules worth knowing

Sign-in and its limits are in `standalone/auth.mjs`, security headers in `standalone/runtime.mjs`, and the write checks of `/api/state` and `/api/projects` in `worker/server-tail.js`. On an existing group, `/api/state` changes only the guide, vehicle, notes, programme, check boxes and route; if you add a field to that screen, add it to `guardGroupFields` too.

The build puts a key made from a file's content into the addresses of its CSS, JavaScript and pictures (`?v=…`), so browsers keep them until they change. Write these addresses without a key; `scripts/build.mjs` and `assetAddresses` add it. Within one request each record is read once, and any write drops what was read (`worker/server-tail.js`). Use `transferConflictIndex` when you check many transfers against one list.

The public demo is in `standalone/demo.mjs`. It opens a separate agency starting with `demo-` for each visitor, closes the account actions and limits the size. `standalone/cloudflare-demo.mjs` publishes it and removes old copies every hour. Export only functions or the default object from that entry file; Workers does not accept constants.

The private staging environment opens through `standalone/staging.mjs`, which checks the Cloudflare Access signature (`standalone/access.mjs`) instead of a shared password. Run the tests with `npm test`.

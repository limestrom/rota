<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/kapak-koyu-en.jpg">
  <img src="docs/kapak-acik-en.jpg" alt="Rota: your whole tour operation in one place">
</picture>

# Rota

[Türkçe](README.tr.md)

An operations program for tour agencies. It keeps groups, daily programmes, region arrivals, airport transfers, vehicles, contracts, confirmations, group finance and the team in one place. The interface is in English and Turkish; menus are also available in six other languages.

**[Try the live demo](https://rota-demo.rota-v123-standalone.workers.dev)**: no sign-up. Enter as manager, operations or guide; your own copy is deleted after 24 hours. It opens in English; you can switch to Turkish on the first screen or in Settings.

![Rota home screen: today's movements, calendar and alerts](docs/ana-ekran.jpg)

Every record in this repository and in the pictures is invented.

## What it does

- **Guides:** a list with phone, badge number and languages; a group picks its guides from it, with speakers of the group's language first
- **Bookings:** what each hotel and restaurant was asked and answered, with confirmation number and due time; a change in the plan flags the booking again. Request, change, reminder and cancellation e-mails are written from the plan in English or Turkish
- **Costs:** hotel, restaurant, ticket and other costs of a group, multiplied by the people, rooms and nights in the plan, with prices from contracts; hidden from guides and customers
- **Guide and sales:** guides enter optional tour and shop sales on the phone; the office sees them at once with profit, commission, the guide's fee, advances and the balance
- **Profit and loss:** the quotation next to the real income and costs of a group, in one currency with your own exchange rates, with an Excel download
- **Documents:** service vouchers, a guide file, an advance form and the tour programme in English, Spanish or Turkish, to print or download as Word; guest names can be pasted in and copied out as a list
- **Groups:** hotels with rooms, restaurants, flights, daily programme, optional sales, duplicating a group or copying parts of another, Excel import and export, deleted groups can be restored for 30 days
- **Missing items:** lists upcoming groups that still lack a guide, vehicle, hotel, transfer or confirmation
- **Transfers and vehicles:** clash checks, night transfers, shift handover
- **Guide pages:** today's timeline with map links, their own groups with hotels, meals, vehicle and emergency contact, their sales, and reports to the office; made for the phone, without prices
- **Several people, several agencies:** personal accounts, invitation links, three roles, and a log of who changed what
- **Tour map:** every group stands on the city it is in that day
- **Customer page:** a tour programme opens without signing in, through a private link sent to the group. Passengers, guides, prices and internal notes never appear on it
- **Reports:** passengers and groups by month, city, agency and guide, with export to Excel
- **Each agency's own lists:** regions, tours, airports and other choices are edited in Settings

## Screens

| Groups | Missing items |
| --- | --- |
| ![Group list](docs/gruplar.jpg) | ![List of missing items](docs/eksikler.jpg) |
| **Vehicles** | **Light theme** |
| ![Vehicle operations with clash warnings](docs/araclar.jpg) | ![Home screen in the light theme](docs/ana-ekran-acik.jpg) |

<p>
  <img src="docs/telefon-ana.jpg" width="260" alt="Home screen on a phone">
  <img src="docs/telefon-rehber.jpg" width="260" alt="Guide screen on a phone">
</p>

## Try it on your computer

You need [Node.js 24](https://nodejs.org).

```sh
npm run setup
npm run build
npm start
```

Open `http://127.0.0.1:4173`. Rota starts with example records, without a sign-in, and only your own computer can reach it. Records are kept in `.rota-data/rota.sqlite`.

## Publish it on Cloudflare

Rota runs on Cloudflare Workers and stores its records in a D1 database.

| Way | Example settings | Sign-in |
| --- | --- | --- |
| Demo with one password | `wrangler.example.jsonc` | One shared demo password. Do not use it for real customer data. |
| Public demo | `wrangler.demo.example.jsonc` | No sign-in. Each visitor gets a separate copy with invented records for 24 hours. |
| Team use | `wrangler.staging.example.jsonc` | Cloudflare Access, with optional personal Rota accounts |

**Demo with one password**

1. `npx wrangler login`
2. `npx wrangler d1 create rota-demo`, then copy the example settings to `wrangler.jsonc` and fill in the database id.
3. `npx wrangler d1 migrations apply DB --remote`
4. `npx wrangler secret put ROTA_DEMO_PASSWORD` (at least 24 characters)
5. `npx wrangler deploy`. The user name is `demo`.

**Public demo**

Try it on your computer with `ROTA_DEMO=1 npm start`. To publish it, create a new, empty D1 database, copy the example settings to `wrangler.demo.jsonc`, then run steps 3 and 5 with `--config wrangler.demo.jsonc`. Never point it at a database with real records.

**Team use**

1. Create the application in Cloudflare Access and choose who may enter.
2. Copy the example settings to `wrangler.staging.jsonc` and fill in every `REPLACE`. For Rota accounts, add `"ROTA_ACCOUNTS": "1"` to `vars`.
3. Apply the migrations and deploy, adding `--config wrangler.staging.jsonc` to the commands.
4. `node scripts/acente-ac.mjs <code> "<Agency name>" <email> <site address> <folder>` writes the SQL file that opens the agency and a single-use link for its manager. Run the SQL with `npx wrangler d1 execute DB --remote --file <file>`, again with `--config wrangler.staging.jsonc`.

## Security

- The browser stretches the password with PBKDF2 before sending it; the server keeps only a salted hash.
- Session and invitation keys are stored only as hashes. An invitation link works once.
- Failed sign-ins are limited per network address and per account.
- Roles are checked on the server for every request. A guide receives only what was opened for them.
- Each agency's records are kept apart, and `tests/guvenlik.test.mjs` tests that separation.

The code was reviewed with AI assistance before v1.0.0. It has not had an independent security audit. To report a problem, see [SECURITY.md](SECURITY.md).

## Known limits

- Booking e-mails leave from Rota only after a sender address is connected (Cloudflare Email Service: an `EMAIL` binding and `ROTA_MAIL_FROM`). Without it they open in your own mail app. The demo never sends real e-mail.
- Invitation links are not e-mailed; the manager passes them on.
- There is no automatic backup. Plan your own D1 backups for real use. D1 refuses a single statement over 100 KB, so large records are restored in pieces (see `tests/staging.test.mjs`).
- It does not work offline.
- Excel files, the guide cover and saved values such as meal or vehicle types keep their Turkish wording in the English interface.
- If you process personal data, the legal duties are yours.

## Development

The source is in `worker/` and `standalone/`. The build writes `dist/`; do not edit it by hand. Run the tests with `npm test`. See the [developer guide](PROJECT-GUIDE.md).

## Rights

© 2026 limestrom. All rights reserved.

The Bodrum drawing on the home screen and the Istanbul drawing at the top of this page were made with Google Gemini. The Figtree font is distributed under the SIL Open Font License 1.1: [licence text](worker/fonts/LICENSE-Figtree.txt).

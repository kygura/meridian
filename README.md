# Meridian

A personal travel planner on a world map. Plan trips as routes between cities, see when each place is at its best, book test flights, keep a journal of past travel, and find new places that match trips you liked.

Live: https://meridian-virid-nine.vercel.app

## What's in it

| Screen | What it does |
|---|---|
| **Map** | Flat map of ~5,900 cities matched to their airports, labelled in English, in each city's own language and script (東京, Москва, القاهرة), or both (Layers › Cities). Click a city for scores, climate, and a neutral briefing of what's happening there, written by Claude Haiku from the headlines (no headlines printed, numbered sources at the bottom; rule-based without an Anthropic key). The briefing leads with problems detected from the country's headlines (e.g. repeated deadly rail crashes followed by fraud probes and protests reads as a rail-safety pattern; also air, roads, power, water, outbreaks, crime, strikes, corruption). Layers tint countries by comfort, temperature, rain, greenery or air quality for any month, search cities by conditions ("warm dry", "lush", "snow"), colour and filter cities by safety, quality of life, internet, cost and crowds, and mark events, conflicts, seasonal hazards and news alerts. |
| **Trips** | Planned trips as seasonal routes: each stop sits in the months it works best, with its comfort and events, and you pick a year only when you want dates and flights. Each stop shows what your passport needs there (visa free, on arrival, ETA, e-visa, visa), days allowed against days planned with Schengen counted across stops, passport validity and yellow-fever certificates, each with its source (ADR 0012). With a year, a trip takes an itinerary: dates and nights per stop, where you're staying, activities, a day-by-day view with date conflicts flagged, and legs by flight, train, bus, ferry or road. "Book on…" opens the real search on Google Flights, Skyscanner, Kayak, Rome2Rio, Booking.com, Airbnb or Flatio with the route, dates and travellers filled in; you record the booking back on the trip. Export the trip to your calendar (.ics file or a private feed) and send a read-only share link. Plus past journeys from the journal. |
| **Plan › When to go** | Month-by-month (or season, or week-by-week) comfort index per city or region, from 2015–2024 climate data. Places are ranked by comfort this month, or over the months of a date range you pick; values show on hover. The index is temperature comfort minus rain minus air quality (monthly PM2.5, 2023–2025) minus a desert penalty for places with under 400 mm of rain a year; each cell's popover shows the parts, and Air is a metric of its own. Temperature scores a monthly mean of 16–20 °C highest and drops fast above it (ADR 0018). Weeks need a city's weekly normals; others show their month flat, labelled. |
| **Plan › Sources** | Pick a vibe (old towns, mountain lakes, dramatic coast, winter sun…) or places you love, and see where that experience is at its fullest (the sources) and which places are alike but lighter (the echoes, each linked to the source it echoes, with what it lacks and whether it is cheaper or has fewer visitors), by city, by region (Europe) or by country, anywhere or within one country. Built from measured setting, character, coast, size and, where known, climate; deterministic. The city panel says whether a city is a source or whose echo it is (ADR 0019). |
| **Plan › Places to live** | Every city by quality of life (human development, life satisfaction, safety, air) against beauty (natural setting and built character), with a "best of both" ranking. The city panel shows each score's parts and the facts behind them. |
| **Plan › Repeat a trip** | Ranks city × month windows by how closely they match a past journey, with sliders to shift temperature, budget, crowds and month. "Match by Week" (under When) ranks city × week-of-year windows for cities with weekly normals and falls back to months for the rest. |
| **Plan › Watches** | Saved Repeat-a-trip searches, checked daily, that alert when a match comes into booking range at a good price. |
| **Plan › Days** | Your days, counted from the journal (past), dated trips and the rotation (ahead): the Schengen 90/180 window as a chart with days used and left today, the first overstay and a date checker (how long a stay could last from any day, the earliest re-entry); each country's day limit for your passport (per entry or rolling, from Passport Index Data and curated official sources); and tax-residency days against each country's test (the UK tax year, Portugal and New Zealand's 12 months) or the general 183-day rule, warning 30 days ahead, with your legal residency shown apart. Every figure links its source and date; rules change and this is not legal or tax advice (ADR 0012). Owner only. |
| **Plan › Flights** | Flight search and test bookings in Duffel's test mode (mock offers without a key), labelled as test throughout. Nothing is ticketed or charged; results link out to the same search on real booking sites. |
| **Inbox** | Review queue for imports (past bookings, photo locations, Google location history, booking emails) before they become journal entries. Photos never leave the device; only time, place and a hash are sent. |
| **World** | Travel news and country stats by region. |
| **Ask** | Research assistant that searches places, pulls images and checks seasonality. Runs on Claude (pick Opus 5.5, Sonnet 5.5 or Haiku 5.5 in the panel) with an Anthropic key, or a deterministic mock without one. |
| **Rotation** | Where you live next, separate from trips: a 12–18 month calendar of bases and pass-throughs with no trip home. A timeline coloured by fit (your own peak, shoulder and avoid months for a place first, otherwise the comfort index), gaps and overlaps flagged, the route on the globe, moves between stays with flight or ground time and cost estimates, totals (months covered, cost per month, moves per year), what's next (days left here, next move), and book-by dates from lead times you can set per place, with Flatio, Airbnb monthly and Booking.com searches filled in. Add stays from a planned trip or a past journey's stop. Each stay carries its visa verdict for your passport, and the plan's day-limit breaches come with places outside Schengen to wait in or border runs to take. Owner only. |
| **Rotation › Solve** | Proposes 3–5 complete rotations from a pool of places (from your rotation, shortlist, past journeys, your Notion research or search) for a budget, with weighted preferences ("Southeast Asia Nov–Feb", "by the sea in summer", "one long-haul a quarter") and hard rules (your passport's day limits from the visa data, Schengen 90/180 when it applies to you, your own country limits as overrides, internet and healthcare floors, months you avoid); it adds Schengen buffers and border-run stops to the pool when none are in reach, and each proposal lists exactly what was checked. Side by side on one timeline and the map, each with its score explained (fit, cost, travel, visa margin, risk, preferences), the next-best alternatives per stay, Schengen buffers and border runs marked. Lock a stay and re-solve, swap a stay, and make one your rotation. Ask can run it too. Owner only. |
| **Rotation › Re-plan** | A daily check of where you are and your next stays: fresh news issues, new advisories, air and temperature against normal, fare changes on the next move (with a flight provider), and day-count breaches. When something crosses a threshold, a plan B with its evidence and a diff (dates, cost, Schengen days, travel) waits here to accept, snooze or dismiss; nothing changes until you accept. A visa rule whose source now says something else waits in the same list (ADR 0029). It and book-by reminders also go out as alerts. |
| **Settings › Visas** | The passports you hold (with expiry, for the validity check), your legal residency and the countries to watch for tax days. Stored on your server only. |
| **Settings › Re-planning** | Turn the daily check on or off, its thresholds (news level, air, temperature, fare change, book-by notice, hysteresis, quiet days), and run it now. |
| **Settings › Inbox** | Connect Gmail (read-only, Google sign-in) so flights, stays, trains and tickets in your mail arrive in the **Inbox** on their own, daily. Only dates, places and prices are kept, never the messages. Bookings dated in the future can be added to an upcoming trip as a stay or a booked leg. New finds, and a grant Google stopped accepting, also go out as alerts. Without Google credentials it says what to set, and uploading an `.eml` or `.mbox` file in the Inbox works the same way (ADR 0017). |
| **Settings › Notion** | Import your own Travel Seasons as personal windows in the Rotation, and your Location Research as a pool of candidate places, from the Notion API or from an uploaded export. You see a diff first; places Meridian cannot match to a city wait for your choice. Re-importing updates, never duplicates (ADR 0017). |
| **Settings › Account** | Sign in as the owner with the server's password, and sign out. Screens that hold personal data, and Ask and flight search once they spend a provider key, show a sign-in card until then. |
| **Alerts** | Every Notice Meridian has raised (watch alerts, test alerts), newest first, with a badge on the sidebar and the phone's More tab. Works with no channel set up. |
| **Settings › Alerts** | Which channels are set up (push, email, Telegram, ntfy, webhook), turn push on for this device, send a test alert. |
| **Scout** | Atlas, the scheduled Claude routine that scouts destinations for your season and where you are, searches fares with the Claude connectors and plans trips (ADR 0020), seen and steered from one screen: where it flies from (your Rotation, else home or a fallback airport) and its two search windows, trip ideas ranked from your places by comfort, crowds, research, priority and distance, your places with a 12-month comfort strip, priority, fare watch and the months it researched, what it will research next, the trips it planned (status Scouting), its runs with their best fares, and its settings. "Run Atlas now" starts the routine (scan, discover or research). Its alerts arrive in **Alerts** and on every channel. Also `npm run atlas` in a terminal and the Telegram bot. Owner only. |
| **Offline** | Installable (manifest and icons). The app, its fonts, the city and climate data and the last-synced journal, bookings, watches and alerts open without a connection; trips and itineraries show this browser's copy, and edits sync when you're back. An "Offline" pill shows while it's using saved data; other changes need a connection. A new version shows a reload prompt. |

`CONTEXT.md` defines the terms used throughout the code (Trip vs Journey, Leg vs Segment, Window, Watch, and so on).

## Stack

- **Frontend:** React 19, Vite 6, TypeScript, Zustand, MapLibre GL. Hand-written CSS.
- **Server:** Hono on Node 22 (`tsx`), zod validation.
- **Storage:** one document store with two backends: JSON files under `DATA_DIR`, or Postgres when `DATABASE_URL` is set (ADR 0006).
- **External services, all optional:** Anthropic Claude (assistant and news briefing), Duffel and SerpAPI (flight prices), Open-Meteo (climate), Wikipedia/Wikimedia (images), Wikidata, Wikivoyage, Wikipedia and NOAA SWPC (events), Anthropic Claude (event highlights), Google News search RSS (city and country headlines; Google allows personal, non-commercial use of these feeds).
- **Tests:** Vitest. CI (`.github/workflows/ci.yml`) runs typecheck, tests and build on every push and pull request.

## Data sources

- Cities: `data/worldcities.csv` (name, coordinates, country, population; origin not recorded in this repo), matched to airports from [OurAirports](https://ourairports.com/data/) and capitals from [mledoze/countries](https://github.com/mledoze/countries).
- Towns, islands and regions beyond that list: `data/places.json`, from [Wikidata](https://www.wikidata.org/) (CC0), chosen by [Wikivoyage](https://www.wikivoyage.org/) coverage. Rebuilt with `npm run build:places`; method in ADR 0030.
- Country outlines: [Natural Earth](https://www.naturalearthdata.com/) 1:50m admin-0 countries (public domain), with small islands it lacks (Lampedusa, Incheon, Fernando de Noronha…) taken from 1:10m. Built into `public/geo/countries.json` by `npm run build:countries`.
- Native city names: [Wikidata](https://www.wikidata.org/) (CC0), matched through [GeoNames](https://www.geonames.org/) ids (CC BY 4.0). Rebuilt with `scripts/build-native-names.ts`.
- Events, fetched or computed at run time and cached in the document store (`events-live.json`, nothing committed; refreshed by the `events` job and, for the sources that are due, by requests). Status per source: `GET /api/overlays/events/status`. Method in ADR 0021.
  - [Wikidata](https://www.wikidata.org/) (CC0), SPARQL: local festivities (festivals that are not film, music, theatre, arts, literature, comics, pride, conference or sport), country-wide festivities placed on a capital and its biggest airport cities, solar and total lunar eclipses. Every 7 days.
  - [Wikivoyage](https://en.wikivoyage.org/) and [Wikipedia](https://en.wikipedia.org/) text (CC BY-SA), found through [Wikidata](https://www.wikidata.org/): the seasonal highlights of each city, read by Claude (`EVENTS_MODEL`, default `claude-haiku-5-5`) from the sections of the city's articles and of the regions above it that carry seasons. Each highlight must quote the text it rests on and the quote is checked against the text sent (a highlight whose quote is not found is dropped); the quote and its source are shown with the event as evidence. The text is not stored, only the highlights. Rolling and polite (requests a second apart with a User-Agent, a call budget per run, each city kept 120 days). Without `ANTHROPIC_API_KEY` this source reports "no Anthropic key" and adds nothing.
  - [NOAA Space Weather Prediction Center](https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json) planetary K-index forecast (public domain): an aurora alert when the next three days reach Kp 5. Every 3 hours.
  - Computed from Meridian's own data, not fetched: northern lights seasons from each city's geomagnetic latitude (dipole approximation), peak and shoulder tourism seasons from measured visitor nights (ADR 0013) and the Comfort Index, and rainy, dry and snow seasons from each city's monthly climate normals.
- Climate: [Open-Meteo](https://open-meteo.com/) historical data, 2015–2024.
- Quality of life: [UNDP Human Development Index](https://hdr.undp.org/), [World Happiness Report](https://worldhappiness.report/) via [Our World in Data](https://ourworldindata.org/), [World Bank](https://data.worldbank.org/) homicide and PM2.5 data, and [Open-Meteo Air Quality](https://open-meteo.com/en/docs/air-quality-api) (CAMS) for major cities.
- Beauty: [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), [Natural Earth](https://www.naturalearthdata.com/) lakes, UNESCO World Heritage sites from Wikidata, [Wikimedia Commons](https://commons.wikimedia.org/) and English Wikipedia geotags. Built with `scripts/build-livability.ts`; method in ADR 0008.
- Time zones and landmasses per city (`data/city-geo.json`): [Natural Earth](https://www.naturalearthdata.com/) 1:10m land (public domain) and [@photostructure/tz-lookup](https://github.com/photostructure/tz-lookup) (CC0, from timezone-boundary-builder). Rebuilt with `npx tsx scripts/build-city-geo.ts`; method in ADR 0010.
- Distance to the sea per city (`data/city-coast.json`, the solver's "by the sea"): [Natural Earth](https://www.naturalearthdata.com/) 1:10m coastline (public domain). Rebuilt with `npm run build:coast`; method in ADR 0015.
- Visa and entry requirements (`data/visa-requirements.json`): [Passport Index Data](https://github.com/imorte/passport-index-data) (MIT, scraped from passportindex.org; dataset of 17 February 2026, pinned commit), and each destination's passport-validity wording from the UK FCDO's travel advice via the [GOV.UK content API](https://www.gov.uk/api/content/foreign-travel-advice) (Open Government Licence). Rebuilt with `npm run build:visa`.
- Curated visa rules (`data/visa-curated.json`, by hand, each row with its source link and checked date): the Schengen Area and 90/180 (European Commission, Regulation (EU) 2016/399), rolling and per-entry regimes (FCDO, GOV.UK), digital-nomad visas (the issuing governments), yellow fever ([WHO ITH Annex 1](https://www.who.int/publications/m/item/countries-with-risk-of-yellow-fever-transmission-and-countries-requiring-yellow-fever-vaccination-(november-2022))), tax-residency tests (HMRC, Portuguese Tax Authority, NZ Inland Revenue). Method in ADR 0012.
- Trip cost estimates: transport figures are stated formulas (distance × a rate per km), never fares. A stay is estimated only from your own journal's past stays, otherwise it reads "not estimated".
- Map label fonts: Instrument Serif and Noto (SIL OFL 1.1), see `public/fonts/LICENSE.md`.

## Run it locally

```sh
npm ci
cp .env.example .env        # everything in it is optional for local use
npm run dev:all             # app on http://localhost:5173, API on :3001
```

Without any keys the app runs fully on mock data, clearly labelled. Personal data goes to `data/` as JSON files.

To use the journal, trips sync, bookings, Repeat a trip and Watches, set `MERIDIAN_TOKEN` in `.env` and sign in with the same value under **Settings › Account**. The browser keeps a session cookie, not the password (ADR 0009).

## Scripts

| Command | Does |
|---|---|
| `npm run dev:all` | Vite and the API server together, with reload |
| `npm start` | API server, serving the built frontend from `dist/` |
| `npm run build` | Typecheck and build the frontend |
| `npm run build:vercel` | `build`, then write Vercel's Build Output API to `.vercel/output` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest. Set `TEST_DATABASE_URL` to also run the Postgres tests against a scratch database |
| `npm run build:data` | Rebuild `data/airports.json` (needs Bun) |
| `npm run build:place-data` | Rebuild `data/country-data.json` and `data/city-data.json` from Eurostat, World Bank, Ookla and Wikipedia (hours; `PAGEVIEW_MAX`, `OOKLA_QUARTER` limit it; cached in `data/cache/realdata`) |
| `npm run build:visa` | Rebuild `data/visa-requirements.json` from Passport Index Data (pinned commit; `PASSPORT_INDEX_REF` to move it) and the FCDO's passport-validity pages; cached in `data/cache/visa` |
| `npm run build:places` | Rebuild `data/places.json` from Wikidata; then run `build-city-geo.ts` and `build:coast` for the new places. Answers are cached in `data/cache/places`; delete it to fetch again (slow, Wikidata limits the rate) |
| `npm run build:coast` | Rebuild `data/city-coast.json` (distance to the sea for cities within 100 km) from Natural Earth's 1:10m coastline |
| `npm run build:seasonality` | Rebuild `data/seasonality.json` from Open-Meteo (needs Bun) |
| `npm run backfill:climate` | Fill `data/climate-normals.json` (monthly PM2.5, weekly normals) cell by cell within Open-Meteo's free-tier limits; resumable. `-- --wait` sleeps through limits, `-- --dry-run` prints the plan |

## Configuration

| Variable | Needed for |
|---|---|
| `DATABASE_URL` | Postgres for personal data. Required on hosts without a persistent disk (Vercel) |
| `DATA_DIR` | Where JSON files and caches go when there's no database. Default `./data` |
| `MERIDIAN_TOKEN` | The owner's password (Settings › Account) for the journal, trips sync, bookings, Repeat a trip, imports, watches, visas and Plan › Days, and the Bearer token for automation. Also needed to create a trip's share link and calendar feed; the links themselves open without it, since each carries its own token and can be turned off from the trip. Unset means those stay locked |
| `SESSION_SECRET` | Signs the session cookie. Optional: when unset the key is derived from `MERIDIAN_TOKEN`, and changing the password signs every browser out |
| `SESSION_TTL_DAYS` | How long a sign-in lasts. Default 30 |
| `CRON_SECRET` | Vercel only. Lets the daily job run pass the gate: its own value (accepted for `/api/jobs/daily` and `/api/watches/run` only) or the same value as `MERIDIAN_TOKEN` |
| `MERIDIAN_ALLOWED_ORIGINS` | Only if the frontend is served from another origin than the API: comma-separated origins allowed to call it with the session cookie |
| `TRUST_PROXY` | Number of proxy hops in front of the server, so rate limits and the sign-in lockout see the real client address. Not needed on Vercel |
| `RATE_LIMIT` | `off` disables the rate limits (local load tests only) |
| `ANTHROPIC_API_KEY` | Claude for Ask, city research and the news briefing, instead of the mock and rule-based paths |
| `AGENT_MODEL` | Default Claude model for Ask and research (`claude-opus-5-5`, `claude-sonnet-5-5` or `claude-haiku-5-5`). Default `claude-opus-5-5` |
| `NEWS_BRIEF_MODEL` | Model for the city news briefing. Default `claude-haiku-5-5` |
| `DUFFEL_API_KEY`, `SERPAPI_KEY` | Real flight offers and prices instead of mock ones. Also let the re-plan check watch the next move's fare (it never uses mock prices) |
| `ALERT_WEBHOOK_URL` | Where every Notice is POSTed as JSON (`text`, `kind`, `title`, `body`, `url`) |
| `PUBLIC_URL` | The app's public address, so alerts sent by email, Telegram, ntfy and webhook can link back. Falls back to `RENDER_EXTERNAL_URL` or Vercel's production URL |
| `RESEND_API_KEY` or `SMTP_URL`, with `ALERT_EMAIL_TO` | Email alerts. `SMTP_URL` is `smtp://user:pass@host:587` (or `smtps://` for port 465). `ALERT_EMAIL_FROM` sets the sender (Resend's test sender only delivers to your own Resend address) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Telegram alerts. `TELEGRAM_CHAT_ID` is your own chat and also the only chat the Atlas bot answers |
| `TELEGRAM_WEBHOOK_SECRET` | Turns on the Atlas bot at `/api/telegram/atlas`. Telegram sends it back in a header and the route refuses anything else. Register the webhook with `https://api.telegram.org/bot<token>/setWebhook?url=<PUBLIC_URL>/api/telegram/atlas&secret_token=<secret>`. Without it the route answers 404 |
| `ATLAS_ROUTINE_FIRE_URL`, `ATLAS_ROUTINE_TOKEN` | The Atlas routine's API trigger, from its settings on claude.ai. Needed to start a run from the bot, from `npm run atlas -- run` or from the Scout screen. Without them a run is recorded as failed |
| `VISA_ROUTINE_FIRE_URL`, `VISA_ROUTINE_TOKEN` | The API trigger of the monthly visa-rule routine (`docs/routines/visa-rules.md`), from its settings on claude.ai. Without them nothing rereads the rules, and the Days page says the check is overdue after 45 days (ADR 0029) |
| `VISA_CHECK_RUNNER`, `VISA_CHECK_MODEL` | `VISA_CHECK_RUNNER=api` makes the server read the rule sources itself with `ANTHROPIC_API_KEY` instead of the routine (web pages only; one page a day on Vercel). Model default `claude-haiku-5-5` |
| `NTFY_TOPIC` | ntfy alerts. `NTFY_SERVER` for a self-hosted server (default `https://ntfy.sh`), `NTFY_TOKEN` for a protected topic |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Web Push. Make keys with `node scripts/generate-vapid.mjs`; the subject is a `mailto:` or https address that push services may see. Then subscribe each device in Settings › Alerts |
| `DAILY_JOBS_AT`, `DAILY_JOBS` | Time (UTC, `HH:MM`, default 06:17) of the in-process daily run on a long-running server; `DAILY_JOBS=off` turns it off. Vercel uses its cron instead |
| `CLIMATE_JOB`, `CLIMATE_JOB_HOUR_UTC`, `CLIMATE_JOB_BUDGET` | The nightly climate backfill: `CLIMATE_JOB=off` disables it, it runs at the given UTC hour (default 3) and spends up to the budget of weighted Open-Meteo calls (default 2500, about 29 cells). Runs in the long-lived server (`npm start`), not on Vercel; there use `npm run backfill:climate` |
| `OPEN_METEO_MINUTELY_BUDGET`, `OPEN_METEO_HOURLY_BUDGET`, `OPEN_METEO_DAILY_BUDGET` | Our own ceilings on weighted Open-Meteo calls, kept under the free tier's 600 / 5,000 / 10,000. Defaults 400 / 3500 / 7000 |
| `NOTION_TOKEN` | Notion internal integration token for the Notion import. Share your databases with that integration. Without it, upload a Notion export instead |
| `NOTION_SEASONS_DB`, `NOTION_RESEARCH_DB`, `NOTION_RESEARCH_PAGE` | The Travel Seasons database, and the Location Research database or page. Ids or links; Settings › Notion can override them |
| `NOTION_WRITE_BACK`, `NOTION_WRITE_BACK_DB` | `NOTION_WRITE_BACK=1` allows writing the rotation back to a Notion database (also switched on in Settings). Off by default |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GMAIL_TOKEN_KEY` | In-app Gmail import: a Google OAuth web client with the Gmail API enabled, and a secret of 32+ characters that encrypts the saved refresh token (`openssl rand -hex 32`). Register `<your address>/api/gmail/callback` as the redirect URI |
| `GOOGLE_REDIRECT_URI`, `GMAIL_BACKFILL_FROM_YEAR` | Set the redirect URI when a proxy hides the public address; how far back the first sync reads (default three years) |
| `PASSPORT_INDEX_REF`, `PASSPORT_INDEX_UPDATED` | `npm run build:visa` only: the Passport Index Data commit to read and the dataset date to record with it. The committed file uses commit `9c59780` of 17 February 2026 |
| `VITE_API_BASE_URL` | Only if the frontend is served separately from the API |

## Deploying

Production runs on Vercel with Supabase Postgres. Any Node host works too (Render, Railway, Fly.io, a VPS). See `docs/DEPLOY.md` for the steps for each, and `scripts/copy-data-to-postgres.ts` for moving file data into a database.

## Repository layout

```
src/            React app: screens/, shell/ (layout, nav), ui/ (components), lib/ (client logic)
server/         Hono API: app.ts (routes), index.ts (Node server), vercel.ts (Vercel function)
  routes/       one file per /api/* area
  lib/          domain logic, storage (jsonStore.ts, pgDocuments.ts), agent tools
scripts/        dataset builders, Vercel build, data copy to Postgres
data/           read-only datasets (cities, airports, seasonality, phenomena)
plans/          seasonal trip plans as an importable file (Settings › Trips › Import)
docs/
  adr/          architecture decisions, numbered
  design/       UI and feature design briefs
  specs/        build specs and task logs, kept for history
  DEPLOY.md     hosting
```

## Known gaps

Open decisions carried over from the old wiki:

- **Rate limits are per server process.** On Vercel each warm instance counts on its own and forgets on a cold start, so the limits on Ask, news and flight search slow abuse down but are not a hard budget (ADR 0009). The sign-in lockout is stored and does not have this gap.
- **Climate coverage is partial and fills in slowly.** Open-Meteo's free tier allows about 80 climate cells a day, so the committed `data/climate-normals.json` holds the first 39 of 5,463 cells (49 cities with weekly normals, 48 with air quality; 134 of 5,878 cities have any monthly figure, counting the 120-city seed and on-demand fetches). The nightly job and `npm run backfill:climate` close the rest, about 70 days of quota. Cities without air or weekly data show "no data yet" and fall back to months; the air penalty is not applied to them.
- **Crowds are real only in part.** Country arrivals per resident cover most cities; monthly busyness is measured only in Europe (Eurostat nights) and for 920 big cities (Wikipedia views, a weak signal). Elsewhere it falls back to the labelled comfort-curve proxy (ADR 0013).
- **Cost and rent are mostly country-level.** City-level cost exists for 181 cities and rent for 41 (Eurostat); the rest use the World Bank price level, marked as a country figure and an estimate. Cities in countries with no price level show no cost.
- **Events are what a few public sources, Claude's reading of them and Meridian's own data know.** Local festivities follow Wikidata's notability: well-known festivals appear, small local ones are mostly absent, and a plain "festival" that Wikidata files without a film or music type can slip through (the Festival d'Avignon is one). Recurring events carry a month, or months, not dates. Moving festivals have no month in Wikidata: Chinese-calendar ones (Lunar New Year, Tết, Mid-Autumn, Duanwu) are dated from the runtime's ICU calendar (a date can be a day off when the new moon falls near midnight), Hindu lunar ones (Diwali, Holi, Navratri) get an approximate month, and Easter-relative, Thai lunar (Loi Krathong) and Islamic ones are left out. Country-wide festivities are placed on a capital and three airport cities and the filter that drops observance days still lets some through (Feast of the Annunciation, St John's Eve). Wikidata classes few lunar eclipses as total, so none in the next 36 months shows today except June 2029; a lunar eclipse has no city unless Wikidata lists a country. Solar eclipse paths are approximated by a point and a country list. Seasonal highlights are what Claude finds in a city's Wikivoyage and Wikipedia articles (and its regions'): a place with a thin article has few, the model can miss one or misread a month, and the quote shown with each event is evidence that the text says it, not proof that it is right. They need an Anthropic key, and fill slowly: about 8 requests and one to three Claude calls per city, so the owner's places first and then the rest over days (ADR 0021). Climate seasons exist for the cities with monthly normals (134 in the committed data). Tourism seasons exist for the cities with measured visitor nights (643 in the first run) and a shoulder season only where the climate is cached (25). The first fill of an empty store takes a minute or two; each source is saved as it arrives, so on Vercel the map shows events from the first sources within seconds and the rest follow on later requests or the daily cron (ADR 0021).
- **Real booking is a hand-off.** Meridian never takes payment. Flights and stays are booked on other sites and recorded on the trip by hand; nothing checks a recorded booking against the airline.
- **Ground transport is a guess.** The mode defaults from distance and landmass, and times and costs are formulas. There is no timetable, rail-network or fare data.
- **Stay prices have no market source.** Only prices you enter, or your own journal's past stays, are used.
- **Visa data is a snapshot and partly an assumption.** Entry requirements come from a scraped dataset (17 February 2026) and are only as current as it; where an official source was newer (Thailand's 30 days from 15 September 2026) a curated row wins, but other changes since then are not known. The dataset gives days without saying how they count, so Meridian counts them per entry unless a curated row says otherwise (10 do). Overseas territories (French Guiana, Réunion, Aruba, Gibraltar and others) have no row and read "no data". Passport validity is FCDO's wording for British passports. Purpose of stay (work, study), visas you already hold and extensions are not modelled; enter an extension as your own rule. Not legal advice (ADR 0012).
- **Curated rows are few, on purpose.** Their sources are read again monthly once the routine is connected; the Passport Index dataset is not, and is rebuilt by hand. Ten counting regimes, five digital-nomad visas (Colombia's left out: its official site could not be reached), four tax tests and the WHO yellow-fever list of November 2022 (revised January 2023, WHO's latest). Everything else uses the dataset or the general 183-day rule, labelled.
- **The solver is a beam search over half months.** It is fast and explains itself but is not exhaustive, and it places stays on the 1st and 16th except around fixed stays.
- **Some re-plan shifts depend on outside services.** Fare shifts need `DUFFEL_API_KEY` or `SERPAPI_KEY`; temperature shifts use the ERA5 archive (5 days behind, with a shared daily quota); air shifts need the place's PM2.5 normal from the climate backfill. Whatever can't be checked is listed as not checked.
- **The Notion and Gmail bridges are tested against mocked HTTP only.** Neither the Notion API nor a live Google consent was reachable where they were built (ADR 0017). Mail without schema.org markup is counted and skipped, not read by a model; the stored prompt in `docs/ingest/gmail-import-task.md` still covers that.

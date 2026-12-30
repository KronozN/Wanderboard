# Wanderboard
Next.js trip planner that builds an itinerary around what the traveller asks for. Say where, when, how many people, how much and what you enjoy, and it plans the trip, or explains what your budget does cover. You can also search a destination, compare postcards and plan by hand. Either way it suggests swaps when rain or a closure breaks the plan.

## Run
```bash
corepack enable            # once, to get pnpm
cp .env.example .env.local # add GOOGLE_PLACES_API_KEY (Places API (New) and Routes API, Google Cloud)
pnpm install && pnpm dev   # http://localhost:3000
pnpm test && pnpm typecheck
```
## How it works
- `lib/engine/` is the planner: pure, deterministic functions with no network or AI. `build.ts` groups stops into days and orders them, `schedule.ts` times them and reports issues, `edit.ts` moves them, and `adapt.ts` finds affected stops, scores alternatives and applies approved ones. Scoring weights are at the top of `adapt.ts`, rain and wind thresholds at the top of `weather.ts`.
- `lib/autoPlan.ts` is behind "Plan for me". It picks the most comfortable style the budget covers, then drops pricier places. If that still costs too much, it offers a shorter trip or the cheapest plan it found.
- `lib/providers/` wraps outside services behind `PlacesProvider`, `EventsProvider` and `WeatherProvider`. Register replacements in `index.ts`. Keys stay server-side. `request.ts` gives them all the same timeout and error handling, and each search returns warnings for anything it could not load.
- `lib/server/` holds accounts and their data, and `/api/trips`, `/api/saved` and `/api/feedback` serve it. `trips.ts` saves in transactions, with a revision check and up to 50 earlier versions. Deleting an account, on `/account`, removes everything stored for it in one transaction.
- `lib/storedTrip.ts` defines what is stored, in the browser and in the database: place IDs and the traveller's own data, never Google's place details. `lib/openTrip.ts` and `lib/places.ts` look the details up when a trip is opened, which makes billed requests. Travel times aren't stored either.
- `lib/routes.ts` looks up real travel times when a trip is opened: on foot for short legs, by public transport for longer ones, and by car where there is none. They are kept in memory for up to an hour and never stored. Plans are built with our own estimate, because checking every order of stops would cost too much.
- `lib/engine/retime.ts` suggests new start times when a real route takes longer than the plan allows. The traveller accepts them for each day.
- `lib/engine/taste.ts` turns a traveller's "Good for me" and "Not for me" answers into their next plans. Disliked places are left out of plans and swaps, liked ones move up, and each kind of place gets a larger or smaller share of the stops, never none. It uses only their own answers, and without any, plans are the same as before.
- `lib/engine/confidence.ts` decides how far to trust place details and forecasts, and when they are too old. Every stop shows where its details come from.
- `lib/server/tripShares.ts` makes view-only links to trips in an account, and decides what strangers may see. `/shared/[token]` shows it. A view costs about 4 billed place searches; travel times there are our estimates, to save on lookups. The link's secret is kept out of Sentry and Vercel's statistics.
- `lib/server/tripCheck.ts` checks trips in the background and emails their owners. See Email alerts below.
- `lib/providers/gtfsAlerts.ts` reads official transport alerts, and `lib/engine/disruptions.ts` picks those that affect a ride in the trip. `transitNetworks.ts` lists the networks. Alerts name lines and stops by id, so `data/transit/` holds their names and positions: run `pnpm data:transit` every few months, or when Sentry reports unknown lines.
- `lib/rateLimit.ts` limits API requests per visitor and in total. Each route sets its own limits.
- `lib/server/quota.ts` caps what each billed Google service is asked in a day. The limits are settings in `.env.example`. With a database all server processes share one count. Without one, or when it doesn't answer, each process counts for itself.
- `lib/server/pendingLinks.ts` allows an address 3 unused sign-in links at a time, so that nobody can flood an inbox. `next.config.mjs` sets the security headers. They don't restrict scripts.
- `app/icon.svg` is the icon, in the browser tab and the header. `app/apple-icon.png` is the same drawing at 180 by 180 pixels with square corners, because phones round them. Replace both together.
- `hooks/useKeptFocus.ts` keeps keyboard focus in place when its button is moved, removed or disabled.
- `lib/circuitBreaker.ts` notices a provider that failed 5 times in a row. For 30 seconds travellers then get an answer at once instead of waiting, and one request at a time tests whether it is back. Saved forecasts and destinations are still shown.
- `hooks/` holds state and data loading for the screens. `components/discover/`, `components/autoplan/` and `components/planner/` hold the parts of each screen.
- `lib/backend.ts` describes where trips are kept. `lib/localBackend.ts` keeps them in this browser, and `lib/accountBackend.ts` in the account of a signed-in traveller. `components/LibraryProvider.tsx` picks one. Both check the revision, so two tabs or devices can't overwrite each other.
- `lib/parseQuery.ts` reads phrases like "three days exploring Melbourne" or "4 days in Sydney for 2 people under $1500" with rules.

## Accounts database (optional)
1. Create a Postgres database with PostGIS available, and fill in the accounts section of `.env.local`.
2. Run `pnpm db:migrate`. For Neon or Supabase, use the direct connection string for this step.
3. After changing `lib/server/schema.ts`, run `pnpm db:generate`, read the new SQL in `drizzle/`, and commit it.

Backups still hold a deleted account until they expire, and a restore brings it back. `docs/backup-policy.md` sets how long they are kept and how to restore safely.

Tests need none of this: they run Postgres in process.

## Email alerts (optional, needs accounts)
A signed-in traveller can turn on emails for a trip. Once a day, `/api/cron/check-trips` checks the weather for the next 7 days, and each stop's opening hours 7, 3 and 1 days before the visit. Each problem is emailed once, and the plan never changes.

1. Set `CRON_SECRET`. The option stays hidden without it.
2. Run `pnpm db:migrate`.
3. On Vercel, `vercel.json` runs the check at 06:00 UTC, on the production deployment only. Elsewhere, run `curl -H "Authorization: Bearer $CRON_SECRET" https://your-address/api/cron/check-trips` once a day from your own scheduler.

Each stop costs 3 billed Google lookups, plus one on other days when bad weather is forecast during the visit. Emails leave out place names, because Google's terms limit passing its content on.

## Monitoring (optional)
1. Create a Next.js project on [Sentry](https://sentry.io) and set the values in the last section of `.env.example`. The region where Sentry keeps the data is chosen when the organisation is created and can't be changed later.
2. In Sentry, add an uptime monitor for `/api/health`. It fails when the app is down or the accounts database doesn't answer. Each check wakes a database that sleeps when idle, such as Neon's, so frequent checks keep it running and billed.
3. In Sentry, add an alert for new issues, and choose who gets it.

- `lib/server/report.ts` reports unexpected server errors, and provider failures: timeouts, outages and refused requests such as a used-up Google quota. Each provider problem is sent at most once in ten minutes per server process, so an issue's event count says nothing about how many people were affected.
- `lib/sentryOptions.ts` keeps identity, addresses, cookies, headers, bodies, query strings and database values out of reports. `tests/report.test.ts` checks it. Performance tracing and session replay are off.

## Rules the engine keeps
- Nothing changes without approval. An edit re-times only the days it touches. Locked, booked and completed stops are never swapped.
- Unknown is not a pass: a place with unpublished hours is never suggested as an alternative, and wheelchair trips use confirmed entrances only.
- Every accepted change keeps the previous version, which can be restored.

## Known limits
- Opening a trip or the saved places page needs Google to answer, because place details are not stored.
- Travel times come from Google where it has a route, and are labelled as our estimate where it doesn't. Driving times ignore traffic. Public transport times beyond about 14 weeks ahead use an earlier date with the same weekday. Routes aren't checked for wheelchair access.
- Costs and visit lengths are estimates.
- Hours are for a regular week, not public holidays.
- Places we can't tell are indoors or outdoors get no rain warning. The stop says so.
- Forecasts reach about 16 days, get less certain after three, and are checked when a trip is opened. Background checks need an account, run once a day, and skip the day itself.
- Transport disruptions are checked in South East Queensland, Cairns and Melbourne (trains and trams, with a key). Elsewhere the trip page says they aren't. Moves of ordinary bus stops are left out.
- Park closures and fire bans aren't checked. Stops in nature link to the official page in New South Wales, Queensland and Victoria.
- Budgets and costs are in US dollars. Flights are not included.
- Festivals in `data/festivals.json` have approximate dates and are labelled unconfirmed. Ticketmaster is strongest in the US and Europe.
- Rate limits are counted in each server process, so on Vercel or with several containers the real limit is higher. They identify visitors by the last `X-Forwarded-For` address, so run Docker behind a proxy that sets it.
- The app's daily limits don't know Google's own count, so set a daily quota on the key as well. The search limit covers about 50 plans built, trips opened or areas explored a day, because each takes 4 searches. Limits start again at midnight UTC. Until then, new plans wait (search), trips with places the area search didn't find don't open (search or details), photos are left out, and travel times are our estimates (routes).
- **Not ready for commercial use.** See `docs/provider-licensing.md` for what each provider still needs, and the checklist in `docs/privacy-policy-draft.md`.
## Deploy
- Vercel: push to GitHub, import the repo, add the env vars in Project Settings, for Production only: sign-in works only at the address in `BETTER_AUTH_URL`, so previews can't use it. `vercel.json` runs the app in Sydney, next to the database. If you move the database, change both.
- Docker (add `--build-arg NEXT_PUBLIC_SENTRY_DSN=...` for error tracking): `docker build -t wanderboard . && docker run -p 3000:3000 --env-file .env.local wanderboard`

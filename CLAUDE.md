# CLAUDE.md — Milo Mileage Tracker

Guidance for Claude Code when working in this repository.

## What this is

Milo is an IRS-auditable mileage tracker. It is a **single self-contained
`index.html`** — all markup, CSS, and JavaScript live in that one file. There is
**no build step, no framework, and no bundler.** It is served as a static page
from GitHub Pages and installs as a PWA on iPhone (Add to Home Screen).

Live: https://jordoncissna.github.io/mileage-tracker

## Architecture (read before editing)

- **App logic is one file** (`index.html`), plus a thin PWA layer:
  `manifest.webmanifest`, `sw.js` (service worker: network-first navigations,
  stale-while-revalidate for icons + the jsdelivr CDN scripts; never touches
  googleapis/supabase.co traffic), and `icons/`. Bump the `CACHE` name in
  `sw.js` only if you change the caching strategy — HTML updates flow through
  automatically via network-first.
- **`index.html`** structure, in order:
  - external `<script>` tags: Google Maps JS API, Supabase JS, qrcode
  - a single large `<style>` block
  - the `<body>` markup (nav, trip entry, history, analytics, settings, modals)
  - one large inline `<script>` block holding all application logic
- **State:** an in-memory `trips` array and a `cfg` settings object.
- **Persistence:**
  - Supabase (Postgres + Auth, row-level security) is the source of truth for trips.
  - `localStorage` holds device-local settings. Keys: `ml3_trips` (cache),
    `ml3_set` (cfg: rates, home/office, commute toggles, auto-classify rules),
    `ml3_colw` (remembered History column widths, `{route,purpose}` in px —
    supersedes the old Route-only `ml3_routew`, which is still migrated on
    load), `ml3_geo` (address→[lng,lat] geocode cache for the map ghost layer;
    failures cached as null).
- **Maps:** Google Maps JS API (Places autocomplete + Geometry for distance).
  The log map is **always** driven: `previewLogRoute()` follows the address
  fields (debounced), `drawTripOnMap()` draws the pair — Directions when it can
  answer, a dashed geocoded straight line when it can't — and the saved trip
  stays drawn after the overlay closes. `gShownTrip` remembers what is on the
  map so `applyMapMode()` can redraw it after a theme rebuild.
- **Auth email:** Resend SMTP via Supabase.

- **`ios/` is a separate experiment, not part of Milo.** `DriveTest` is a small
  native app that records whether iOS really wakes an app when the owner drives
  off, before anything is spent on a phone version. It shares no code, account
  or data with `index.html`. The rules for what counts as a drive are in
  `DriveDetector.swift`, kept free of iOS frameworks so `ios/Checks/main.swift`
  can run made-up journeys through it. `.github/workflows/ios-drive-test.yml`
  runs those and builds the app, because neither can be done without Swift.

## Data model

**Supabase `user_prefs` table** (one row per user): `user_id`, `rules` (jsonb),
`dismissed` (jsonb), `updated_at`. Created by `supabase/user_prefs.sql`, which
the owner runs once in the SQL editor. Auto-classify rules sync through it:
rules are **last-write-wins** by `updated_at` so a deletion sticks, dismissed
suggestions are **unioned** so waving one away on a phone can't un-dismiss it on
a laptop. If the table is missing, `loadPrefsFromSupabase()` detects it, turns
sync off for the session and says so under the rules panel — trip logging must
never depend on it.

**Supabase `user_plan` table** (one row per user): `user_id`, `plan`,
`plan_expires_at`, `referral_code`, `referred_by_code`. Created by
`supabase/user_plan.sql`. Groundwork only — **every plan unlocks everything**.
`can(feature)` is the single decision point; `ALWAYS_FREE` (export, tax report,
viewing/logging/editing/deleting trips) can never be gated by anything, and the
tests enforce that even for an expired plan. `PLAN_FEATURES` is empty on
purpose: adding an entry is what would introduce a limit, deliberately.
Referral codes are short random strings (`newReferralCode()`), never the
Supabase user id — that used to be in every invite link. An inbound `?ref=` is
captured by `captureReferral()` at load into `ml_referred_by`, stripped from the
URL, and written **once** when the plan row is first created. Codes are stored
as plain text rather than resolved to a user, because RLS means one account
can't read another's row; resolving them is a server-side job for when rewards
are actually granted. If the table is missing, plan tracking turns off and says
so in Settings — trip logging must never depend on it.

**Receipts:** a photo per trip, in a **private** Supabase Storage bucket
(`supabase/receipts.sql` creates the bucket, the `trips.receipt_path` column and
the policies). Objects live at `<user id>/<trip id>/<ts>-<rand>.<ext>` and the
storage policy compares that first folder against `auth.uid()`, so one account
can never reach another's files. Viewing always goes through a 5-minute signed
URL — the bucket is never public. `shrinkImage()` caps the long edge at 1600px
and re-encodes at JPEG 0.8 before upload, because phone photos are megabytes and
a legible receipt is not. The filename carries a random suffix: `Date.now()`
alone collided for two uploads in the same millisecond, which silently orphaned
the replaced file. If the bucket or the column is missing, the trip still saves
and `updateTripInSupabase()` retries without the receipt field.

**Supabase `trips` table:** `id`, `user_id`, `date`, `miles`, `from_addr`,
`to_addr`, `purpose`, `category`, `coords`, `from_latlng`, `to_latlng`.

**Local trip object:** `{ id, date, miles, from, to, purpose, category, coords,
fromLatLng, toLatLng, supaId, isCommute? }`. Note `isCommute` (manual override)
is **local only** — it is not persisted to Supabase yet.

**CSV export** carries Date, From, To, Purpose, Category, Miles, Rate,
Deductible Value, Vehicle — no Commute column, and it exports the *filtered*
ledger, not the whole year.

**Categories:** Office Visit, Blockchain Work, Team Meeting, Client Meeting,
Business Errand, Conference / Event, Bank / Finance, Office Supplies, Other
Business, Personal (Non-deductible).

**Deductibility:** `deductibleValue()` / `deductibleMiles()` return 0 only for
category `Personal (Non-deductible)`. The commute concept was REMOVED by owner
decision (isCommute() always returns false; legacy cfg flags are forced off on
load) — every logged trip is a business write-off. `addrMatches()` /
`normalizeAddr()` survive for Home/Office labels and saved-route matching.

**Deletes commit upstream immediately.** `del()` and `deleteDupSelection()`
call `deleteFromSupabase()` straight away and use the undo toast only to
*re-insert*. The delete used to be deferred to the toast's 6s expiry, so a
refresh inside that window left the row on the server and the next load pulled
it back — the "I deleted it and it came back" bug. Don't move it back onto a
timer.

**Sync is idempotent, deliberately:** duplicate rows in the ledger came from
the sync path, not from `addTrip()`. `loadFromSupabase()` is single-flight
(`_supaLoading`), skips trips whose insert is still in flight (`_saving`), and
*adopts* a matching server row (`tripFingerprint()`: date + route + miles +
purpose) instead of inserting a second copy. `saveToSupabase()` stamps `supaId`
on the trip object itself, so a refresh swapping the `trips` array mid-insert
can't strand a trip as permanently unsynced. Don't loosen any of these without
running `tests/sync.test.js`.

**Rates follow the day of the drive, not the year.** The IRS changed 2026 on
July 1, so `cfg.rates` is keyed by period: `2026` is January to June, `'2026b'`
is July to December, other years have one entry. Always go through
`tripValue(miles, date)` for money (it rounds each trip to the cent, so rows sum
to totals) and `rate(trip.date)` for the rate; never read `cfg.rates[year]` or multiply a year's miles by one
rate. `IRS_RATES` holds the published figures (add the new year there and an
input `r<key>` in Settings each December), `upgradeRates()` corrects devices that
saved the old single 0.700 while keeping a rate the owner chose, and `rateTxt()`
formats, because `toFixed(2)` turns 0.725 into 0.73. `today()` is the **local**
day; UTC put evening trips on tomorrow's date.

**Round trips are ONE line item:** the round-trip toggle doubles the trip's
miles (or uses the Maps round distance) instead of logging a separate return
trip; in multi-stop batches the return distance folds into the last leg.

## Key functions (search these names in index.html)

- `addTrip()` — create a trip from the entry form (builds `from`/`to` from the
  visible street/city/state fields via `buildAddr()`).
- `clearF()` — reset the entry form.
- `filteredTrips()` — the year/month/category slice the ledger is showing;
  `renderH()` and `doExport()` both use it so Export CSV matches the screen.
- `renderH()` — render the history table. Sorting is driven by the `fSort`
  dropdown value, which is the single source of truth; `sortBy()` maps a header
  click onto it. Every column therefore needs a `<option>` for **both**
  directions or the header's arrow lies — it used to strip the direction off
  Route/Purpose/Category, and there was no `purpose` option at all, so clicking
  Purpose moved the arrow and sorted nothing.
- `gapDays()` / `renderNudge()` — the unlogged-day reminder on Home. Reports only
  that a day is empty, never that a trip was missed; learns which weekdays the
  owner actually logs; silent under 5 trips; `cfg.nudgeOff` turns it off.
- `renderAnalytics()` — render hero stats, the SVG period chart, category bars.
- `suggestFor()` / `ruleMatches()` — auto-classify rules engine (suggest-and-confirm).
- `loadPrefsFromSupabase()` / `savePrefsToSupabase()` / `schedulePrefsPush()` —
  rules + dismissals sync. `persistCfg()` is the single write point and pushes
  only when the rules fingerprint actually changed.
- `addrSuggest()` / `acPick()` / `savedAddrMatches()` — the address suggestion
  dropdown under each Street field. Our own list, not Google's `.pac-container`
  (which fights the draggable overlay's stacking and scrolling). Previously
  driven addresses rank first and are offered even when Places can't answer.
- `previewLogRoute()` / `drawTripOnMap()` / `drawStraightRoute()` — the live map
  preview behind the log overlay.
- `showTip()` / `hideTip()` / `hint()` — the one tooltip system (`#tip`). Add
  `data-tip` (or a plain `title`) to anything; `data-key` adds a shortcut chip.
  The native `title` is lifted off while ours shows and put back after, so tests
  can still select on it. `hint(text, about)` is the "?" button, which opens on
  tap because touch has no hover. Tip text goes in with `textContent`.
- `ic(name)` — an icon from the `<symbol id="i-…">` sprite at the top of
  `<body>`. Don't add emoji to the UI. `tests/dom.test.js` fails on a name that
  isn't in the sprite.
- `startOnboarding()` / `updateOnboardScreen()` / `saveOnboardingSetup()` — the
  four-step tour. Setup writes the same `cfg.biz` / `cfg.vehicle` / `cfg.home`
  that Settings does, and a blank never wipes a saved value. **It must never
  write a trip**: it used to add a fictional one to a real tax log.
- `uploadReceipt()` / `receiptUrl()` / `deleteReceipt()` / `shrinkImage()` —
  receipt photos. `addTrip()` captures `pendingReceipt` **before** `clearF()`
  runs, or the chosen photo is discarded between save and upload.
- `openTaxReport()` / `printViaFrame()` / `printFrameWhenReady()` — the tax
  report. It prints from a **hidden iframe**, never `window.open`. A new tab is
  a fresh navigation, so anything watching navigations gets to interrupt the
  owner between the button and the report — a wallet extension did exactly
  that, showing "This site may be unsafe" over a mileage log, because
  `github.io` is heavily abused for crypto scams. A frame never leaves the
  page. `printViaWindow()` survives as the fallback. The frame must not be
  `display:none` (browsers refuse to print an unlaid-out frame) and is removed
  after `onafterprint`, with a timeout because that event does not fire
  everywhere.
- `saveToSupabase()` / `updateTripInSupabase()` — sync.
- `captureLogIntent()` / `applyLogIntent()` / `splitAddr()` — the CarPlay deep
  link. iOS suspends the page when backgrounded, so the web can never detect a
  drive; a Shortcut hands one over as `?log=1&to=…&date=…&miles=…&cat=…`.
  `captureLogIntent()` runs beside `captureReferral()` at load, validates every
  field (a bad date/mileage/category is **dropped**, never written), parks it in
  `sessionStorage` under `ml_logintent` so it survives the OAuth redirect, and
  strips the params from the URL. `applyLogIntent()` runs once from
  `onSignedIn()`, fills the form and opens it. **It never saves** — a link
  someone sends must not be able to write a tax record. When a link carries both
  ends and no mileage it calls `calcDist()` via `whenMapsReady()`, because the
  route preview draws the map but never computes a distance — leaving someone
  who just parked to press *Calculate distance* themselves. Documented for
  owners in `faq.html#carplay` as a two-automation recipe: capture the origin at
  CarPlay **connect**, finish at **disconnect**.
- `applyColWidth()` / `fitCol()` / `startColResize()` — resizable History
  columns. Only Route and Purpose get a handle, because only they clamp; a
  column is clamped on a block **inside** the cell (`.route-cell`,
  `.cell-purpose`), never on the `<td>`, because the table is
  `table-layout:auto` where a cell's `max-width` is advisory. A column nobody
  has dragged is left out of storage so it stays content-sized.
- `dupGroups()` / `openDupReview()` — the duplicate-review tool in History:
  groups trips sharing a date and route, preselects only byte-identical
  repeats, bulk-deletes with a 6s undo.

## Conventions

- Vanilla ES: `var`/`function`, terse style, no external libraries beyond the
  three CDN scripts already present. Match the surrounding code.
- New DOM handlers referenced from inline `onclick`/`onpointer*` must be exposed
  on `window` (e.g. `window.addRule = addRule;`) — the inline script runs in its
  own scope.
- Colors and spacing come from CSS variables in `:root` (dark theme) with a
  `body.light` override. Don't hardcode hex where a variable
  exists. Category colors live in the `PCOLOR` map.
- **The look is the road.** Interstate green (`--accent`, `--sign`), lane yellow
  (`--lane`), and the dial and road from the logo (`#scene`, shared by sign-in
  and the tour). Overpass (`--num`) is for headings and big figures, Inter for
  everything else; both are self-hosted in `assets/fonts/`. Use Inter for lines
  with a `·` in them, because Overpass sets that dot tight. The `DESIGN LAYER`
  section at the end of the stylesheet holds the current look and overrides the
  older rules above it.
- **The ledger palette is pinned to WCAG AA by `tests/dom.test.js`**, which
  computes the ratios from the stylesheet rather than a rendered page — edit a
  colour and the suite tells you. The category pills carry a separate
  `body.light .p-*` colour because the `:root` ones are tuned for a dark
  background and every one of them failed on white (Client Meeting was 1.57:1).
  `PCOLOR` is deliberately untouched by that override — the charts are a
  different surface. Dark `--text3` is solved against `--surface3`, the lightest
  surface it lands on, so it clears 4.5:1 everywhere.

## Testing

Tests live in `tests/` and run against `../index.html` with Node + jsdom.

```bash
cd tests && npm install && npm test
```

- `tests/rules.test.js` — pure-logic tests (rules engine, commute/personal
  deductibility, rates). Extracts functions from `index.html` and evals them.
- `tests/dom.test.js` — DOM-level tests via jsdom with Google/Supabase stubbed
  (Clear button, add-trip flow, analytics render). Externals can't be reached in
  a test env, so they are stubbed.
- `tests/sync.test.js` — sync + duplicate hygiene against a recording Supabase
  stub (concurrent loads, adoption, in-flight markers, the duplicate-review
  tool). These are the regression tests for the duplicate pile-up.
- `tests/auth.test.js` — auth-flow tests (Supabase email+password: signup
  validation, login, GoTrue session events incl. TOKEN_REFRESHED/SIGNED_OUT,
  error mapping via `authErrorMessage()`) against a controllable Supabase stub.

**Always run all four suites after changing logic or DOM.** Add a test when you
add a feature.

Unit tests are not sufficient evidence on their own — every bug the owner has
reported passed them. Before calling anything done, follow `.claude/skills/qa/`
(`SKILL.md` for the protocol, `harness.js` for the browser pass):

```bash
cd tests && npm test               # 4 suites, jsdom
node .claude/skills/qa/harness.js  # real Chromium, real clicks, real reloads

# and over a real origin, which is what actually ships:
python3 -m http.server 8899 --bind 127.0.0.1 &
MILO_URL=http://127.0.0.1:8899/index.html node .claude/skills/qa/harness.js
node .claude/skills/qa/journey.js  # one continuous user story, end to end
```

`harness.js` defaults to `file://` for a zero-setup run; `MILO_URL` points the
same checks at a server. `journey.js` is the end-to-end pass and is HTTP-only —
it walks one person through arriving signed out, logging, exporting, correcting,
deleting and reloading, then repeats it at 390px.

## Plans

`PRICING.md` is the proposal. Two rules from it are enforced in code and tests:
the export and tax report are in `ALWAYS_FREE` and can never be gated, and the
free tier's limit (when one exists) belongs on billable Google lookups, not on
trips. Nothing is gated today.

## Changelog

`CHANGELOG.md` is the owner-facing record: what changed and why it mattered, in
plain language, newest first. **Add an entry in the same PR as any change the
owner would notice** — a new feature, a fixed bug they reported, a behaviour
change. Skip it for refactors, tests and tooling. Merged PR bodies are the
engineering detail; the changelog is the readable history.

## Deploy

GitHub Pages serves `index.html` from `main`. To ship a change:

```bash
git add index.html && git commit -m "describe change" && git push
```

Pages rebuilds in ~1 minute. Hard-refresh (Cmd+Shift+R) to clear cache. There is
no longer a numbered-download step — edit `index.html` directly.

## Gotchas

- **Never test via `file://`.** Google Maps and Supabase auth assume the deployed
  origin; on `file://` the script can throw during init and disable handlers that
  are bound near the end of the script (this previously made the Clear button
  look broken). Test on the live URL or a local server (`python3 -m http.server`).
- Client-side keys: the Supabase anon key is public by design (RLS is the real
  protection); the Google Maps key must be HTTP-referrer restricted.
- **Never name an asset file that isn't in the repo.** CSS has no "use it if it
  exists", so a placeholder `url()` costs every visitor a 404 — the optional
  `assets/login-bg.jpg` background is commented out for exactly this reason.
  `tests/dom.test.js` fails if any live `assets/...` reference has no file.
- User-entered text (addresses, purpose, rule fields) must go through `esc()`
  before being rendered via `innerHTML`; CSV cells must go through `csvCell()`.

## Roadmap

- [x] ~~Commute exemption~~ (removed by owner decision — see Deductibility)
- [x] Auto-classify rules
- [x] Modernized analytics charts
- [x] Offline-capable PWA (service worker, manifest, offline trip sync-on-reconnect)
- [x] Tax-ready PDF reports (audit-defensible IRS export)
- [x] Invite a coworker (referral link; groundwork for a rewards system)
- [x] Receipt capture (photo attached to a trip)
- [x] Persist auto-classify rules to Supabase (`user_prefs`)
- [x] Duplicate review + idempotent sync
- [x] Review queue for trips missing a business purpose (groundwork for auto-detect)

- [x] Semi-automatic capture: a CarPlay/Bluetooth Shortcut opens Milo with the
      trip pre-filled (`faq.html#carplay`). Not background tracking — the web
      cannot do that on iOS — but it removes the typing and the forgetting.

Deferred: Capacitor native wrap (iOS/Android + true background auto-detect;
needs $99/yr Apple Developer, a Mac, and App Store review of "Always" location —
`trips` would also need a `source` column and start/end timestamps), native
mobile app, paid tiers, marketing landing page.

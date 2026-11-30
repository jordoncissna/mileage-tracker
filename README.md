# Milo — IRS-Auditable Mileage Tracker

Milo is a single-file web app for logging business vehicle trips and producing
deduction-ready records that stand up to IRS substantiation rules. It runs as a
progressive web app (installable on iPhone via **Share → Add to Home Screen**)
and syncs to a Supabase backend so trips are available across devices and can be
shared with an accountant.

**Live:** https://jordoncissna.github.io/mileage-tracker

---

## What it does

- **Trip logging** with address autocomplete and automatic driving distance
  between a From and To address. Round trips are **one line item** with the
  miles doubled, not two rows.
- **Your car can fill the trip in.** An iPhone Shortcut on CarPlay or Bluetooth
  notes where you started when you get in, and when you park, Milo opens with
  both addresses, the date and the driving distance already worked out. You
  check it and press Save — a link can fill the form, never write to your log.
  (The web cannot track drives in the background on iOS; see the FAQ.)
- **Receipt photos** attached to any trip, in a private bucket reachable only
  through a short-lived signed link — and **printed into the tax report** as
  numbered exhibits, so mileage and evidence are one file.
- **Tax-ready PDF report** carrying the four things IRC §274(d) asks for on
  every trip, plus the rate, the deduction, the vehicle, and an honest count of
  any trips still missing a business purpose.
- **Review queue** for business trips with no purpose recorded — the weakest
  thing in a mileage log, surfaced rather than hidden. No "dismiss".
- **Duplicate review** — groups trips sharing a date and route, preselects only
  identical repeats, bulk-deletes with an undo.
- **Standard mileage rates** applied automatically by trip year (2023–2026
  built in, each overridable) to compute every trip's deductible value.
- **Auto-classify rules** — *"trips to 456 Business Ave → Office Visit"*,
  matched on either address and/or a purpose keyword. Matching trips get a
  suggestion you confirm; nothing is applied silently. Rules sync across
  devices.
- **Per-trip vehicle**, so changing cars doesn't rewrite last year's report.
- **Personal (non-deductible) category** — keeps a trip on the log while
  excluding it from deduction totals.
- **Analytics** — year-to-date totals, prior-year comparison, top destinations,
  day-of-week distribution, cost per trip, annualized projection.
- **CSV export / import** — the export matches the filtered ledger on screen,
  so what you hand an accountant is what you were looking at. Export and the
  tax report are free on every plan, permanently, and the tests enforce it.
- **Unlogged-day reminder** that reports only that a day is empty, never that a
  trip was missed, and learns which weekdays you actually drive.
- **Resizable History columns** — drag Route or Purpose wider, or double-click
  the divider to fit the longest address. Widths are remembered.
- **Self-serve account deletion** — removes every trip, photo and setting, then
  signs you out. No email to anyone.
- **Installs as a PWA** and keeps working with no signal; trips sync on
  reconnect.

## IRS substantiation basis

Milo is structured around the records the IRS expects for a vehicle deduction:

- **§162** — ordinary and necessary business expense.
- **§274(d)** — contemporaneous substantiation: date, destination, business
  purpose and mileage for each trip. Those are exactly the fields Milo records,
  and the report names any trip missing the purpose rather than printing a
  tidy-looking document with a hole in it.

Milo is built for **United States federal** rules. The rates are IRS rates and
the amounts are US dollars; if you file elsewhere, replace the rates and treat
the report as a mileage log rather than a finished tax document.

> **Note on commuting.** Earlier versions auto-flagged Home ↔ Office trips as
> non-deductible commuting under §262. That was **removed by owner decision** —
> every logged trip now counts toward the deduction, and the Home/Office labels
> are kept only for convenience. Whether a given drive is deductible is between
> you and your accountant.

Milo produces records and is not tax advice. Confirm treatment with a tax
professional before filing.

## Tech stack

- **Frontend:** single self-contained `index.html` (HTML/CSS/vanilla JS, no build
  step).
- **Maps & distance:** Google Maps JavaScript API (Places + Geometry).
- **Backend:** Supabase (Postgres + Auth) with row-level security.
- **Auth email:** Resend SMTP.
- **Hosting:** GitHub Pages.

## Project structure

Intentionally a **single file**: markup, styles and application logic all live
in `index.html`, with a thin PWA layer around it (`manifest.webmanifest`,
`sw.js`, `icons/`) and standalone `privacy.html`, `terms.html` and `faq.html`.
`supabase/` holds the one-off SQL migrations the owner runs by hand. Edit
`index.html` directly — there is no build step and no numbered-download step.

## Data model

**Supabase `trips` table**

| column         | notes                              |
| -------------- | ---------------------------------- |
| `id`           | primary key                        |
| `user_id`      | owner (scoped by RLS)              |
| `date`         | trip date                          |
| `miles`        | distance                           |
| `from_addr`    | origin address                     |
| `to_addr`      | destination address                |
| `purpose`      | business purpose                   |
| `category`     | classification (incl. Personal)    |
| `vehicle`      | the car this trip was driven in    |
| `receipt_path` | object key of the attached photo   |
| `coords`       | route geometry (optional)          |
| `from_latlng`  | origin coordinates (optional)      |
| `to_latlng`    | destination coordinates (optional) |

Also `user_prefs` (auto-classify rules and dismissals, synced across devices),
`user_plan` (groundwork only — every plan unlocks everything today) and a
**private** Storage bucket for receipt photos, keyed by account id so one
account can never reach another's files.

**Local settings** (`localStorage`, per device): mileage rates, business info,
home/office addresses, auto-classify rules, remembered History column widths,
and a geocode cache.

## Configuration

The client expects:

- A **Google Maps API key** (in the Maps script tag). Restrict it by HTTP
  referrer to the GitHub Pages origin to prevent key abuse.
- A **Supabase project URL and anon key**. The anon key is public by design;
  data isolation depends entirely on row-level security policies being correct.
- **Resend** configured in Supabase Auth for verification emails (free tier:
  3,000/month).

## Local development

Because the app relies on Google Maps referrer rules and Supabase auth redirect
URLs, it behaves most reliably when served from the deployed origin. Opening the
file directly with `file://` works for UI/logic checks but may break Maps and
auth. For local serving:

```bash
python3 -m http.server 8000   # then visit http://localhost:8000
```

## Deployment

GitHub Pages serves `index.html` from `main`:

```bash
git add index.html && git commit -m "Describe the change" && git push
```

Pages rebuilds within ~1 minute. Hard-refresh (Cmd+Shift+R) to clear the
service worker cache.

Before claiming anything is done, run the tests — four jsdom suites plus two
real-browser passes:

```bash
cd tests && npm install && npm test
python3 -m http.server 8899 --bind 127.0.0.1 &
MILO_URL=http://127.0.0.1:8899/index.html node .claude/skills/qa/harness.js
node .claude/skills/qa/journey.js
```

## Roadmap

- [x] ~~Commute exemption (§262)~~ — removed by owner decision
- [x] Auto-classify rules, synced across devices
- [x] Offline-capable PWA (works without signal; trips sync on reconnect)
- [x] Tax-ready PDF report, with receipt photos embedded as exhibits
- [x] Invite a coworker (referral link; groundwork for a rewards system)
- [x] Receipt capture (photo attached to a trip)
- [x] Duplicate review and idempotent sync
- [x] Review queue for trips missing a business purpose
- [x] Per-trip vehicle; self-serve account deletion
- [x] Semi-automatic capture: a CarPlay/Bluetooth Shortcut fills the trip in
- [ ] True background auto-detection (needs a native wrap — see below)

Deferred: Capacitor native wrap for real background tracking (needs an Apple
Developer account, a Mac, and App Store review of "Always" location), paid
tiers, marketing landing page.

## Security notes

Status as it actually stands, not as it ought to:

- **Google Maps key — restricted.** Verified: a request from outside the
  allowed referrers is refused by Google with
  `API keys with referer restrictions cannot be used with this API`. Set daily
  per-API quotas too; the key is public in the page, and a referrer header can
  be forged, so the quota is what caps the bill.
- **Row-level security — policies confirmed, enforcement not.** All four
  policies on `trips` scope correctly to `auth.uid() = user_id`. What has
  **not** been confirmed is that RLS is switched *on* for the table:
  `pg_policies` lists policies whether or not they are enforced, so correct
  policies on a table with RLS disabled are decorative. Run
  `supabase/check_rls.sql` and confirm `relrowsecurity` is true for `trips`
  **before giving the link to a second person.**
- **The Supabase anon key is public by design.** Data isolation depends
  entirely on the point above.
- **No database backups** on the current plan, and free projects pause after a
  period of inactivity.
- A Privacy Policy, Terms and FAQ ship with the app and are linked from the
  sign-in screen and Settings. Payment processors generally require the first
  two before accepting payments; any payment flow should use a hosted
  processor so card data never touches the app.

---

*Milo is a project of Ridgeline Management Group LLC.*

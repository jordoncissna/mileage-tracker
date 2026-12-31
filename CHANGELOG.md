# What's new in Milo

Newest first. Written for the person using the app, not for the code —
if a change doesn't alter what you see or what you can trust, it isn't here.

---

## The 2026 mileage rate was too low

Milo used **$0.70 a mile** for all of 2026. That was the 2025 rate. The IRS set
2026 at **72.5 cents** from January 1, then raised it to **76 cents** from
July 1.

**Every 2026 trip is now worth more**, and each one uses the rate on the day you
drove it. Home, History, Analytics, the CSV and the tax report all follow. The
tax report shows the two halves of the year on separate lines and says which IRS
notices the rates come from. No trip was changed, only what it is worth.

Each trip is now rounded to the cent, so the lines on a report always add up to
the total printed under them. Before, they could be a penny or two apart.

If you had typed in a rate of your own, it is still there. Settings now has a box
for each half of 2026, and one for **2027, which is 76.5 cents**.

If you already gave someone a 2026 report or CSV, make a new one.

**Charts no longer put a dollar value on personal miles.** The monthly bars and
the category list on Analytics counted personal trips as deductible money. Your
totals, the CSV and the tax report never did.

**Trips logged in the evening defaulted to tomorrow's date.** Milo was reading
the date in London time. It now uses yours. Trips you logged at night are worth
a glance in History.

## A new look, and a first day that works

**Milo looks like the road now.** The colours are interstate green and lane-paint
yellow, the big numbers are set in lettering drawn from US highway signs, and
your deduction sits on a green road sign with a car that drives through the year.
Every screen was redone, in light and dark, on phones and computers. The emoji
buttons are gone, replaced by one drawn set of icons.

**Tooltips explain things.** Point at any button and it says what it does, with
the keyboard shortcut if it has one. The small **?** beside a figure tells you
how it was worked out, and on a phone you tap it.

**History shows both ends of every trip.** The start is on one line and the
destination under it, so you no longer have to drag the column to see where you
went. The action buttons are quieter, and each one is labelled.

**Signing in and the welcome tour were rebuilt.** The tour is four steps instead
of seven. Fixing it turned up three things worth knowing:

- **What you typed in the tour was thrown away.** The business name, vehicle and
  home address were saved somewhere the app never looked. They now go straight
  into Settings.
- **Finishing the tour put a made-up trip in your log.** A fake drive with a
  dollar value has no place in a tax record. It now opens the form for your
  first real trip instead. If you see an old one in History that you didn't
  drive, delete it.
- **New accounts started with your car and your home street filled in as
  examples.** Neither is in the page any more.

**Small corrections.** The panel on Home called *This week* was really your five
latest trips, so it is now called **Recent trips** and shows dates. On Analytics,
the second monthly chart appears only when it has personal miles to split out.
Fonts load from Milo itself instead of Google.

## The tax report no longer opens a tab, so nothing can interrupt it

Pressing **Tax-Ready PDF Report** used to open a new browser tab and build the
report inside it. A new tab is a fresh page load, and anything watching page
loads gets a say before you see your own report.

Something did. A crypto wallet extension flagged the site and threw up **"This
site may be unsafe — you could lose all of your crypto and NFTs"** in front of
a mileage log. Nothing was wrong: Milo has no crypto anything, and the only
"blockchain" in it is your trip category. Addresses ending in `github.io` are
heavily abused for scams, so wallet extensions treat the whole lot with
suspicion, and yours got caught in the net.

**The report is now built inside the page you are already on**, in a hidden
frame, and sent straight to the print dialogue. No new tab means nothing to
flag. Save as PDF exactly as before.

It also fixes a quieter annoyance: the report no longer needs pop-ups allowed.
If your browser was blocking pop-ups, the old version just told you off.

## Two long-standing defects in the ledger

**Clicking a column heading now actually sorts by it.** Clicking **Purpose** did
nothing at all — the little arrow moved onto it and the rows stayed exactly
where they were. Route, Category and Value couldn't be reversed either: click
once to sort, click again and nothing happened. Only Date and Miles ever
behaved. Every column now sorts in both directions, and the sort menu lists all
twelve orderings instead of seven, in the same order as the columns.

A sort arrow that points at a column it isn't sorting is worse than no arrow,
because you trust it.

**The ledger is now readable.** Every category pill failed the standard contrast
threshold in light mode — *Client Meeting* was at **1.6:1** where **4.5:1** is
the floor for text that size. On a bright screen it was close to invisible. In
dark mode the column headings, month separators and subtotals sat at **2.6:1**.

All of it now clears the threshold: pills on white keep their colour but take a
darker shade of it, so you still recognise a category at a glance, and the muted
grey in dark mode is lighter without losing the hierarchy that tells you it's
secondary. **Dark mode's pills are unchanged** — they were already fine there,
and only the light theme needed its own colours.

The numbers are now checked by the tests, so this can't quietly drift back.

## Your car now tells Milo when you set off, not just when you arrive

The first version of this only noticed when you **parked**, and only captured
where you'd ended up — you still typed the starting address yourself, then
pressed a button to work out the distance.

Now there are two Shortcuts instead of one. **When you get in**, your phone
quietly notes where you are and shows you a "trip started" notification, so you
know it's working. **When you get out**, Milo opens with the entire drive
already worked out — both addresses, the date, and the real driving distance
from Google, with the round-trip figure one tap away. You add why you went and
press Save.

**Don't send a mileage figure any more.** Given both ends, Milo now asks Google
for the actual route and fills the distance in by itself. It used to sit there
with both addresses and make you press *Calculate distance*, which is a silly
thing to ask of someone who has just parked.

Setup is in the FAQ under **"Can my phone notice when I'm driving and handle the
trip?"** — reachable from Settings. Two automations, a few minutes, once.

Still true, and still the point: **you always press Save.** A link can fill the
form; it can never write to your log.

## Your car can now fill the trip in for you

Milo still can't track you in the background, and it never will as a web page —
iPhones suspend a web page the second you lock the screen or switch away, so it
simply isn't running while you drive. That's an Apple rule, not something we
skipped.

**But your car can tell Milo you've arrived.** Set up one iPhone Shortcut and,
when CarPlay or your car's Bluetooth disconnects, your phone grabs where you
are and opens Milo with the trip already filled in — destination, date,
distance, category. You glance at it and press Save.

Two minutes to set up, once. The steps are in the FAQ under **"Can my iPhone
fill the trip in for me when I park?"** — reachable from Settings, which now
links the FAQ.

**You always press Save.** A link can fill the form; it can never write to your
log. That matters because a link is something anyone can send you, so Milo
treats everything in one as untrusted: a date it can't read, a mileage that
isn't a real number, a category that doesn't exist — each is quietly dropped
rather than guessed at. And the trip is stripped out of the address bar the
moment it's read, so it doesn't sit in your browser history or ride along in a
link you share.

Works on Android too, with any automation app that can open a link when your
car's Bluetooth disconnects.

## The Terms were unreachable from inside the app

The Terms say, in section 1, that creating an account means you agree to them.
That was only half true in practice: the Terms were linked on the sign-in
screen, but **once you were signed in there was no way to find them anywhere**
— Settings linked the Privacy Policy and nothing else. The FAQ wasn't linked
from the app at all.

And nothing at signup ever said what you were agreeing to. The links sat in a
footer under the card; the form itself was silent.

Three fixes:

- **Signing up now says so**, in a line above the Create account button: *"By
  creating an account you agree to the Terms and the Privacy Policy"*, with both
  linked. It appears only when you're creating an account, not when signing in.
- **Settings links all three** — Privacy Policy, Terms, FAQ.
- All of them open in a new tab, so following one never costs you a half-typed
  trip.

Nothing in the documents changed. They were simply hard to find, which is a poor
look for the one page that tells you what we do with your mileage records.

## The Privacy Policy named the wrong half of the country

It told users their records were on servers in the **United States (US West)**.
The Supabase project is in **us-east-1 — Northern Virginia**, which is US East.

Nothing moved and no data was ever anywhere unexpected; the policy was simply
describing it wrong. But where personal data physically sits is a factual claim
in a legal document, and one a regulator or a cautious customer will check. It
now says East, and a test fails if the page ever drifts from the real region
again.

## On a phone, tapping a tab while logging left you staring at the log window

Found during a full end-to-end pass, reproduced with real taps at phone size.

Open **Log Trip**, change your mind, tap **History** in the bottom bar. The
History view loaded — but the log window stayed on top of it, covering the
whole screen. Nothing looked like it had happened. The ledger was there, behind
a window that had no reason to still be open, and the only way out was finding
the ✕.

The bottom bar sits above the log window on purpose, so the tab was genuinely
tappable — it just navigated underneath. **Now going somewhere means leaving:
switching views closes the log window.** What you had already typed is kept, so
reopening it shows your half-finished trip exactly as you left it.

Desktop was never affected — the log window covers the side rail there, so you
could not click a tab in the first place.

## Drag the History columns wider, so you can read the whole address

The Route column cut every address off at `Syracuse → 2…`. There *was* a
divider you could drag, but it was an invisible nine-pixel sliver at the edge of
the Route heading — no line, no cursor hint until you were already on top of
it. Effectively it didn't exist.

Now **Route and Purpose each have a visible divider** in the column heading.

- **Drag it** left or right to set the width. It sticks, on that device, across
  reloads.
- **Double-click it** to widen the column until nothing is cut off — one
  gesture, every address in full. This is the fast way.
- **Or use the keyboard**: tab to a divider and use ← and → (hold Shift for
  bigger steps), Enter to fit.
- Grabbing a divider no longer re-sorts the column underneath it.

Two columns, not six. Date, Category, Miles and Value are already sized to their
own contents and never clip anything, so a divider there would be a control that
does nothing. If you'd rather not resize at all, hovering a cut-off address
still shows it in full, and the width you had before this update is preserved.

## The sign-in screen stopped asking for a file that was never there

The login background was wired up to load `assets/login-bg.jpg` — a photo slot
that has been empty since it was added. CSS has no way to say "use this image
only if it exists", so every single visit to the sign-in screen fired a request
for it and got a 404 back. Nothing looked broken (the night-city gradient was
always the fallback), but it was a wasted round trip on the first screen anyone
sees, and a red line in the browser console.

The photo layer is now switched off until there's a photo. Drop a JPG at
`assets/login-bg.jpg` and follow the two-line instruction in `assets/README.md`
to turn it back on. A test now fails if the app ever again points at an image
file that isn't in the repo.

## A review queue for trips missing their business purpose

The IRS asks for four things per trip: the date, where you went, **why**, and
how far. Your log has trips with the "why" blank — I could see several in the
report you sent — and nothing in Milo pointed them out.

**History now has a "Review trips" button** when any business trip is missing
its purpose. It opens a list of just those trips, with the date, route and
miles already there, one box to type why you drove, and your auto-classify
rules pre-filling the category. Fill in what you know and save; anything left
blank stays on the list rather than being quietly marked done.

**The tax report now counts them**, in the summary, in amber: *"Trips with no
business purpose recorded — 3 of 38 · IRC §274(d) asks for this."* A report
that looks tidy while omitting the weakest thing about it isn't doing you a
favour — that line is the first one an auditor would go looking for.

Two things it deliberately doesn't do. **Personal trips never appear** — they
don't need a business purpose. And **nothing is stored to mark a trip as
"needing review"**: the missing purpose *is* the condition, so it applies to
trips you logged months ago, and a trip leaves the list only by getting a real
purpose or being marked personal.

This is also the groundwork for automatic tracking. A drive detected by a phone
knows where and how far, but never why — so every auto-logged trip would arrive
in exactly this queue.

## The app is 37% smaller to download

Milo's logo — a 1024-pixel image — was pasted into the page four separate times,
once for each place it appears. That was **225 KB of the 608 KB file**, for a
picture never shown larger than 60 pixels.

It's now one 7 KB file the browser fetches once and keeps. **`index.html` went
from 608 KB to 382 KB.** Nothing looks different: same logo, same white tile,
same rounded corners — I compared them side by side at phone resolution before
and after.

That's most of a megabyte saved across a few page loads on cell data, and the
logo is now in the offline bundle so it still appears with no signal.

## The vehicle belongs to the trip, not to the account
*One-time setup: run `supabase/trip_vehicle.sql` in the Supabase SQL editor*

Your vehicle was a single setting, and the tax report stamped whatever was in
Settings **at print time** onto every row — including trips from years earlier.
Change "Tesla" to "F-150" and last year's report retroactively claimed you drove
the F-150 for all 4,766 miles. That's a tax document asserting something untrue,
and there was no way to say otherwise.

Each trip now records the vehicle it was actually driven in:

- **The log form has a Vehicle field**, filled in from your default, offering
  vehicles you've already used so a second car isn't retyped slightly
  differently each time.
- **Editing a trip shows that trip's vehicle**, not today's default.
- **One vehicle looks exactly as it always did** — it stays in the report header
  and nothing else changes.
- **Two or more** and the report adds a Vehicle column and splits the miles per
  vehicle in the summary, which is what a preparer needs anyway.
- **Your existing trips are pinned once** to your current setting — the best
  available answer for a drive already taken — and then they stop moving.

If you haven't run the SQL, trips still save and the vehicle is simply kept on
this device until you do.

## Delete your own account, without emailing anyone
*One-time setup: run `supabase/delete_account.sql` in the Supabase SQL editor*

Settings → **Delete my account**. It removes every trip, every receipt photo and
every setting from the servers, clears the copy on your device, and signs you
out. You type DELETE to confirm, and there is no restore — export first.

Until now the privacy policy said to email you and wait. That's a fragile way to
honour a right people are legally entitled to, and it meant every request landed
in your inbox as manual database work. Now it doesn't.

Two things worth knowing about how it's built. The browser can delete its own
rows, but it cannot delete the login itself — that needs privileges the app must
never carry, since anyone can read a web page's source. So the deletion runs as a
database function instead. **That function takes no arguments**: it can only ever
act on whoever is calling it, so there is no way to point it at someone else's
account. And receipt photos are deleted through the storage API first, because
that's what removes the actual image — someone closing their account cares more
about the photo than the database row.

If you haven't run the SQL, the button says so rather than pretending the account
is gone.

## The rest of the launch list: an FAQ, and an accessibility pass

**There's an FAQ now** (`faq.html`), written from the questions people actually
ask — starting with the one that matters most: no, Milo does not track your
drives in the background, and never has. It also covers what the IRS wants,
who can see your trips, what happens if you lose your phone, whether it's free,
and using Milo outside the US.

**Where your data lives is now stated.** Your Supabase servers are in the United
States (US West). The privacy policy says so, and says that using Milo from
abroad means your information is transferred there. That disclosure is required
once someone outside the US signs up.

**An accessibility pass, with the findings measured rather than guessed:**

- **Four images had no alt text** — all of them the Milo logo. They now carry
  `alt=""` so a screen reader skips them, which is correct: the word MILO is
  right beside each one, and hearing "Milo Milo" is worse than hearing it once.
- **Muted grey text failed the contrast standard** in light mode — 3.01:1 where
  4.5:1 is required. It's now 4.81:1. This affects small print all over the app.
- **Twelve controls had no name a screen reader could read** — the History
  filters, the Analytics selects, the four year-rate boxes, and two fields in
  the log window. All named now.
- **Each view has a heading** for screen-reader navigation, invisible on screen.
- **The keyboard focus ring is now designed** rather than left to the browser.
  Honest correction: focus was *not* missing before, as I first reported — the
  browser's own faint 1px ring was there. It's now a 2px accent ring with a
  halo, which is a real improvement but a smaller one than I first claimed.

**robots.txt and sitemap.xml** are in place too. Modest value while the app sits
behind a sign-in, but now that the FAQ and both policy pages are real public
pages, they cost nothing and are correct.

## Honest about borders: US rules, and rights where you live

Milo is a Utah company, but the people you invite won't be — some won't be in
the US at all. Two things needed saying out loud.

**Milo is built for US federal tax rules, and now says so.** Your tax report
cites IRC §274(d), uses the IRS standard mileage rate and prints US dollars.
Someone filing in the UK or Canada was getting a document confidently quoting
American tax code at them. The report now states plainly that it follows United
States federal rules, and that if you file elsewhere the mileage is still yours
but the rate and citations won't match your tax authority. The same note sits
beside the rates in Settings, where it's read before a report is ever made, and
the Terms have a section of their own on it.

**Utah law still governs — but it can't take away rights your country gives
you.** The Terms now say so. If you use Milo somewhere with consumer protections
that can't be waived by agreement — the EU and UK, and several US states — those
still apply, and a clause that conflicts with them simply drops out instead of
taking the whole agreement down with it. That's protection for Milo as much as
for the user: a clause that overreaches can be struck out entirely by a foreign
court.

## A front door: link previews, a real pitch, and Terms

Audited Milo against a 20-item launch checklist. Seven items were already in
place, five partial, eight missing. These are the three that actually mattered.

**Sharing a link showed nothing.** No preview image, no title, no description —
a bare URL. That was costing you invites: the whole referral feature works by
someone pasting a link into a text or a group chat, and the moment they decide
whether to tap is the moment that preview appears. Milo now has a proper share
card, so a pasted link shows the name, the pitch, and an image.

**The sign-in screen said "Mileage Tracking App".** That's a label, not a
reason. It now leads with what Milo is for — mileage records built for an audit
— and three things you actually get: every trip carrying what §274(d) asks for,
receipts attached to trips, and a free CSV and PDF export. The browser tab says
"Milo — IRS-ready mileage log" instead of "Mileage Tracker".

**There's a Terms of Service now.** Plain language, and it locks in two things
worth reading: Milo keeps records but **is not tax advice** — what you may
deduct is between you and a tax professional — and **export and the tax report
are permanently free on every plan**, because they're your own substantiation.
Linked from the sign-in screen and the privacy policy.

Not done, and deliberately: robots.txt, sitemap.xml and search-engine tags.
Those describe a landing page, and today the site is an app behind a login —
there is nothing for Google to usefully index yet.

## Three bugs found by stress-testing the app

Pushed Milo well past your own data — 3,000 trips, hostile text in every field,
a device with no free space, and files imported twice. It held up on almost
everything; three things did not.

**Importing the same CSV twice duplicated your entire ledger.** Not the file's
rows — *every trip in the account*, given a second copy on the server, silently,
while the message said "0 trips synced". Reproduced going from 10 rows to 20.
Two separate mistakes had to line up for it, and both are fixed: the import now
syncs only the rows it actually created, and Milo now refuses to upload a trip
that already has a row on the server.

**A trip logged on a full device was lost with no message.** When the phone or
browser runs out of space, saving the local copy fails — and that failure was
taking the whole save with it. The trip reached neither the device nor your
account, the form stayed filled in, and nothing was said. Now the trip still
goes to your account, the form clears, and Milo tells you the device is full.

**Mileage had no upper limit.** A typo of `1e308` was accepted and turned the
tax report into "1e+308 mi — $6.999999999999999e+307" and Analytics into $NaN.
A single trip is now capped at 10,000 miles — the longest drive in the lower 48
is about 3,500 each way.

Imported files are also checked properly now: an unreadable date like
`not-a-date`, an impossible one like `2026-13-45`, and a made-up category all
used to go straight into the ledger. They're rejected or corrected instead.

**What held up:** at 3,000 trips — about sixty times your current ledger —
History renders in 0.6s, Analytics in 0.14s, the tax report builds in 10ms.
Eight hostile payloads across the ledger, the duplicate reviewer and the tax
report executed nothing. Overlapping refreshes still insert nothing, 25 rapid
saves still make exactly 25 rows, and deletes still survive an immediate reload.

## The tax report carries the receipts themselves

The report used to say *Receipt: attached* and stop there. An auditor can't see
your storage bucket, and the links Milo uses expire after five minutes — so a
"yes" you couldn't produce the document for was worth close to nothing.

The receipts are now **inside the report**. Each one is numbered (R-1, R-2), the
trip's row points at its number, and the images print after the mileage log with
a caption naming the date, route, purpose and miles they belong to. One file,
mileage log plus evidence, nothing to log into.

- **Receipts start on a fresh page**, so the mileage log stays clean.
- **Images are re-encoded smaller** for the report. Forty full-size photos is a
  packet nobody can email.
- **A receipt that can't be fetched still gets a numbered slot** saying so,
  rather than vanishing — a gap with no explanation reads as "there was no
  receipt".
- Generating a report with receipts takes a few seconds now; it tells you it's
  collecting them, and waits for the images before opening the print dialog.

## The unlogged-days reminder is a card, not a banner

It stretched the full width of the window — a white band across the middle of
Home, while every other panel there is a compact card. It now sits under the
stat tiles at the same size as them, with the five day chips on one row.

Nothing about what it says or when it appears has changed.

## Receipts on trips
*PR #39 — one-time setup: run `supabase/receipts.sql` in the Supabase SQL editor*

Attach a photo to a trip — a toll, parking, a client lunch. On a phone the
button opens the camera directly.

Mileage proves you drove. A receipt proves the expense, which is the
substantiation an auditor asks for that miles alone can't give.

- **📎 in History** on any trip that has one; tap to view it full size.
- **Remove** it from the viewer, which deletes the stored file too.
- **The tax report** gains a Receipt column and a line in the summary saying how
  many trips have one attached.
- **Photos are shrunk before upload** — a phone photo is several megabytes and a
  legible receipt is a few hundred kilobytes.
- **Private by default.** The storage bucket is not public: every view goes
  through a link that expires in five minutes, and the permission rules mean
  nobody can reach your files but you.

If you haven't run the SQL, nothing breaks — trips save as normal and simply
don't take a photo.

## Security fix: an address could inject code into the duplicate review
*PR #38*

A security review found that the **Review duplicates** screen built one of its
buttons by pasting the trip's address straight into HTML, using an escaper meant
for JavaScript rather than one meant for HTML. An address containing a quote
mark could break out and attach its own code to the page.

Why it mattered: History lets you import a CSV, so trip addresses can come from
a file someone else sends you. A crafted address in that file could have run
code in your browser with access to your signed-in session — meaning your whole
trip history.

Nothing suggests this was ever used against you; it was found by review, not by
an incident. Fixed by referring to each group by position instead of by name, so
there is no text to break out of.

The same bug had also been quietly breaking the **keep first** button — its
click handler was cut in half by the stray quote, so pressing it did nothing.
That works now.

## Groundwork for plans and invite rewards
*PR #37 — one-time setup: run `supabase/user_plan.sql` in the Supabase SQL editor*

**Nothing is locked and nobody is charged.** This is the plumbing that would
make plans possible later, built so it can't go wrong quietly:

- **Your invite link no longer contains your Supabase user ID.** It used to —
  an internal identifier, in a link people paste into group chats. Every account
  now gets a short random share code instead.
- **Invites can finally be counted.** The link always ended in `?ref=…` but
  nothing in the app read it, so a referral reward was impossible. Arriving on
  someone's link now records who invited you, once, when your account is
  created — and the code is stripped from your address bar so it can't end up
  in the links you share.
- **One place decides what's unlocked.** Everything is unlocked for everyone
  today. The export and the tax report are marked as permanently free and the
  tests fail if anything ever gates them — including for an expired plan.

If you haven't run the SQL, nothing breaks: Settings says plan tracking is off
and the app carries on exactly as before.

## A first run that tells the truth
*PR #33*

Walking the app as a brand-new user turned up three things worth fixing:

- **Onboarding sold a feature Milo doesn't have.** Two full screens promised
  automatic background GPS tracking — "no manual entry needed". Milo has never
  tracked automatically. A new user was taught the wrong model and every trip
  they typed in afterwards would have felt like a bug. Those screens now show
  how logging actually works, and what an auditor looks for.
- **The sign-in screen claimed end-to-end encryption.** Your data is encrypted
  in transit and at rest, but the server can read it — that is not end-to-end,
  and it isn't a claim to leave sitting on a login screen. Corrected.
- **An empty account showed four zeroes.** Now it shows a short setup path —
  log a trip, add your home address, name your business and vehicle — that
  ticks itself off as you go, with the walkthrough one click away.

Along the way: the old empty-state button was a full-screen layer that dimmed
the page and swallowed clicks meant for anything underneath it. Gone. And on a
phone with nothing logged, the empty map no longer takes the top 400px before
you reach anything you can act on.

## Small things, first-run polish
*PR #35*

- **Your first trip now says what it's worth.** "First trip logged — $56.84
  deductible" instead of a generic tick. That number is the whole point of the
  app; it shouldn't take a trip to Analytics to see it.
- **Removed the PRO badge from auto-classify rules.** There is no Pro plan, the
  feature is free, and anyone you invite was seeing a paywall hint on something
  they already had. It comes back if and when plans actually ship.

## A nudge for days with nothing logged
*PR #32*

Home now shows the recent days that have no trips against them, with a tap to
log one dated to that day. It's built to be quiet and honest: it never claims
you drove — only that a day is empty — it learns which weekdays you actually
log so it can't nag a Sunday you never work, it stays silent until you have
enough history to have a pattern, "Not now" hushes it for the week, and there's
a switch in Settings to turn it off for good.

Why it matters: the IRS wants contemporaneous records. A log written the same
week holds up in an audit; one rebuilt at tax time is the part that gets
challenged.

## Rules follow you between devices
*PR #30 — one-time setup: run `supabase/user_prefs.sql` in the Supabase SQL editor*

Auto-classify rules and the suggestions you've waved off used to live only in the
browser you created them in. Make a rule on your laptop and your phone never knew
about it; dismiss a suggestion on one and it came back on the other.

They now live with your trips. Delete a rule anywhere and it stays deleted.
Dismiss a suggestion anywhere and it stays dismissed. Settings tells you which
mode you're in, so sync is never silently off.

## Find a place by name, and see the distance you asked for
*PR #29*

- Search the log form by **business name** — "Chili's", not just a street number.
  Picking one fills in its actual street address, city and state.
- **Calculate distance** now shows its result and fills the Miles field for you.
  It had been rendering 2 pixels tall — the numbers were right, the box was
  squeezed to a sliver by the surrounding layout.
- A failed address lookup now says so instead of going quiet. If Google's Places
  API isn't enabled on the key, the app tells you that rather than looking broken.

## Address suggestions while you type
*PR #28*

Type three characters into either address field and pick from a list — click, or
arrow keys and Enter. Addresses you've already driven rank first, and they're
still offered when Google can't be reached.

## Full-app QA pass
*PR #27*

- **Export CSV** exports what the ledger is showing. It had ignored the month and
  category filters and dumped the whole year.
- The CSV and the tax report no longer carry a dead **Commute** column and line
  item — leftovers from a feature that was removed.
- Onboarding no longer asks new users for their daily commute.
- The log window can be closed on a phone. It previously offered only "esc to
  close", and a phone has no Esc key.

## Deleted trips stay deleted
*PR #26*

The delete was reaching the server six seconds later, when the undo toast
expired. Refresh inside that window — which is what people do — and the row was
still on the server, so the next load brought it back. Deletes now commit
immediately; undo puts the trip back instead.

## Duplicate trips: stopped at the source, plus a way to clean up
*PR #24*

Overlapping refreshes were each re-uploading the same unsynced trip, minting
duplicate rows on the server. A trip whose upload got interrupted was re-sent on
every later load, forever.

Sync now runs one load at a time, adopts a matching server row instead of
inserting a copy, and records the server id on the trip itself. **History →
Review duplicates** groups repeated routes on the same day and clears the extras
in one pass, with undo.

## Your trip is always on the map
*PR #25*

The map only drew a route if you'd used Calculate distance. It now follows the
address fields as you fill them in, keeps the saved trip drawn after the window
closes, and falls back to a dashed straight line when Google can't route the
pair. Switching theme no longer wipes it.

## Edit a saved trip
*PR #22*

Change the date, route, purpose, category or miles of a trip you already logged.
Saving the same route twice on the same day now asks first.

## Log-flow rework
*PR #20*

- The **Commute** option is gone. Every logged trip is a business write-off.
- A round trip is **one line item** with doubled miles, not two rows.
- The log window can be dragged, and addresses sit at the top instead of behind
  a dropdown.

## Mission Control
*PRs #14–#19, #21*

New Home view over a full-bleed map, a resizable labelled nav rail, a ⌘K log
window, and a reworked History, Analytics and Settings. Light is the default
theme; dark is available.

## Earlier
*PRs #1–#13*

Multi-trip entry (multi-stop, round trip, repeat across dates), modernized
analytics, offline-capable PWA, tax-ready PDF report, referral invites, privacy
policy, and the route-map ghost layer (later removed by owner decision).

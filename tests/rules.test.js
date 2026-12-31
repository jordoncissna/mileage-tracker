// Pure-logic tests for Milo. Extracts functions from ../index.html and evals
// them in isolation (no DOM, no network). Run: node rules.test.js
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const src = html.match(/<script>([\s\S]*?)<\/script>/g).pop()
  .replace(/^<script>/, '').replace(/<\/script>$/, '');

function grab(name) {
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) throw new Error('missing function: ' + name);
  let depth = 0;
  for (let k = src.indexOf('{', i); k < src.length; k++) {
    if (src[k] === '{') depth++;
    if (src[k] === '}') { depth--; if (depth === 0) return src.slice(i, k + 1); }
  }
}

// minimal environment
let cfg = { home: '1113 S 4090 W, Syracuse, UT', office: '500 Main St, Farmington, UT', commuteEnabled: true, commuteExclude: true, rules: [], ruleDismissed: {} };
const PERSONAL_CAT = 'Personal (Non-deductible)';
eval(grab('normalizeAddr'));
eval(grab('addrMatches'));
eval(grab('isCommute'));
eval(grab('isPersonal'));
eval(grab('tripKey'));
eval(grab('ruleMatches'));
eval(grab('suggestFor'));
eval(grab('deductibleValue').replace('tripValue(miles,trip.date)', 'miles*0.70'));
eval(grab('deductibleMiles'));

let pass = 0, fail = 0;
const T = (name, cond) => { cond ? pass++ : (fail++, console.log('FAIL:', name)); };

cfg.rules = [
  { id: 1, name: 'Lehi office', to: '456 Business Ave', cat: 'Office Visit' },
  { id: 2, name: 'Acme work', kw: 'acme', cat: 'Client Meeting' },
  { id: 3, name: 'gym', to: '250 Gym Way', cat: PERSONAL_CAT },
  { id: 4, name: 'combo', from: '1113 S 4090 W', kw: 'bank', cat: 'Bank / Finance' }
];

T('dest exact', suggestFor({ id: 10, from: 'x', to: '456 Business Ave, Lehi, UT', purpose: '', category: '' })?.id === 1);
T('dest fuzzy', suggestFor({ id: 11, from: 'x', to: '456 business avenue lehi', purpose: '', category: '' })?.id === 1);
T('no match', suggestFor({ id: 12, from: '900 Oak Dr, Ogden, UT', to: '77 Pine Rd, Provo, UT', purpose: 'lunch', category: '' }) === null);
T('kw case-insensitive', suggestFor({ id: 13, from: '', to: '', purpose: 'Met with ACME Corp', category: '' })?.id === 2);
T('already classified', suggestFor({ id: 14, from: '', to: '456 Business Ave', purpose: '', category: 'Office Visit' }) === null);
T('reclassify', suggestFor({ id: 15, from: '', to: '456 Business Ave', purpose: '', category: 'Other Business' })?.id === 1);
cfg.ruleDismissed['16:1'] = true;
T('dismissed skips', suggestFor({ id: 16, from: '', to: '456 Business Ave', purpose: '', category: '' }) === null);
cfg.ruleDismissed['supa-99:1'] = true;
T('dismiss by supaId', suggestFor({ id: 17, supaId: 'supa-99', to: '456 Business Ave', from: '', purpose: '', category: '' }) === null);
T('AND both', suggestFor({ id: 18, from: '1113 S 4090 W, Syracuse, UT', to: '', purpose: 'bank deposit', category: '' })?.id === 4);
T('AND half fails', suggestFor({ id: 19, from: '1113 S 4090 W, Syracuse, UT', to: '', purpose: 'lunch', category: '' }) === null);
T('empty rule never matches', ruleMatches({ id: 5, cat: 'X' }, { from: 'a', to: 'b', purpose: 'c' }) === false);
T('first rule wins', suggestFor({ id: 20, from: '', to: '456 Business Ave', purpose: 'acme', category: '' })?.id === 1);

const p = { id: 21, date: '2026-06-01', miles: 10, category: PERSONAL_CAT, from: '', to: '' };
T('personal flag', isPersonal(p) === true);
T('personal value $0', deductibleValue(p) === 0);
T('personal miles 0', deductibleMiles(p) === 0);
const biz = { id: 22, date: '2026-06-01', miles: 10, category: 'Client Meeting', from: '', to: '' };
T('business value', Math.abs(deductibleValue(biz) - 7.0) < 1e-9);
T('business miles', deductibleMiles(biz) === 10);
const com = { id: 23, date: '2026-06-01', miles: 12, category: 'Office Visit', from: '1113 S 4090 W, Syracuse, UT', to: '500 Main St, Farmington, UT' };
// Commute concept removed (owner decision): Home↔Office trips are ordinary
// business write-offs; Personal is the only $0 path.
T('home↔office trip deducts fully', Math.abs(deductibleValue(com) - 8.4) < 1e-9);
T('commute never auto-detected', isCommute(com) === false);
T('legacy isCommute override ignored', isCommute(Object.assign({}, com, { isCommute: true })) === false);
T('personal rule suggests', suggestFor({ id: 24, from: '', to: '250 Gym Way, Layton, UT', purpose: '', category: 'Other Business' })?.cat === PERSONAL_CAT);

// ===== HTML ESCAPING =====
eval(grab('esc'));
T('esc angle brackets', esc('<img onerror=x>') === '&lt;img onerror=x&gt;');
T('esc quotes', esc('a "b" \'c\'') === 'a &quot;b&quot; &#39;c&#39;');
T('esc ampersand', esc('A & B') === 'A &amp; B');
T('esc null/undefined', esc(null) === '' && esc(undefined) === '');
T('esc plain passthrough', esc('1113 S 4090 W, Syracuse, UT') === '1113 S 4090 W, Syracuse, UT');

// ===== CSV CELL ESCAPING =====
eval(grab('csvCell'));
eval(grab('parseCsvLine'));
T('csv doubles quotes', csvCell('Lunch at "The Grid"') === '"Lunch at ""The Grid"""');
T('csv plain', csvCell('Client Meeting') === '"Client Meeting"');
T('csv formula guarded', csvCell('=HYPERLINK("evil")') === '"\'=HYPERLINK(""evil"")"');
T('csv negative-looking text guarded', csvCell('@cmd') === '"\'@cmd"');
T('csv numbers not guarded', csvCell('-5.5') === '"-5.5"' && csvCell('15.0') === '"15.0"');
T('csv null empty', csvCell(null) === '""');

// ===== CSV LINE PARSING (round-trip) =====
const cells = ['2026-06-10', 'Lunch at "The Grid"', 'a, b', 'plain'];
const line = cells.map(csvCell).join(',');
const parsed = parseCsvLine(line);
T('round-trip quoted quote', parsed[1] === 'Lunch at "The Grid"');
T('round-trip embedded comma', parsed[2] === 'a, b');
T('round-trip plain', parsed[0] === '2026-06-10' && parsed[3] === 'plain');
T('parse unquoted line', parseCsvLine('a,b,c').join('|') === 'a|b|c');
T('parse empty cells', parseCsvLine('a,,c').length === 3 && parseCsvLine('a,,c')[1] === '');

// ===== AXIS SCALING =====
eval(grab('niceCeil'));
T('niceCeil zero', niceCeil(0) === 1);
T('niceCeil exact 1', niceCeil(1) === 1);
T('niceCeil 7 -> 10', niceCeil(7) === 10);
T('niceCeil 43 -> 50', niceCeil(43) === 50);
T('niceCeil 180 -> 200', niceCeil(180) === 200);
T('niceCeil 2400 -> 2500', niceCeil(2400) === 2500);
T('niceCeil 999 -> 1000', niceCeil(999) === 1000);
T('niceCeil negative -> 1', niceCeil(-5) === 1);

// ===== PWA FILES =====
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'manifest.webmanifest'), 'utf8'));
T('manifest has name', manifest.name && manifest.short_name === 'Milo');
T('manifest relative start_url', manifest.start_url === './' && manifest.scope === './');
T('manifest standalone', manifest.display === 'standalone');
T('manifest has 3 icons incl maskable', manifest.icons.length === 3 && manifest.icons.some(i => i.purpose === 'maskable'));
manifest.icons.forEach(i => T('icon exists: ' + i.src, fs.existsSync(path.join(__dirname, '..', i.src))));
T('apple touch icon exists', fs.existsSync(path.join(__dirname, '..', 'icons/apple-touch-icon.png')));
const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
T('sw handles install/activate/fetch', ['install', 'activate', 'fetch'].every(ev => sw.indexOf("addEventListener('" + ev + "'") >= 0));
T('sw never caches supabase API', sw.indexOf('supabase.co') >= 0);
T('index links manifest', html.indexOf('rel="manifest"') >= 0);
T('index registers sw', html.indexOf("serviceWorker.register('sw.js')") >= 0 || html.indexOf('serviceWorker.register("sw.js")') >= 0);
T('supabase client is guarded', html.indexOf('window.supabase&&window.supabase.createClient') >= 0);
T('offline unsynced trips preserved', html.indexOf('trips.filter(t=>!t.supaId&&!t._saving)') >= 0);
T('sync load is single-flight', html.indexOf('if(_supaLoading)return;') >= 0);

// ===== TAX REPORT =====
eval(grab('fmt'));
eval(grab('yr'));
eval(grab('today'));
var IRS_RATES = eval('(' + html.match(/var IRS_RATES=(\{[^}]*\});/)[1] + ')');
['upgradeRates', 'rateKey', 'rate', 'rateTxt', 'ratePeriod', 'tripValue'].forEach(n => { global[n] = eval('(' + grab(n) + ')'); });
const at = (t, want) => Math.abs(rate(t) - want) < 1e-9;

// The IRS changed the 2026 rate on July 1. One figure a year got it wrong.
cfg.rates = upgradeRates(null);
T('Jan 1 2026 is 72.5 cents', at('2026-01-01', 0.725));
T('Jun 30 2026 is still 72.5 cents', at('2026-06-30', 0.725));
T('Jul 1 2026 is 76 cents', at('2026-07-01', 0.76));
T('Dec 31 2026 is 76 cents', at('2026-12-31', 0.76));
T('Jan 1 2027 is 76.5 cents', at('2027-01-01', 0.765));
T('2025, 2024 and 2023 have not moved', at('2025-08-01', 0.70) && at('2024-08-01', 0.67) && at('2023-08-01', 0.655));
T('a year nobody has announced uses the latest known rate', at('2029-03-01', 0.765));
const saved = s => { const u = upgradeRates(s); return [u[2026], u['2026b']].join(); };
T('a device that saved the old 0.70 default is corrected', saved({ 2026: 0.7, 2025: 0.7 }) === '0.725,0.76');
T('someone who typed one IRS figure gets the right pair', saved({ 2026: 0.725 }) === '0.725,0.76');
T('a rate the owner chose is kept all year', saved({ 2026: 0.55 }) === '0.55,0.55');
T('once split, a saved pair is never overwritten', saved({ 2026: 0.7, '2026b': 0.7 }) === '0.7,0.7');
T('saved rates for other years survive', upgradeRates({ 2026: 0.7, 2024: 0.5 })[2024] === 0.5);
T('a trip is worth whole cents, half a cent rounding up', tripValue(1, '2026-03-01') === 0.73 && tripValue('54.7', '2026-03-01') === 39.66 && tripValue(undefined, '2026-03-01') === 0);
T('72.5 cents never prints as 73', rateTxt(0.725) === '$0.725' && rateTxt(0.7) === '$0.70');
T('today is the local day, not the UTC one', (() => {
  const Real = Date;
  // 8pm on Dec 31 for a clock seven hours behind UTC
  class Fake extends Real { constructor(...a) { super(...(a.length ? a : ['2027-01-01T03:00:00Z'])); }
    getFullYear() { return 2026; } getMonth() { return 11; } getDate() { return 31; } }
  global.Date = Fake;
  try { return today() === '2026-12-31'; } finally { global.Date = Real; }
})());

cfg.rates = { 2026: 0.70, '2026b': 0.70, 2025: 0.70 };
cfg.biz = 'Ridgeline Management Group';
cfg.vehicle = 'Tesla';
let trips = [
  { id: 1, date: '2026-03-10', miles: 10, from: '456 Business Ave, Lehi, UT', to: '90 S Main St, Farmington, UT', purpose: 'Met <b>client</b> re: contract', category: 'Client Meeting' },
  { id: 2, date: '2026-01-05', miles: 12, from: '1113 S 4090 W, Syracuse, UT', to: '500 Main St, Farmington, UT', purpose: 'to office', category: 'Office Visit' },
  { id: 3, date: '2026-05-02', miles: 5, from: '', to: '250 Gym Way', purpose: 'gym', category: PERSONAL_CAT },
];
cfg.office = '500 Main St, Farmington, UT';
// Guarded so a build without the helper fails its assertions rather than
// crashing the suite, which would look like "no failures".
try { eval(grab('vehiclesIn')); } catch (e) { var vehiclesIn = () => []; }
eval(grab('buildTaxReportHTML'));
const rpt = buildTaxReportHTML(2026);
T('report titled with year', rpt.indexOf('Tax Year 2026') >= 0);
T('report shows business name', rpt.indexOf('Ridgeline Management Group') >= 0);
T('report deduction total $15.40 (home↔office now deducts)', rpt.indexOf('$15.40') >= 0);
// Same drives, real rates, one of them after the change.
{
  const keep = cfg.rates, keepTrips = trips, dv = deductibleValue;
  cfg.rates = upgradeRates(null);
  deductibleValue = t => isPersonal(t) ? 0 : tripValue(t.miles, t.date);
  trips = [
    { id: 1, date: '2026-06-30', miles: 100, from: 'A', to: 'B', purpose: 'x', category: 'Client Meeting', vehicle: 'Car' },
    { id: 2, date: '2026-07-01', miles: 100, from: 'A', to: 'B', purpose: 'x', category: 'Client Meeting', vehicle: 'Truck' },
  ];
  const two = buildTaxReportHTML(2026);
  T('the report totals each half at its own rate', two.indexOf('$148.50') >= 0);
  T('and shows both lines', /Jan to Jun 2026<[^$]*at \$0\.725\/mi<\/td><td class="num">\$72\.50/.test(two) && /Jul to Dec 2026<[^$]*at \$0\.760\/mi<\/td><td class="num">\$76\.00/.test(two));
  T('vehicle subtotals follow the dates too', /of which Car<.*?\$72\.50.*?of which Truck<.*?\$76\.00/.test(two));
  T('and cites where the rates come from', two.indexOf('Announcement 2026-11') >= 0);
  // 1.1, 2.3 … each land on a fraction of a cent, which is what made the lines
  // of a report disagree with its own total.
  trips = Array.from({ length: 40 }, (_, i) => ({ id: i, date: '2026-0' + (3 + i % 6) + '-10', miles: 1.1 + i * 1.3, from: 'A', to: 'B', purpose: 'x', category: 'Client Meeting', vehicle: 'Car' }));
  const many = buildTaxReportHTML(2026);
  const total = parseFloat(many.match(/Total deduction claimed.*?\$([\d.]+)/)[1]);
  const halves = (many.match(/&nbsp;&nbsp;J[a-z]+ to [^$]*\$0\.\d+\/mi<\/td><td class="num">\$[\d.]+/g) || []).reduce((n, m) => n + parseFloat(m.split('$').pop()), 0);
  const lines = many.split('<tbody>')[1].split('</tbody>')[0].split('</tr>').slice(0, -1).reduce((n, x) => n + parseFloat(x.match(/<td class="num">([\d.]+)/g)[2].split('>')[1]), 0);
  T('the half-year lines add up to the total', total > 0 && halves.toFixed(2) === total.toFixed(2), halves + ' vs ' + total);
  T('and so does every row of the log', lines.toFixed(2) === total.toFixed(2), lines + ' vs ' + total);
  cfg.rates = { 2026: 0.55, '2026b': 0.55 };
  const own = buildTaxReportHTML(2026);
  T('a custom rate is not credited to the IRS notice', own.indexOf('Announcement 2026-11') < 0 && own.indexOf('at $0.550/mi') >= 0);
  cfg.rates = keep; trips = keepTrips; deductibleValue = dv;
}
T('no commute exclusions in report', rpt.indexOf('Commute §262') < 0);
T('personal marked excluded', rpt.indexOf('(Personal)') >= 0);
T('report escapes user HTML', rpt.indexOf('&lt;b&gt;client&lt;/b&gt;') >= 0 && rpt.indexOf('<b>client</b>') < 0);
T('chronological order', rpt.indexOf('01/05/26') < rpt.indexOf('03/10/26'));
T('signature block present', rpt.indexOf('Taxpayer signature') >= 0);
T('274(d) substantiation note', rpt.indexOf('§274(d)') >= 0 || rpt.indexOf('274(d)') >= 0);
T('empty year message', buildTaxReportHTML(2019).indexOf('No trips recorded') >= 0);
T('miles totals correct', rpt.indexOf('27.0') >= 0 && rpt.indexOf('10.0') >= 0);

// ===== THE REVIEW QUEUE =====
// A business trip with no stated purpose is what IRC §274(d) fails on. The
// condition is derived, not stored, so it applies to trips logged years ago.
try { eval(grab('needsReview')); } catch (e) { var needsReview = () => false; }

T('a business trip with no purpose needs review',
  needsReview({ purpose: '', category: 'Client Meeting' }));
T('whitespace is not a purpose',
  needsReview({ purpose: '   ', category: 'Client Meeting' }));
T('a business trip with a purpose does not',
  !needsReview({ purpose: 'Met the client', category: 'Client Meeting' }));
T('a personal trip never needs a business purpose',
  !needsReview({ purpose: '', category: PERSONAL_CAT }));
T('needsReview tolerates a missing purpose field',
  needsReview({ category: 'Client Meeting' }));
T('needsReview tolerates nothing at all', !needsReview(null));

// the report has to name the weakness rather than print a tidy lie
trips.push({ id: 30, date: '2026-08-01', miles: 30, from: 'A', to: 'B', purpose: '',
             category: 'Client Meeting' });
const gap = buildTaxReportHTML(2026);
T('the report counts trips with no business purpose', /Trips with no business purpose recorded/.test(gap));
T('and cites the rule that asks for it', /no business purpose[\s\S]{0,220}274\(d\)/.test(gap));
trips.pop();
T('a clean year says nothing about missing purposes',
  buildTaxReportHTML(2026).indexOf('no business purpose') < 0);

// ===== THE VEHICLE BELONGS TO THE TRIP =====
// It used to be one setting, stamped onto every row at print time — so changing
// cars rewrote which vehicle you drove for every trip in every past year.
trips.push({ id: 20, date: '2026-07-01', miles: 100, from: 'A', to: 'B', purpose: 'truck run',
             category: 'Client Meeting', vehicle: 'F-150' });
trips.push({ id: 21, date: '2026-07-02', miles: 50, from: 'A', to: 'C', purpose: 'car run',
             category: 'Client Meeting', vehicle: 'Tesla Model Y' });

const twoVeh = buildTaxReportHTML(2026);
T('both vehicles are named in the header', /Vehicles:[^<]*F-150/.test(twoVeh) && /Vehicles:[^<]*Tesla Model Y/.test(twoVeh));
T('the header does not claim a single vehicle', twoVeh.indexOf('>Vehicle: ') < 0);
T('the trip log gains a Vehicle column', twoVeh.indexOf('<th>Vehicle</th>') >= 0);
T('each row carries its own vehicle', twoVeh.indexOf('<td>F-150</td>') >= 0 && twoVeh.indexOf('<td>Tesla Model Y</td>') >= 0);
T('the summary splits miles per vehicle',
  /of which F-150<\/td><td class="num">100\.0 mi/.test(twoVeh) &&
  /of which Tesla Model Y<\/td><td class="num">50\.0 mi/.test(twoVeh));
T('changing the account default does not move a logged trip',
  (function () { const before = cfg.vehicle; cfg.vehicle = 'Rental Van';
    const after = buildTaxReportHTML(2026); cfg.vehicle = before;
    return after.indexOf('<td>F-150</td>') >= 0 && after.indexOf('Rental Van') < 0; })());

// one vehicle is the ordinary case and must look exactly as it did
trips.pop();
const oneVeh = buildTaxReportHTML(2026);
T('a single vehicle still goes in the header', /Vehicle: F-150/.test(oneVeh));
T('and no Vehicle column is added for it', oneVeh.indexOf('<th>Vehicle</th>') < 0);
T('and no per-vehicle split is added', oneVeh.indexOf('of which') < 0);
T('the totals row still matches the column count',
  (oneVeh.match(/<thead><tr>(.*?)<\/tr>/)[1].match(/<th/g) || []).length === 9);
trips.pop();

T('vehiclesIn lists each vehicle once, in the order first seen',
  JSON.stringify(vehiclesIn([{ vehicle: 'B' }, { vehicle: 'A' }, { vehicle: 'B' }, {}])) === '["B","A"]');
T('vehiclesIn ignores blanks', vehiclesIn([{ vehicle: '  ' }, { vehicle: null }]).length === 0);

// ===== RECEIPTS INSIDE THE TAX REPORT =====
// The report used to say "attached" and stop there. An auditor cannot see a
// storage bucket, so the images have to be in the document itself.
trips.push({ id: 4, date: '2026-04-02', miles: 20, from: '1113 S 4090 W, Syracuse, UT',
             to: '1616 W Traverse Pkwy, Lehi, UT', purpose: 'Toll & parking',
             category: 'Client Meeting', receiptPath: 'u1/4/1-abc.jpg' });
const PIX = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

const withShot = buildTaxReportHTML(2026, { 4: PIX });
T('receipt column numbers the exhibit', withShot.indexOf('<td>R-1</td>') >= 0);
T('the image is embedded, not linked', withShot.indexOf('<img src="' + PIX + '"') >= 0);
T('a receipts section appears', withShot.indexOf('>Receipts</h2>') >= 0);
T('receipts start on a fresh printed page', withShot.indexOf('page-break-before:always') >= 0);
T('the exhibit names the trip it belongs to', /Receipt R-1[^<]*04\/02\/26[^<]*Traverse/.test(withShot));
T('the exhibit caption escapes the purpose', withShot.indexOf('Toll &amp; parking') >= 0);
T('the exhibit caption carries the mileage', /Receipt R-1[^<]*20\.0 mi/.test(withShot));

const failed = buildTaxReportHTML(2026, { 4: null });
T('a receipt that would not fetch says so', failed.indexOf('could not be retrieved') >= 0);
T('a failed receipt embeds no image', failed.indexOf('<img') < 0);
T('a failed receipt keeps its exhibit number', failed.indexOf('R-1') >= 0);

T('with no collection pass the copy says the image is absent',
  buildTaxReportHTML(2026).indexOf('not included in this copy') >= 0);

// the src lands in an HTML attribute: only our own re-encode may go there
T('a javascript: src is refused',
  buildTaxReportHTML(2026, { 4: 'javascript:alert(1)' }).indexOf('javascript:') < 0);
T('a remote image URL is refused',
  buildTaxReportHTML(2026, { 4: 'http://evil.test/x.png' }).indexOf('evil.test') < 0);

// two receipts must number in trip order, table cell and exhibit agreeing
trips.push({ id: 5, date: '2026-06-11', miles: 8, from: 'A', to: 'B', purpose: 'second',
             category: 'Client Meeting', receiptPath: 'u1/5/2-def.jpg' });
const two = buildTaxReportHTML(2026, { 4: PIX, 5: PIX });
T('exhibits number in date order', two.indexOf('<td>R-1</td>') >= 0 && two.indexOf('<td>R-2</td>') >= 0);
T('the second exhibit is numbered R-2', two.indexOf('Receipt R-2') >= 0);
T('an exhibit is drawn per receipt', (two.match(/<img src="data:image\//g) || []).length === 2);
trips.pop();

trips.pop();
T('no receipts section when nothing is attached', buildTaxReportHTML(2026).indexOf('>Receipts</h2>') < 0);

// ===== UNLOGGED-DAY NUDGE =====
// Dates are the easy thing to get silently wrong here, so this pins the
// arithmetic against a fixed "today" of Wednesday 2026-06-17.
// the tuning constants live beside the function in index.html
const nudgeConsts = html.match(/var NUDGE_LOOKBACK=[^\n]+/)[0];
eval(nudgeConsts);
eval(grab('dayISO'));
eval(grab('gapDays'));
T('nudge constants extracted from index.html', NUDGE_LOOKBACK === 14 && NUDGE_MIN_TRIPS === 5 && NUDGE_MAX === 5);
const TODAY = '2026-06-17';           // a Wednesday
const dayOf = iso => new Date(iso + 'T12:00').getDay();
T('the reference day is a Wednesday', dayOf(TODAY) === 3);

// a Mon-Fri driver: trips on the two prior weeks' weekdays, nothing since Friday
trips = [];
['2026-06-01','2026-06-02','2026-06-03','2026-06-04','2026-06-05',
 '2026-06-08','2026-06-09','2026-06-10','2026-06-11','2026-06-12']
  .forEach((d, i) => trips.push({ id: i + 1, date: d, miles: 10, from: 'a', to: 'b', purpose: 'x', category: 'Client Meeting' }));
cfg.nudgeOff = false;

let gaps = gapDays(TODAY);
T('gaps found for the weekdays since the last trip', gaps.length === 2, gaps.join(','));
T('gaps are Mon 6/15 and Tue 6/16', gaps.join(',') === '2026-06-16,2026-06-15', gaps.join(','));
T('today is never reported as a gap', gaps.indexOf(TODAY) < 0);
T('no weekend days for a Mon-Fri driver', gaps.every(g => dayOf(g) !== 0 && dayOf(g) !== 6));

// a weekend driver: every weekend logged except Sat 6/13, and no weekday nagging
trips = [];
['2026-05-30','2026-05-31','2026-06-06','2026-06-07','2026-06-14']
  .forEach((d, i) => trips.push({ id: 100 + i, date: d, miles: 10, from: 'a', to: 'b', purpose: 'x', category: 'Client Meeting' }));
gaps = gapDays(TODAY);
T('a weekend driver is only asked about weekends', gaps.every(g => dayOf(g) === 0 || dayOf(g) === 6), gaps.join(','));
T('the one missed weekend day is caught', gaps.join(',') === '2026-06-13', gaps.join(','));
// and with every weekend logged there is nothing to say
trips.push({ id: 150, date: '2026-06-13', miles: 10, from: 'a', to: 'b', purpose: 'x', category: 'Client Meeting' });
T('a diligent weekend driver is never nagged', gapDays(TODAY).length === 0);

// a fully logged stretch produces nothing
trips = [];
for (let i = 1; i <= 20; i++) {
  const d = new Date(new Date(TODAY + 'T12:00').getTime() - i * 864e5);
  trips.push({ id: 200 + i, date: dayISO(d), miles: 10, from: 'a', to: 'b', purpose: 'x', category: 'Client Meeting' });
}
T('nothing to nag about when every day is logged', gapDays(TODAY).length === 0);

// quiet for a new user with no pattern yet
trips = [{ id: 300, date: '2026-06-15', miles: 10, from: 'a', to: 'b', purpose: 'x', category: 'Client Meeting' }];
T('a new user with a handful of trips is left alone', gapDays(TODAY).length === 0);

// the setting switches it off entirely
trips = [];
['2026-06-01','2026-06-02','2026-06-03','2026-06-04','2026-06-05','2026-06-08','2026-06-09']
  .forEach((d, i) => trips.push({ id: 400 + i, date: d, miles: 10, from: 'a', to: 'b', purpose: 'x', category: 'Client Meeting' }));
T('gaps exist before the setting is applied', gapDays(TODAY).length > 0);
cfg.nudgeOff = true;
T('the setting silences it', gapDays(TODAY).length === 0);
cfg.nudgeOff = false;

// never looks further back than the window, and never returns a flood
trips = [{ id: 500, date: '2026-01-05', miles: 10, from: 'a', to: 'b', purpose: 'x', category: 'Client Meeting' },
         { id: 501, date: '2026-06-01', miles: 10, from: 'a', to: 'b', purpose: 'x', category: 'Client Meeting' },
         { id: 502, date: '2026-06-02', miles: 10, from: 'a', to: 'b', purpose: 'x', category: 'Client Meeting' },
         { id: 503, date: '2026-06-03', miles: 10, from: 'a', to: 'b', purpose: 'x', category: 'Client Meeting' },
         { id: 504, date: '2026-06-04', miles: 10, from: 'a', to: 'b', purpose: 'x', category: 'Client Meeting' },
         { id: 505, date: '2026-06-05', miles: 10, from: 'a', to: 'b', purpose: 'x', category: 'Client Meeting' }];
const many = gapDays(TODAY);
T('at most five days are ever listed', many.length <= 5, String(many.length));
T('nothing older than the lookback window', many.every(g => g >= '2026-06-03'), many.join(','));
T('gaps are newest first', many.join(',') === many.slice().sort().reverse().join(','));

// ===== CLAIMS THE APP CAN ACTUALLY BACK =====
// Onboarding used to promise background GPS tracking this app has never had,
// and the sign-in screen claimed end-to-end encryption it does not provide.
T('no promise of automatic/background trip capture', !/automatically captures|background tracking|auto-tracking/i.test(html));
T('no end-to-end encryption claim', !/end-to-end encryption/i.test(html));
T('security claim is one we can stand behind', /Encrypted in transit and at rest/.test(html));
// No plan badges while every feature is free — an invited coworker should not
// see a paywall hint on something they already have.
T('no PRO badge while there are no plans', !/>PRO</.test(html));

console.log(`\nrules.test.js: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

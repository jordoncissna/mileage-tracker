// DOM-level tests for Milo using jsdom, with Google Maps / Supabase stubbed
// (those can't be reached in a test environment). Run: node dom.test.js
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://jordoncissna.github.io/mileage-tracker/' });
const { window } = dom;
const { document } = window;

// ---- stub externals the inline script expects ----
window.google = { maps: { places: { Autocomplete: function () { return { addListener() {}, getPlace() { return {}; } }; }, AutocompleteService: function () { this.getPlacePredictions = () => {}; } }, Geocoder: function () { this.geocode = () => {}; }, Map: function () { this.addListener = () => {}; }, Marker: function () {}, DirectionsService: function () { this.route = () => {}; }, DirectionsRenderer: function () { this.setMap = () => {}; }, LatLngBounds: function () { this.extend = () => {}; }, geometry: { spherical: { computeDistanceBetween: () => 1609 } }, event: { addListenerOnce: () => {} }, importLibrary: () => Promise.resolve({}) } };
// The sample trips are from 2026, so the suite runs in December 2026. On the
// real clock it went red every January 1, when those trips became last year's.
// The clock still ticks, because trip ids come from Date.now().
const RealDate = Date;
const clockShift = new RealDate('2026-12-15T12:00:00').getTime() - RealDate.now();
function SuiteDate(...a) { return a.length ? new RealDate(...a) : new RealDate(RealDate.now() + clockShift); }
SuiteDate.prototype = RealDate.prototype;
SuiteDate.now = () => RealDate.now() + clockShift;
SuiteDate.parse = RealDate.parse; SuiteDate.UTC = RealDate.UTC;
global.Date = window.Date = SuiteDate;

window.supabase = { createClient: () => ({ auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signInWithPassword: async () => ({}), signUp: async () => ({}), signOut: async () => ({}) }, from: () => ({ select: () => ({ eq: () => ({ order: async () => ({ data: [], error: null }) }) }), insert: async () => ({ data: [{ id: 'x' }], error: null }), update: () => ({ eq: async () => ({ error: null }) }), delete: () => ({ eq: async () => ({ error: null }) }) }) }) };
window.QRCode = function () {};
window.initGoogleMaps = window.initGoogleMaps || function () {};
window.alert = () => {}; window.confirm = () => true;

const store = {};
window.localStorage = { getItem: k => k in store ? store[k] : null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; }, clear: () => { for (const k in store) delete store[k]; } };

const inline = html.match(/<script>([\s\S]*?)<\/script>/g).pop().replace(/^<script>/, '').replace(/<\/script>$/, '');
const runner = new window.Function(inline + '\n;window.__clearF=clearF;window.__addTrip=addTrip;window.__trips=()=>trips;window.__renderH=renderH;window.__renderAnalytics=renderAnalytics;window.__showTip=showChartTip;window.__logEndpoints=logRouteEndpoints;window.renderHome=renderHome;window.__rateToday=()=>rate(today());'
  // Column-resize plumbing. Wrapped so a renamed function degrades into a
  // failing assertion below instead of silently skipping the whole block.
  + '\n;try{window.__colw={apply:applyColWidth,stored:storedColWidth,width:colWidth,save:saveColWidths,load:loadColWidths,defaults:COLW,MIN:COLW_MIN,MAX:COLW_MAX,KEY:COLW_KEY};}catch(e){window.__colw=null;}'
  // Deep-link (CarPlay/Shortcuts) plumbing, same guarded pattern.
  + '\n;try{window.__link={split:splitAddr,capture:captureLogIntent,apply:applyLogIntent,take:takeLogIntent,validDate:validIntentDate,known:knownCategory,KEY:LOG_INTENT_KEY,MAXLEN:MAX_INTENT_LEN};}catch(e){window.__link=null;}');
try { runner.call(window); } catch (e) { console.log('init threw (often benign):', e.message); }

let pass = 0, fail = 0;
const T = (n, c) => { c ? pass++ : (fail++, console.log('FAIL:', n)); };
const $ = id => document.getElementById(id);

// ===== CLEAR BUTTON =====
['tFromStreet', 'tFromCity', 'tFromState', 'tToStreet', 'tToCity', 'tToState'].forEach(id => { $(id).value = 'SOMETHING'; });
$('tMiles').value = '42'; $('tPurpose').value = 'client visit'; $('tCat').selectedIndex = 3;
window.__clearF();
['tFromStreet', 'tFromCity', 'tFromState', 'tToStreet', 'tToCity', 'tToState'].forEach(id => T('clear ' + id, $(id).value === ''));
T('clear tMiles', $('tMiles').value === '');
T('clear tPurpose', $('tPurpose').value === '');
T('clear tCat resets', $('tCat').selectedIndex === 0);
T('clear tDate set', $('tDate').value && $('tDate').value.length === 10);

// ===== ADD TRIP =====
const before = window.__trips().length;
$('tFromStreet').value = '1113 S 4090 W'; $('tFromCity').value = 'Syracuse'; $('tFromState').value = 'UT';
$('tToStreet').value = '456 Business Ave'; $('tToCity').value = 'Lehi'; $('tToState').value = 'UT';
$('tMiles').value = '15'; $('tPurpose').value = 'meeting'; $('tCat').selectedIndex = 0; $('tDate').value = '2026-06-10';
window.__addTrip();
const t = window.__trips()[window.__trips().length - 1];
T('addTrip appends', window.__trips().length === before + 1);
T('from built', t && t.from.indexOf('1113') >= 0);
T('to built', t && t.to.indexOf('456 Business Ave') >= 0);
T('miles parsed', t && t.miles === 15);
T('form cleared after save', $('tMiles').value === '');
const c2 = window.__trips().length;
$('tMiles').value = ''; window.__addTrip();
T('blocks empty miles', window.__trips().length === c2);

// ── mileage has to have an upper bound ──────────────────────────────────
// 1e308 was accepted, which put "1e+308 mi  $6.999999999999999e+307" in the tax
// report and $NaN in Analytics. The longest drive in the lower 48 is ~3,500 mi.
const fillTrip = (miles) => {
  $('tDate').value = '2026-06-15'; $('tMiles').value = String(miles);
  $('tFromStreet').value = '1113 S 4090 W'; $('tFromCity').value = 'Syracuse'; $('tFromState').value = 'UT';
  $('tToStreet').value = '456 Business Ave'; $('tToCity').value = 'Lehi'; $('tToState').value = 'UT';
  $('tPurpose').value = 'cap check ' + miles;
  window.__addTrip();
};
const capBase = window.__trips().length;
fillTrip('1e308');
T('rejects 1e308 miles', window.__trips().length === capBase, 'rows=' + window.__trips().length);
fillTrip('25000');
T('rejects 25000 miles', window.__trips().length === capBase, 'rows=' + window.__trips().length);
fillTrip('10001');
T('rejects one mile over the cap', window.__trips().length === capBase, 'rows=' + window.__trips().length);
fillTrip('10000');
T('accepts exactly the cap', window.__trips().length === capBase + 1, 'rows=' + window.__trips().length);
fillTrip('113.4');
T('accepts an ordinary trip', window.__trips().length === capBase + 2);
T('no NaN or Infinity reached the ledger',
  window.__trips().every(t => isFinite(parseFloat(t.miles))),
  JSON.stringify(window.__trips().map(t => t.miles)));

// ===== HISTORY =====
let threw = false; try { window.__renderH(); } catch (e) { threw = true; }
T('renderH no throw', !threw);
T('history populated', $('htable').innerHTML.indexOf('Lehi') >= 0);

// ===== ANALYTICS (modernized charts) =====
['2026-01-05', '2026-03-12', '2026-05-20'].forEach((d, i) => {
  $('tFromStreet').value = '1113 S 4090 W'; $('tFromCity').value = 'Syracuse'; $('tFromState').value = 'UT';
  $('tToStreet').value = (100 + i) + ' Test Rd'; $('tToCity').value = 'Lehi'; $('tToState').value = 'UT';
  $('tMiles').value = String(10 + i * 5); $('tPurpose').value = 'meeting'; $('tCat').selectedIndex = 0; $('tDate').value = d;
  window.__addTrip();
});
let aThrew = false; try { window.__renderAnalytics(); } catch (e) { aThrew = true; console.log('analytics err:', e.message); }
T('analytics no throw', !aThrew);
T('chart is SVG', $('aChart').innerHTML.indexOf('<svg') >= 0);
T('chart gradient bars', $('aChart').innerHTML.indexOf('url(#barGrad)') >= 0);
T('chart gridlines', $('aChart').innerHTML.indexOf('chart-grid') >= 0);
T('category bars colored', $('aCats').innerHTML.indexOf('cat-fill') >= 0);
T('tooltip element present', !!$('aChartTip'));
let tipThrew = false; try { window.__showTip({ clientX: 100, clientY: 100 }, 'Jan', 42, 29); } catch (e) { tipThrew = true; }
T('tooltip handler no throw', !tipThrew);
T('tooltip populated', $('aChartTip').innerHTML.indexOf('mi') >= 0);

// ===== XSS ESCAPING IN HISTORY =====
$('tFromStreet').value = '<img src=x onerror="window.__pwned=1">'; $('tFromCity').value = 'Syracuse'; $('tFromState').value = 'UT';
$('tToStreet').value = '789 Safe St'; $('tToCity').value = 'Lehi'; $('tToState').value = 'UT';
$('tMiles').value = '5'; $('tPurpose').value = '<script>window.__pwned=1<\/script>'; $('tCat').selectedIndex = 0; $('tDate').value = '2026-06-15';
window.__addTrip();
window.__renderH();
T('history escapes img tag', $('htable').innerHTML.indexOf('&lt;img') >= 0);
T('no live img injected', !$('htable').querySelector('img[src="x"]'));
T('no live script injected', !$('htable').querySelector('script'));
T('escaped text still visible', $('htable').textContent.indexOf('<img src=x') >= 0);
T('no script executed', !window.__pwned);

// ===== ANALYTICS V2 =====
window.__renderAnalytics();
T('cumulative chart renders SVG', $('aCum').innerHTML.indexOf('<svg') >= 0);
T('cumulative current-year line drawn', $('aCum').innerHTML.indexOf('stroke="var(--accent)"') >= 0);
T('cumulative crosshair present', !!$('aCum').querySelector('#cumXhair'));
T('cumulative legend shows year', $('aCumLegend').textContent.indexOf(String(new Date().getFullYear())) >= 0);
T('heatmap renders cells', $('aHeat').querySelectorAll('.hm-cell').length >= 365);
T('heatmap has active cells', $('aHeat').innerHTML.indexOf('var(--hm') >= 0);
T('split bar has segments', $('aSplit').querySelectorAll('.split-seg').length >= 1);
T('split shows two rows (no commute)', $('aSplit').querySelectorAll('.sr').length === 2);
T('split deductible value shown', $('aSplit').textContent.indexOf('$') >= 0);
T('insights render chips', $('aInsights').querySelectorAll('.insight-chip').length >= 1);
T('period chart has y-axis ticks', $('aChart').querySelectorAll('.chart-ylabel').length >= 3);

// ===== LIGHT MODE DEFAULT =====
T('defaults to light mode', document.body.classList.contains('light'));

// ===== QUICK START =====
T('quick start hidden once trips exist', $('quickStart').style.display === 'none');
T('fillSampleTrip exposed', typeof window.fillSampleTrip === 'function');
T('quick start has 3 steps', document.querySelectorAll('.qs-step').length === 3);

// ===== SETTINGS FLOW =====
const h3s = [...document.querySelectorAll('#view-set .sc h3')].map(h => h.textContent.trim().split(' ')[0]);
T('settings starts with business', h3s[0] === 'Business');
T('commute settings card removed', h3s.findIndex(t => t === 'Commute') < 0);
T('account near the end', h3s.findIndex(t => t === 'Account') > h3s.findIndex(t => t === 'Auto-classify'));
T('single save button', [...document.querySelectorAll('#view-set button')].filter(b => b.textContent.indexOf('Save settings') >= 0).length === 1);

// ===== ANALYTICS YEAR DEFAULT =====
T('year filter defaults to current year', $('aYear').value === String(new Date().getFullYear()));

// ===== WELCOME TOUR =====
// 7 since the daily-commute screen was removed with the commute concept
T('4 onboarding screens', document.querySelectorAll('.onboard-screen').length === 4);
T('4 progress dots', document.querySelectorAll('#onboardDots .onboard-dot').length === 4);
T('dots match screens', document.querySelectorAll('#onboardDots .onboard-dot').length === document.querySelectorAll('.onboard-screen').length);
T('screens are numbered 1..4 with no gap', Array.from(document.querySelectorAll('.onboard-screen')).map(s => s.getAttribute('data-screen')).join(',') === '1,2,3,4');
T('onboarding never asks about a commute', !/onbCommute|daily commute/i.test(html));
T('no fake location-permission screen', html.indexOf('Allow "Milo" to use') < 0);
T('no fake notification screen', html.indexOf('Send You Notifications') < 0);
T('install screen present', html.indexOf('Put Milo on your phone') >= 0);
T('tour triggers on first login', html.indexOf('localStorage.getItem(onboardFlagKey())') >= 0 && html.match(/function onSignedIn[\s\S]{0,700}startOnboarding/));
T('tour flag is scoped per user', !!html.match(/function onboardFlagKey[\s\S]{0,200}currentUser/));
T('tour replay in settings', html.indexOf('Replay the welcome tour') >= 0);
T('startOnboarding exposed', typeof window.startOnboarding === 'function');

// ===== DEMO CLASSIFY: PERSONAL OPTION =====
T('4 demo category buttons', document.querySelectorAll('.onboard-demo-cat').length === 4);
T('personal demo option present', !!document.querySelector('.onboard-demo-cat[data-cat="Personal (Non-deductible)"]'));
window.startOnboarding();
window.onboardDemoClassify('Personal (Non-deductible)');
T('personal pick teaches $0', $('demoSuccessText').textContent.indexOf('$0') >= 0);
T('demo locks after pick (by design)', (window.onboardDemoClassify('Client Meeting'), $('demoSuccessText').textContent.indexOf('$0') >= 0));
window.startOnboarding();
window.onboardDemoClassify('Client Meeting');
T('business pick shows value', $('demoSuccessText').textContent.indexOf('$' + (12.4 * window.__rateToday()).toFixed(2)) >= 0);
document.getElementById('onboardOverlay').classList.remove('active');

// ===== CONFETTI =====
T('confetti exposed', typeof window.fireConfetti === 'function');
let confettiThrew = false; try { window.fireConfetti(); } catch (e) { confettiThrew = true; }
T('confetti no throw', !confettiThrew);
T('confetti on completion not skip', /if\(skipReason!=='skip'\)fireConfetti\(\)/.test(html));

// ===== REVERSIBLE DELETE + TYPED CLEAR-ALL =====
(function () {
  const trips = window.__trips();
  const before = trips.length;
  const victim = trips[trips.length - 1];
  window.del(victim.id);
  T('del removes the trip', window.__trips().length === before - 1);
  T('undo toast is shown', $('undoToast').classList.contains('show'));
  $('undoToastBtn').click();
  T('undo restores the trip', window.__trips().length === before);
  T('restored trip is the same one', window.__trips().some(t => t.id === victim.id));

  // Clear-all: wrong text does nothing
  window.prompt = () => 'nope';
  const n = window.__trips().length;
  window.clearAll();
  T('clear-all blocked without typing DELETE', window.__trips().length === n && n > 0);

  // Clear-all: typing DELETE clears, undo restores
  window.prompt = () => 'DELETE';
  window.clearAll();
  T('clear-all with DELETE empties trips', window.__trips().length === 0);
  T('clear-all shows undo', $('undoToast').classList.contains('show'));
  $('undoToastBtn').click();
  T('clear-all undo restores all', window.__trips().length === n);

  // Cancelling the prompt (null) is a no-op
  window.prompt = () => null;
  const n2 = window.__trips().length;
  window.clearAll();
  T('clear-all cancel is a no-op', window.__trips().length === n2);
})();

// ===== INVITE A COWORKER (referral) =====
T('openInviteModal exposed', typeof window.openInviteModal === 'function');
// The link carries a ref only once the account has a share code. With no code
// it stays a plain link rather than falling back to the Supabase user id, which
// is what it used to leak into every shared URL.
T('invite link points at the app', window.buildInviteLink().indexOf('mileage-tracker') >= 0);
T('no share code yet → a plain link, no ref', !/[?&]ref=/.test(window.buildInviteLink()));
window.userPlanState().code = 'abcd2345';
T('with a share code the link carries it', /[?&]ref=abcd2345/.test(window.buildInviteLink()));
T('the invite link never contains a user id', !/[0-9a-f]{8}-[0-9a-f]{4}/.test(window.buildInviteLink()));
window.userPlanState().code = '';
T('an inbound ?ref is captured for signup', typeof window.captureReferral === 'function');
T('only one captureReferral exists', (html.match(/function captureReferral\(/g) || []).length === 1);
window.openInviteModal();
T('invite modal opens', $('inviteModal').style.display === 'flex');
T('invite link populated in field', $('inviteLinkInput').value === window.buildInviteLink());
T('invite entry point in settings', html.indexOf('Invite a coworker') >= 0);
window.closeInviteModal();
T('invite modal closes', $('inviteModal').style.display === 'none');
// Inbound referral capture: simulate ?ref= landing
window.localStorage.setItem('ml_referred_by', 'coworker-123');
T('referral is stashed for attribution', window.localStorage.getItem('ml_referred_by') === 'coworker-123');

// ===== SINGLE SHARE MODAL / RESIZE HANDLE =====
T('one shareModal', document.querySelectorAll('#shareModal').length === 1);
T('one rightResize', document.querySelectorAll('#rightResize').length === 1);

// ===== MISSION CONTROL: rail + Home view =====
T('icon rail present', !!document.querySelector('.rail') && !!$('nav-home') && document.querySelector('.rail #nav-log') !== null);
T('old nav-pills gone', document.querySelector('.nav-pills') === null);
T('home view exists', !!$('view-home') && !!$('hStats') && !!$('hWeek'));
T('topbar has log button + context', !!$('tbLogBtn') && !!$('tbTitle'));
let homeThrew = false; try { window.renderHome(); } catch (e) { homeThrew = true; console.log('home err:', e.message); }
T('renderHome no throw', !homeThrew);
T('home stats populated', $('hStats').querySelectorAll('.hs-card').length === 4);
T('home week list renders trips', $('hWeek').querySelectorAll('.hw-row').length >= 1);
T('ghost layer fully removed', html.indexOf('ghostChips') < 0 && html.indexOf('showGhostLayer') < 0);
// Tap-to-relog prefills the New Trip form (today's date, not the old one)
const gt = window.__trips()[0];
window.relogTrip(gt.id);
T('relog prefills From street', $('tFromStreet').value === (gt.from || '').split(',')[0].trim());
T('relog prefills To street', $('tToStreet').value === (gt.to || '').split(',')[0].trim());
T('relog prefills miles', parseFloat($('tMiles').value) === parseFloat(gt.miles));
T('relog dates today, not the old date', /^\d{4}-\d{2}-\d{2}$/.test($('tDate').value) && $('tDate').value !== gt.date);
T('relog switches to log view', $('view-log').classList.contains('on'));
window.__clearF();
// switchNav home + persistence
window.switchNav('home', $('nav-home'));
T('home activates as fullwidth view', $('view-home').classList.contains('on') && document.body.classList.contains('fullwidth-history'));
T('view choice persisted', window.localStorage.getItem('ml_view') === 'home');
window.switchNav('log', $('nav-log'));

// ===== LOG OVERLAY (Mission Control) =====
T('overlay markup present', !!$('logOverlay') && !!$('smartRoute') && !!$('catChips') && !!$('logDetails'));
T('form fields live inside overlay', $('logOverlay').contains($('tFromStreet')) && $('logOverlay').contains($('tMiles')) && $('logOverlay').contains($('stopsWrap')));
window.openLogOverlay();
T('overlay opens', $('logOverlay').style.display === 'flex');
T('category chips rendered', $('catChips').querySelectorAll('.cat-chip').length >= 6);
window.pickCat('Client Meeting');
T('chip click drives hidden select', $('tCat').value === 'Client Meeting');
T('deductible footer live', $('logDed').textContent.indexOf('$') === 0);
// smart route: seeded trips make suggestions
$('smartRoute').value = 'syracuse';
window.smartRouteInput();
T('smart field suggests routes', $('smartDrop').style.display === 'block' && $('smartDrop').querySelectorAll('.sd-row').length >= 1);
window.applySmartRoute(0);
T('picking a route prefills From', $('tFromStreet').value.length > 0);
T('picking a route prefills miles', parseFloat($('tMiles').value) > 0);
// Esc closes
document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
T('Esc closes overlay', $('logOverlay').style.display === 'none');
T('log canvas shows places map (no placeholder) when routeless', typeof window.showLogCanvas === 'function' && /if\(name==='log'\)setTimeout\(showLogCanvas/.test(html));
T('cmd-K wiring present', /metaKey\|\|e\.ctrlKey/.test(html) && html.indexOf("key==='k'") >= 0);
window.__clearF();

// ===== EDIT SAVED TRIP =====
{
  const et = window.__trips()[0];
  window.editTrip(et.id);
  T('editTrip opens overlay in edit mode', $('logOverlay').style.display === 'flex' && $('logOverlay').classList.contains('editing'));
  const cntE = window.__trips().length;
  $('tMiles').value = '77.7'; $('tPurpose').value = 'EDITED-BY-TEST';
  window.__addTrip();
  T('edit updates in place, no new row', window.__trips().length === cntE);
  T('edit persists new values', window.__trips()[0].miles === 77.7 && window.__trips()[0].purpose === 'EDITED-BY-TEST');
  T('edit closes overlay + clears mode', $('logOverlay').style.display === 'none' && !$('logOverlay').classList.contains('editing'));
  window.__clearF();
}

// ===== ANALYTICS V3: interactivity =====
window.__renderAnalytics();
T('bars are keyboard-focusable', $('aChart').innerHTML.indexOf('tabindex="0"') >= 0);
T('bars carry drill handler', $('aChart').innerHTML.indexOf('drillPeriod(') >= 0);
// The pace chart projects to year end only while there are months left to
// project into (`lastA<11`), which is deliberate: in December the running
// total already IS the year-end figure. These assertions used to run against
// the real clock, so they passed for eleven months and failed every December
// — a test that cries wolf one month a year teaches you to ignore red. Pin
// the clock and check both branches instead.
function atDate(iso, fn) {
  const Real = window.Date;
  const fixed = new Real(iso).getTime();
  function Fake(...a) { return a.length ? new Real(...a) : new Real(fixed); }
  Fake.prototype = Real.prototype;
  Fake.now = () => fixed;
  Fake.parse = Real.parse; Fake.UTC = Real.UTC;
  window.Date = Fake;
  try { return fn(); } finally { window.Date = Real; }
}
atDate('2026-06-15T12:00:00Z', () => {
  window.__renderAnalytics();
  T('mid-year, the pace chart draws a dashed projection', $('aCum').innerHTML.indexOf('stroke-dasharray') >= 0);
  T('mid-year, the projection is labelled ≈$', $('aCum').innerHTML.indexOf('≈$') >= 0);
  T('mid-year, the legend explains the dashed line', $('aCumLegend').innerHTML.indexOf('projected') >= 0);
});
atDate('2026-12-29T12:00:00Z', () => {
  window.__renderAnalytics();
  T('in December there is nothing left to project, so no dashed line',
    $('aCum').innerHTML.indexOf('stroke-dasharray') < 0);
  T('and no projected key in the legend', $('aCumLegend').innerHTML.indexOf('projected') < 0);
  T('but the year-to-date line is still drawn', $('aCum').innerHTML.indexOf('polyline') >= 0);
});
window.__renderAnalytics();
T('category rows show % share', $('aCats').innerHTML.indexOf('%') >= 0);
// Table-view twin toggles
window.toggleChartTable($('aChartTblBtn'), 'period');
T('period table renders', $('aChart').innerHTML.indexOf('<table') >= 0 && $('aChart').textContent.indexOf('Miles') >= 0);
T('toggle label flips to Chart', $('aChartTblBtn').textContent.indexOf('Chart') >= 0);
window.toggleChartTable($('aChartTblBtn'), 'period');
T('chart restored after re-toggle', $('aChart').innerHTML.indexOf('<svg') >= 0);
window.toggleChartTable($('aCumTblBtn'), 'pace');
T('pace table renders with months', $('aCum').innerHTML.indexOf('<table') >= 0 && $('aCum').textContent.indexOf('Jan') >= 0);
window.__renderAnalytics();
T('fresh render resets to charts', $('aCum').innerHTML.indexOf('<svg') >= 0 && $('aCumTblBtn').textContent.indexOf('Table') >= 0);
// Drill-down: bar click filters History by year+month
window.drillPeriod('2026-03');
T('drill switches to history view', document.querySelector('#view-hist').classList.contains('on'));
T('drill sets year filter', $('fYear').value === '2026');
T('drill sets month filter', $('fMonth').value === '03');
// The March seed trip goes to "101 Test Rd"; June's "456 Business Ave" must be filtered out
T('history filtered to the month', $('htable').innerHTML.indexOf('101 Test Rd') >= 0 && $('htable').innerHTML.indexOf('2026-06-10') < 0);
window.drillPeriod('2026');
T('year-level drill clears month', $('fMonth').value === '');
$('fYear').value = ''; $('fMonth').value = ''; window.__renderH();

// ===== RAIL RESIZE =====
T('rail resize handle present', !!$('railResize'));
window.applyRailWidth(60);
T('compact mode below 70px', $('railEl').classList.contains('rail-compact'));
window.applyRailWidth(180);
T('wide sidebar mode at 180px', $('railEl').classList.contains('rail-wide') && !$('railEl').classList.contains('rail-compact'));
T('width persisted', window.localStorage.getItem('ml_railw') === '180');
window.applyRailWidth(78);
T('stacked default restored', !$('railEl').classList.contains('rail-wide'));

// ===== MISSION CONTROL 3: ledger + analytics + settings =====
window.__renderH();
T('ledger month headers render', $('htable').querySelectorAll('.month-row').length >= 1);
T('month header carries subtotal', $('htable').querySelector('.month-row').textContent.indexOf('mi') >= 0);
T('rows carry relog button', $('htable').innerHTML.indexOf('relogTrip(') >= 0);
T('totals line beside filters', $('hTotals').textContent.indexOf('trips') >= 0 && $('hTotals').textContent.indexOf('$') >= 0);
window.__renderAnalytics();
T('monthly stacked panel renders', $('aStack').querySelectorAll('.stack-col').length === 12);
T('stack uses viz series vars', $('aStack').innerHTML.indexOf('var(--viz-biz)') >= 0 && $('aStack').innerHTML.indexOf('var(--viz-per)') >= 0);
T('top routes render', $('aEnhanced').querySelectorAll('.dest-row').length >= 1 && $('aEnhanced').textContent.indexOf('×') >= 0);
T('settings hero cards present', !!$('shRate') && !!$('shVehicle'));
window.renderSetHero();
T('rate card populated', $('shRate').textContent.indexOf('$') === 0);
atDate('2026-03-15T12:00:00', () => { window.renderSetHero(); T('in March the card says $0.725', $('shRate').textContent === '$0.725/mi' && /Jan to Jun 2026/.test($('shRateSub').textContent), $('shRate').textContent + ' ' + $('shRateSub').textContent); });
atDate('2026-09-15T12:00:00', () => { window.renderSetHero(); T('in September it says $0.76', $('shRate').textContent === '$0.76/mi' && /Jul to Dec 2026/.test($('shRateSub').textContent), $('shRate').textContent + ' ' + $('shRateSub').textContent); });
T('Settings has a field for each half of 2026, and 2027', !!$('r2026') && !!$('r2026b') && !!$('r2027'));
window.renderSetHero();
T('sign out moved to settings foot', document.querySelector('.set-foot .signout-red') !== null);

// ===== BATCH TRIP ENTRY (multi-stop · round trip · repeat dates) =====
// Async because batch addTrip awaits per-leg routing (falls back instantly
// here — googleReady is false in jsdom, so entered miles are split).
(async () => {
  const fillBase = () => {
    $('tFromStreet').value = '1113 S 4090 W'; $('tFromCity').value = 'Syracuse'; $('tFromState').value = 'UT';
    $('tToStreet').value = '456 Business Ave'; $('tToCity').value = 'Lehi'; $('tToState').value = 'UT';
    $('tPurpose').value = 'client run'; $('tCat').selectedIndex = 0; $('tDate').value = '2026-06-11';
  };
  T('addStop exposed', typeof window.addStop === 'function');
  T('batch controls in markup', !!$('stopsWrap') && !!$('tRound') && !!$('xtraDates') && !!$('batchSummary'));

  // Round trip: ONE line item with out-and-back miles
  let n0 = window.__trips().length;
  fillBase(); $('tMiles').value = '10'; $('tRound').checked = true;
  await window.__addTrip();
  T('round trip logs ONE trip', window.__trips().length === n0 + 1);
  let rt = window.__trips()[window.__trips().length - 1];
  T('round trip doubles miles', rt.miles === 20);
  T('round trip marked in purpose', rt.purpose.indexOf('(round trip)') >= 0);
  T('round toggle cleared after save', $('tRound').checked === false);

  // Multi-stop: From→To→Stop = 2 legs; entered 12 mi splits 6/6
  n0 = window.__trips().length;
  fillBase(); $('tMiles').value = '12';
  window.addStop();
  const sb = document.querySelector('#stopsWrap .stop-block');
  sb.querySelector('.s-street').value = '90 S Main St'; sb.querySelector('.s-city').value = 'Farmington'; sb.querySelector('.s-state').value = 'UT';
  await window.__addTrip();
  T('multi-stop logs one trip per leg', window.__trips().length === n0 + 2);
  let legs = window.__trips().slice(-2);
  T('legs chain through the stop', legs[0].to === legs[1].from && legs[1].to.indexOf('90 S Main St') >= 0);
  T('entered miles split across legs', legs[0].miles === 6 && legs[1].miles === 6);
  T('stops cleared after save', document.querySelectorAll('#stopsWrap .stop-block').length === 0);

  // Repeat dates: same trip on 2 dates → 2 trips
  n0 = window.__trips().length;
  fillBase(); $('tMiles').value = '8';
  window.addExtraDate();
  document.querySelector('#xtraDates .xdate').value = '2026-06-12';
  await window.__addTrip();
  T('repeat-date logs per date', window.__trips().length === n0 + 2);
  let dd = window.__trips().slice(-2);
  T('dates differ across copies', dd[0].date === '2026-06-11' && dd[1].date === '2026-06-12');
  T('extra dates cleared after save', document.querySelectorAll('#xtraDates .xdate').length === 0);

  // Round trip + repeat dates, NO stops: N dates → N rows, each with doubled miles
  n0 = window.__trips().length;
  fillBase(); $('tMiles').value = '81.2'; $('tRound').checked = true;
  window.addExtraDate(); window.addExtraDate();
  const xs = document.querySelectorAll('#xtraDates .xdate');
  xs[0].value = '2026-06-12'; xs[1].value = '2026-06-13';
  await window.__addTrip();
  T('repeat+round: exactly one row per date', window.__trips().length === n0 + 3);
  const three = window.__trips().slice(-3);
  T('repeat+round: each row has round miles', three.every(t => t.miles === 162.4));
  T('repeat+round: each row tagged', three.every(t => t.purpose.indexOf('(round trip)') >= 0));
  T('repeat+round: three distinct dates', new Set(three.map(t=>t.date)).size === 3);

  // Duplicate guard: same route + same date prompts; declining blocks the save
  n0 = window.__trips().length;
  fillBase(); $('tMiles').value = '81.2'; $('tRound').checked = true;
  window.addExtraDate(); document.querySelector('#xtraDates .xdate').value = '2026-06-12';
  const _conf = window.confirm; let asked = false;
  window.confirm = () => { asked = true; return false; };
  await window.__addTrip();
  T('duplicate batch prompts', asked);
  T('declining keeps history clean', window.__trips().length === n0);
  window.confirm = _conf;
  window.__clearF();

  // Composed: 1 stop + round trip + 2 dates = 3 legs × 2 dates = 6 trips
  n0 = window.__trips().length;
  fillBase(); $('tMiles').value = '12'; $('tRound').checked = true;
  window.addStop();
  const sb2 = document.querySelector('#stopsWrap .stop-block');
  sb2.querySelector('.s-street').value = '210 Commerce Dr'; sb2.querySelector('.s-city').value = 'Ogden'; sb2.querySelector('.s-state').value = 'UT';
  window.addExtraDate();
  document.querySelector('#xtraDates .xdate').value = '2026-06-13';
  await window.__addTrip();
  // 2 outbound legs × 2 dates = 4 rows; return folds into each date's last leg
  T('composed batch logs legs × dates (no return rows)', window.__trips().length === n0 + 4);
  const four = window.__trips().slice(-4);
  T('return miles folded into last leg', four[1].miles > four[0].miles && four[1].purpose.indexOf('(round trip)') >= 0);

  // ===== LIVE MAP PREVIEW (every logged trip shows on the map) =====
  window.__clearF();
  T('no preview until both ends are known', window.__logEndpoints() === null);
  $('tFromStreet').value = '1113 S 4090 W'; $('tFromCity').value = 'Syracuse';
  T('half an address is still not enough', window.__logEndpoints() === null);
  $('tToStreet').value = '456 Business Ave'; $('tToCity').value = 'Lehi';
  const eps = window.__logEndpoints();
  T('both ends filled -> a pair to draw', !!eps && /Syracuse/.test(eps.from) && /Lehi/.test(eps.to));
  T('preview handler is exposed for the inputs', typeof window.previewLogRoute === 'function');
  T('address inputs drive the preview', (html.match(/previewLogRoute\(\)/g) || []).length >= 6);
  T('a drawn route survives a theme rebuild', html.indexOf('const keepTrip=gShownTrip;') >= 0);
  window.__clearF();

  // ===== ADDRESS SUGGESTIONS =====
  T('both street fields have a suggestion list', !!$('acFrom') && !!$('acTo'));
  T('street fields ask for suggestions as you type', /addrSuggest\('from'\)/.test(html) && /addrSuggest\('to'\)/.test(html));
  T('suggestion keyboard + blur handlers wired', /addrSuggestKey\(event,'to'\)/.test(html) && /addrSuggestBlur\('to'\)/.test(html));
  T('suggestion handlers exposed on window', typeof window.addrSuggest === 'function' && typeof window.acPick === 'function');
  T('saved routes are offered without Places', typeof window.savedAddrMatches === 'function');
  // previously driven addresses match on a fragment
  window.__trips().push({ id: 88001, date: '2026-06-01', miles: 5, from: '1113 S 4090 W, Syracuse, UT', to: '77 Suggestion Way, Ogden, UT', purpose: 'x', category: 'Client Meeting' });
  const sm = window.savedAddrMatches('suggestion');
  T('saved-route suggestions match a fragment', sm.length === 1 && sm[0].city === 'Ogden' && sm[0].state === 'UT');
  T('saved-route suggestions are marked as saved', sm[0].saved === true);
  T('short input yields nothing to show', window.savedAddrMatches('zzzznope').length === 0);

  // ===== DUPLICATE MODAL: NO HTML ATTRIBUTE INJECTION =====
  // The group key is built from user-controlled address text and was written
  // into a double-quoted onclick with JSON.stringify — a JavaScript escaper, not
  // an HTML one. The quote it emits closes the attribute, so an address could
  // inject its own event handler. Addresses can arrive from an imported CSV.
  {
    const keep = window.__trips().splice(0, window.__trips().length);
    const evil = 'X" onmouseover=alert(1) z=';
    [901, 902].forEach(id => window.__trips().push({
      id, date: '2026-08-12', miles: 10, from: evil, to: 'B Ave, Lehi, UT',
      purpose: 'p', category: 'Client Meeting'
    }));
    window.openDupReview();
    const btn = $('dupBody').querySelector('.map-btn');
    T('the duplicate modal renders its group button', !!btn);
    const attrs = btn ? Array.from(btn.attributes).map(a => a.name) : [];
    T('no event handler is injected by an address', !attrs.some(n => /^on/.test(n) && n !== 'onclick'), attrs.join(','));
    T('the group button keeps exactly its own attributes', attrs.filter(n => n !== 'class' && n !== 'onclick' && n !== 'data-i').length === 0, attrs.join(','));
    T('the group button handler is not truncated', /\)\s*$/.test((btn && btn.getAttribute('onclick')) || ''), (btn && btn.getAttribute('onclick')) || '');
    T('the address still renders as visible text', $('dupBody').textContent.indexOf('X" onmouseover') >= 0);
    // the key is fine as attribute *data* — what matters is that it never
    // becomes new attributes on the element
    const ck = $('dupBody').querySelector('.dup-ck');
    const ckAttrs = ck ? Array.from(ck.attributes).map(a => a.name) : [];
    T('checkbox gains no injected attributes', !ckAttrs.some(n => /^on/.test(n) && n !== 'onchange'), ckAttrs.join(','));
    window.closeDupReview();
    window.__trips().splice(0, window.__trips().length);
    keep.forEach(t => window.__trips().push(t));
  }

  // ===== FIRST TRIP GETS A REAL MOMENT =====
  {
    const before = window.__trips().splice(0, window.__trips().length);
    ['tFromStreet','tFromCity','tFromState','tToStreet','tToCity','tToState'].forEach(id => { $(id).value = 'x'; });
    $('tFromStreet').value = '1 A St'; $('tFromCity').value = 'Syracuse'; $('tFromState').value = 'UT';
    $('tToStreet').value = '2 B Ave'; $('tToCity').value = 'Lehi'; $('tToState').value = 'UT';
    $('tMiles').value = '100'; $('tDate').value = '2026-06-10'; $('tPurpose').value = 'first';
    $('tCat').selectedIndex = 0;
    await window.__addTrip();
    T('the first trip is announced with what it is worth', /First trip logged/.test($('toast').textContent) && /\$/.test($('toast').textContent), $('toast').textContent);
    $('tFromStreet').value = '1 A St'; $('tFromCity').value = 'Syracuse'; $('tFromState').value = 'UT';
    $('tToStreet').value = '3 C Rd'; $('tToCity').value = 'Provo'; $('tToState').value = 'UT';
    $('tMiles').value = '50'; $('tDate').value = '2026-06-11'; $('tPurpose').value = 'second';
    await window.__addTrip();
    T('later trips get the plain confirmation', !/First trip/.test($('toast').textContent), $('toast').textContent);
    window.__trips().splice(0, window.__trips().length);
    before.forEach(t => window.__trips().push(t));
  }

  // ===== FIRST-RUN HOME =====
  const savedTrips = window.__trips().slice();
  window.__trips().length = 0;
  window.renderHome();
  const startHtml = $('hStats').innerHTML;
  T('an empty ledger shows the welcome card, not four zeroes', /Welcome to Milo/.test(startHtml) && !/Miles this year/.test(startHtml));
  T('three setup steps are offered', document.querySelectorAll('#hStats .start-step').length === 3);
  T('the first step is logging a trip', /Log your first trip/.test(startHtml));
  T('steps report progress', !!document.querySelector('#hStats .start-count'));
  T('first-run steps are computed from real state', window.firstRunSteps()[0].done === false);
  savedTrips.forEach(t => window.__trips().push(t));
  window.renderHome();
  T('with trips, the stat cards come back', /Miles this year/.test($('hStats').innerHTML) && !/Welcome to Milo/.test($('hStats').innerHTML));
  T('logging a trip ticks the first step', window.firstRunSteps()[0].done === true);
  T('body carries no-trips only while the ledger is empty', !document.body.classList.contains('no-trips'));
  const keep = window.__trips().splice(0, window.__trips().length);
  window.renderHome();
  T('empty ledger flags the body for the compact map', document.body.classList.contains('no-trips'));
  keep.forEach(t => window.__trips().push(t)); window.renderHome();

  // ── LAUNCH READINESS: what a stranger and a link preview see ──────────
  // The referral link is the growth mechanism, and a link pasted into a text
  // or a group chat used to show a bare URL with no name, icon or description.
  const meta = (sel) => { const m = document.querySelector(sel); return m ? (m.getAttribute('content') || '') : ''; };
  const root = path.join(__dirname, '..');
  const fileAt = (url) => path.join(root, String(url).replace('https://jordoncissna.github.io/mileage-tracker/', ''));

  T('the title names the product, not a category', /milo/i.test(document.title) && document.title.length > 12, document.title);
  T('there is a meta description', meta('meta[name="description"]').length > 60, String(meta('meta[name="description"]').length));
  T('the description says what it does, not what it is built with',
    /(audit|tax|mileage)/i.test(meta('meta[name="description"]')));
  T('a canonical URL is declared', !!document.querySelector('link[rel="canonical"]'),
    (document.querySelector('link[rel="canonical"]') || {}).href);

  ['og:title', 'og:description', 'og:url', 'og:image', 'og:type', 'og:site_name'].forEach(prop => {
    T('social preview declares ' + prop, meta('meta[property="' + prop + '"]').length > 0);
  });
  T('the social image is a real file in the repo', fs.existsSync(fileAt(meta('meta[property="og:image"]'))),
    meta('meta[property="og:image"]'));
  T('the social image is declared 1200x630', meta('meta[property="og:image:width"]') === '1200' &&
    meta('meta[property="og:image:height"]') === '630');
  T('the social image has alt text', meta('meta[property="og:image:alt"]').length > 10);
  T('a large Twitter card is declared', meta('meta[name="twitter:card"]') === 'summary_large_image');

  // the signed-out screen is the landing page: it has to say what Milo does
  const tagline = (document.querySelector('.auth-tagline') || {}).textContent || '';
  const points = [].slice.call(document.querySelectorAll('.auth-points li')).map(li => li.textContent);
  T('the signed-out screen makes a claim, not a category label',
    tagline.length > 12 && !/^mileage tracking app$/i.test(tagline.trim()), tagline);
  T('the signed-out screen lists what you get', points.length >= 3, 'points=' + points.length);
  T('it names the substantiation rule it is built around', points.join(' ').indexOf('274(d)') >= 0);
  T('it repeats that export and the report are free', /free/i.test(points.join(' ')));

  // Terms: required before taking a payment, and the two clauses that matter
  const termsPath = path.join(root, 'terms.html');
  T('a terms page exists', fs.existsSync(termsPath));
  const terms = fs.existsSync(termsPath) ? fs.readFileSync(termsPath, 'utf8') : '';
  T('terms disclaim tax advice', /not tax, legal or accounting advice/i.test(terms));
  T('terms keep export and the tax report free', /permanently free/i.test(terms) && /tax report/i.test(terms));
  T('terms name the operating company', /Ridgeline Management Group LLC/.test(terms));
  T('terms limit liability', /limitation of liability/i.test(terms));
  // Users are outside Utah, and outside the US. Two things the documents must say.
  T('terms say Milo follows US federal tax rules',
    /built for United States federal tax rules/i.test(terms));
  T('terms warn that filing outside the US will not match',
    /outside the United States/i.test(terms) && /will not\s+match your tax authority/i.test(terms.replace(/\s+/g,' ')));
  T('Utah law is still the governing law', /laws of the State of Utah/i.test(terms));
  T('but mandatory local consumer rights are preserved',
    /cannot be waived/i.test(terms) && /European Union/i.test(terms) && /United Kingdom/i.test(terms));
  T('a conflicting clause drops out rather than voiding the terms',
    /that provision does not apply to you, and the rest of these terms/i.test(terms.replace(/\s+/g,' ')));

  // the report is the artifact that leaves the app, so it has to say whose rules it follows
  const rptHtml = window.buildTaxReportHTML ? window.buildTaxReportHTML(2026) : '';
  T('the tax report names United States federal rules', /United States federal/.test(rptHtml));
  T('the tax report warns non-US filers', /outside the United States/.test(rptHtml));
  T('the tax report still says it is not tax advice', /not tax advice/.test(rptHtml));
  T('Settings says which country the rates are for',
    /built for <strong>United States federal<\/strong> mileage rules/.test(html));
  T('the app links to the terms', html.indexOf('href="terms.html"') >= 0);
  T('the privacy policy links to the terms',
    fs.readFileSync(path.join(root, 'privacy.html'), 'utf8').indexOf('terms.html') >= 0);

  // ── ACCESSIBILITY (#8, #17) ───────────────────────────────────────────
  // Four logo images carried no alt at all. They sit beside the word MILO, so
  // the right fix is alt="" — skipped — not a repeated announcement.
  const imgs = [].slice.call(document.querySelectorAll('img'));
  T('every image has an alt attribute', imgs.every(i => i.getAttribute('alt') !== null),
    imgs.filter(i => i.getAttribute('alt') === null).length + ' without');
  // counted in the source, not the DOM: one of the four is inside a template
  // string that only exists once History renders empty
  T('the decorative logos are skipped rather than announced',
    (html.match(/alt=""/g) || []).length >= 4, String((html.match(/alt=""/g) || []).length));
  T('no image in the rendered app is missing alt', imgs.every(i => i.getAttribute('alt') !== null));

  // keyboard focus had no author style at all, so it fell back to the UA's 1px ring
  T('there is a designed focus-visible style', /:focus-visible\{outline:2px solid var\(--accent\)/.test(html));
  T('the nav rail gets a focus ring of its own', /\.np:focus-visible/.test(html));
  T('the focus ring is drawn twice over, so a transition or outline quirk cannot hide it',
    /\.np:focus-visible[\s\S]{0,400}box-shadow:0 0 0 2px/.test(html));

  // controls a screen reader reaches must have names
  ['fYear', 'fMonth', 'fSort', 'fCat', 'aPeriod', 'aYear', 'r2026', 'r2023', 'smartRoute', 'tMiles'].forEach(id => {
    const el = document.getElementById(id);
    T('control ' + id + ' has an accessible name',
      !!el && !!(el.getAttribute('aria-label') || (el.id && document.querySelector('label[for="' + el.id + '"]'))));
  });

  // each view needs a heading so the app can be navigated by structure
  ['view-home', 'view-hist', 'view-analytics', 'view-set'].forEach(v => {
    const el = document.getElementById(v);
    T(v + ' has a heading', !!el && !!el.querySelector('h1'));
  });
  T('those headings are for screen readers, not the eye', /\.sr-only\{position:absolute/.test(html));

  // muted text failed WCAG AA at 3.01:1 in light mode
  T('light-mode muted text is no longer the old failing grey', html.indexOf('--text3:#8896a8') < 0);

  // ── the rest of the launch checklist ──────────────────────────────────
  // ── PAGE WEIGHT ───────────────────────────────────────────────────────
  // The same 1024px logo was inlined four times: 225 KB, 37% of the file, for
  // an image never displayed above 60px.
  T('no image is inlined as a data URI in the markup',
    (html.match(/src="data:image\/[a-z]+;base64/g) || []).length === 0,
    String((html.match(/src="data:image\/[a-z]+;base64/g) || []).length) + ' remaining');
  T('the logo is a file the browser can cache', html.indexOf('assets/milo-mark.jpg') >= 0);
  T('that file exists', fs.existsSync(path.join(root, 'assets', 'milo-mark.jpg')));
  T('index.html is under 450 KB', fs.statSync(path.join(root, 'index.html')).size < 450 * 1024,
    Math.round(fs.statSync(path.join(root, 'index.html')).size / 1024) + ' KB');
  T('the size checks are reading real files', fs.statSync(path.join(root, 'index.html')).size > 1000);
  // sized through a helper: statSync on a missing file throws, which would abort
  // the suite and hide every check after it — that reads as "fewer failures"
  const sizeOf = (f) => { try { return fs.statSync(path.join(root, f)).size; } catch (e) { return -1; } };
  T('the logo is small enough to be worth caching',
    sizeOf('assets/milo-mark.jpg') > 0 && sizeOf('assets/milo-mark.jpg') < 20 * 1024,
    Math.round(sizeOf('assets/milo-mark.jpg') / 1024) + ' KB');
  T('the offline shell pre-caches the logo',
    fs.readFileSync(path.join(root, 'sw.js'), 'utf8').indexOf('assets/milo-mark.jpg') >= 0);
  // every local asset the markup points at must actually be on disk
  T('every same-origin asset referenced by the app exists', (() => {
    const refs = (html.match(/(?:src|href)="([^"h#][^":']*?)"/g) || [])
      .map(m => m.replace(/^(?:src|href)="/, '').replace(/"$/, ''))
      .filter(f => !/^(data:|mailto:|https?:)/.test(f) && f.indexOf("'+") < 0);
    const missing = refs.filter(f => !fs.existsSync(path.join(root, f.replace(/#.*$/, '').replace(/\/$/, '') || 'index.html')));
    return missing.length === 0 || JSON.stringify(missing);
  })() === true, JSON.stringify((html.match(/(?:src|href)="([^"h#][^":']*?)"/g) || [])
      .map(m => m.replace(/^(?:src|href)="/, '').replace(/"$/, ''))
      .filter(f => !/^(data:|mailto:|https?:)/.test(f) && f.indexOf("'+") < 0)
      .filter(f => !fs.existsSync(path.join(root, f.replace(/#.*$/, '').replace(/\/$/, '') || 'index.html')))));

  T('there is an FAQ', fs.existsSync(path.join(root, 'faq.html')));
  const faq = fs.existsSync(path.join(root, 'faq.html')) ? fs.readFileSync(path.join(root, 'faq.html'), 'utf8') : '';
  T('the FAQ answers the automatic-tracking question honestly',
    /Does Milo track my drives automatically/i.test(faq) && /<strong>No\.<\/strong>/.test(faq));
  T('the FAQ says export and the report stay free', /free forever/i.test(faq));
  T('the FAQ is reachable from the policy pages',
    fs.readFileSync(path.join(root, 'terms.html'), 'utf8').indexOf('faq.html') >= 0);

  T('robots.txt exists', fs.existsSync(path.join(root, 'robots.txt')));
  const robots = fs.existsSync(path.join(root, 'robots.txt')) ? fs.readFileSync(path.join(root, 'robots.txt'), 'utf8') : '';
  T('robots.txt points at the sitemap', /Sitemap:\s*https:\/\//.test(robots));
  T('sitemap.xml exists', fs.existsSync(path.join(root, 'sitemap.xml')));
  const siteMapXml = fs.existsSync(path.join(root, 'sitemap.xml')) ? fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8') : '';
  ['faq.html', 'privacy.html', 'terms.html'].forEach(pg => {
    T('sitemap lists ' + pg, siteMapXml.indexOf(pg) >= 0);
  });
  T('every page in the sitemap exists on disk',
    (siteMapXml.match(/<loc>[^<]+<\/loc>/g) || []).every(l => {
      const f = l.replace(/<\/?loc>/g, '').replace('https://jordoncissna.github.io/mileage-tracker/', '') || 'index.html';
      return fs.existsSync(path.join(root, f));
    }));

  // GDPR: where the data physically lives has to be stated
  const priv = fs.readFileSync(path.join(root, 'privacy.html'), 'utf8');
  // The region is a factual claim in a legal document: it must match the
  // Supabase project's actual region, which is us-east-1 (Northern Virginia).
  // It said "US West" until 2026-10 — wrong, and the kind of wrong a regulator
  // reads as carelessness about where personal data lives.
  T('the privacy policy says where data is stored',
    /United States \(US East, Northern Virginia\)/.test(priv));
  T('and it does not still claim the old, wrong region', !/US West/.test(priv));
  // erasure has to be self-serve, not an email to the founder
  T('the privacy policy points at the in-app deletion', /Settings . Delete my account/.test(priv));
  T('the privacy policy no longer says to email for deletion',
    !/contact us at the address below/i.test(priv.split('delete your entire account')[1] || ''));
  T('the FAQ explains how to delete an account', /How do I delete my account/i.test(faq));
  T('Settings offers account deletion', /onclick="deleteAccount\(\)"/.test(html));
  T('the deletion migration ships with the repo',
    fs.existsSync(path.join(root, 'supabase', 'delete_account.sql')));
  const daSql = fs.existsSync(path.join(root, 'supabase', 'delete_account.sql'))
    ? fs.readFileSync(path.join(root, 'supabase', 'delete_account.sql'), 'utf8') : '';
  T('the deletion function takes no arguments, so it can only act on the caller',
    /create or replace function public\.delete_own_account\(\)/.test(daSql));
  T('it derives the account from auth.uid(), not from input', /auth\.uid\(\)/.test(daSql));
  T('it pins search_path, which SECURITY DEFINER requires', /set search_path/.test(daSql));
  T('it is not callable anonymously',
    /revoke all on function public\.delete_own_account\(\) from anon/.test(daSql) &&
    /grant execute on function public\.delete_own_account\(\) to authenticated/.test(daSql));
  T('it removes the trips explicitly rather than trusting a cascade',
    /delete from public\.trips where user_id = uid/.test(daSql));
  T('and that using Milo from abroad transfers data there', /transferred to and stored in the United States/.test(priv));


  // ===== RESIZABLE HISTORY COLUMNS =====
  // The owner could not read a full address: the Route column truncates and the
  // only divider was a 9px invisible sliver with no data-col and no tab stop.
  const cw = window.__colw;
  T('the column-resize functions are reachable under their documented names', !!cw);
  if (cw) {
    const rootStyle = document.documentElement.style;
    const varOf = c => rootStyle.getPropertyValue('--cw-' + c);

    T('Route and Purpose are the resizable columns',
      Object.keys(cw.defaults).sort().join(',') === 'purpose,route');

    cw.apply('route', 5);
    T('a column cannot be dragged narrower than its minimum', varOf('route') === cw.MIN + 'px');
    cw.apply('route', 99999);
    T('a column cannot be dragged wider than its maximum', varOf('route') === cw.MAX + 'px');
    cw.apply('route', 412.6);
    T('a width is stored as whole pixels', varOf('route') === '413px');
    T('storedColWidth reads back exactly what was applied', cw.stored('route') === 413);

    // A handle on a column that has no width var must not invent one.
    const beforeMiles = rootStyle.getPropertyValue('--cw-miles');
    cw.apply('miles', 300);
    T('an unknown column is ignored rather than given a width',
      rootStyle.getPropertyValue('--cw-miles') === beforeMiles);

    // Untouched columns must stay content-sized, or every ledger suddenly
    // gets a 240px Purpose column whether or not it needs one.
    // NB: `store` above is decorative — window.localStorage is a getter-only
    // accessor in jsdom, so that assignment silently did nothing and the app
    // has always written to jsdom's own storage. Read it from there.
    const LS = window.localStorage;
    rootStyle.removeProperty('--cw-purpose');
    cw.save();
    let saved = JSON.parse(LS.getItem(cw.KEY) || '{}');
    T('saving records the column that was dragged', saved.route === 413);
    T('saving leaves an untouched column out entirely', !('purpose' in saved));

    // Anyone who had dragged Route before this change keeps their width.
    rootStyle.removeProperty('--cw-route');
    LS.removeItem(cw.KEY);
    LS.setItem('ml3_routew', '333');
    cw.load();
    T('a Route width saved by the previous version still applies', cw.stored('route') === 333);

    // And a stored pair round-trips.
    cw.apply('route', 260); cw.apply('purpose', 300); cw.save();
    rootStyle.removeProperty('--cw-route'); rootStyle.removeProperty('--cw-purpose');
    cw.load();
    T('both widths come back after a reload', cw.stored('route') === 260 && cw.stored('purpose') === 300);

    // A corrupt value must not wedge the table at 0px wide.
    LS.setItem(cw.KEY, '{"route":"banana"}');
    LS.removeItem('ml3_routew');
    rootStyle.removeProperty('--cw-route');
    cw.load();
    T('a corrupt stored width is ignored, not applied', cw.stored('route') === 0);
    LS.setItem(cw.KEY, 'not json at all');
    rootStyle.removeProperty('--cw-route');
    let threw = false;
    try { cw.load(); } catch (e) { threw = true; }
    T('unreadable storage does not throw on load', !threw);
    LS.removeItem(cw.KEY); LS.removeItem('ml3_routew');
    rootStyle.removeProperty('--cw-route'); rootStyle.removeProperty('--cw-purpose');
  }

  // The rendered table is where the handles have to actually be.
  window.__renderH();
  const htable = $('htable');
  const grips = [].slice.call(htable.querySelectorAll('th .col-resizer'));
  T('History renders a divider on each resizable column',
    grips.map(g => g.getAttribute('data-col')).join(',') === 'route,purpose');
  T('a divider is reachable by keyboard', grips.length > 0 && grips.every(g => g.getAttribute('tabindex') === '0'));
  T('a divider announces itself as a separator',
    grips.length > 0 && grips.every(g => g.getAttribute('role') === 'separator' &&
      (g.getAttribute('aria-label') || '').length > 10));
  T('grabbing a divider does not sort the column underneath it',
    grips.length > 0 && grips.every(g => /stopPropagation/.test(g.getAttribute('onclick') || '')));
  T('a divider offers double-click to fit',
    grips.length > 0 && grips.every(g => /fitCol\(/.test(g.getAttribute('ondblclick') || '')));
  T('a divider handles keys as well as the pointer',
    grips.length > 0 && grips.every(g => /colResizeKey\(/.test(g.getAttribute('onkeydown') || '') &&
      /startColResize\(/.test(g.getAttribute('onpointerdown') || '')));
  T('the resize handlers are exposed on window for the inline attributes',
    typeof window.startColResize === 'function' && typeof window.colResizeKey === 'function' &&
    typeof window.fitCol === 'function');
  T('Purpose clamps on a block inside the cell, which is the only place it works',
    htable.querySelectorAll('td .cell-purpose').length === htable.querySelectorAll('td .route-cell').length &&
    htable.querySelectorAll('td .route-cell').length > 0);
  T('a truncated Route still shows in full on hover',
    [].slice.call(htable.querySelectorAll('td .route-cell')).every(c => c.hasAttribute('title')));
  T('a truncated Purpose still shows in full on hover',
    [].slice.call(htable.querySelectorAll('td .cell-purpose')).every(c => c.hasAttribute('title')));

  // ===== NO MISSING ASSETS ON THE SIGN-IN SCREEN =====
  // Naming a file that isn't there costs every visitor a 404 on the first
  // screen they see, and CSS has no way to say "only if it exists".
  const cssNoComments = html.replace(/\/\*[\s\S]*?\*\//g, '');
  const urlRefs = (cssNoComments.match(/url\(\s*['"]?(assets\/[^'")]+)/g) || [])
    .map(m => m.replace(/^url\(\s*['"]?/, ''));
  const imgRefs = (cssNoComments.match(/(?:src|href)=["'](assets\/[^"']+)["']/g) || [])
    .map(m => m.replace(/^(?:src|href)=["']/, '').replace(/["']$/, ''));
  const missing = urlRefs.concat(imgRefs).filter((v, i, a) => a.indexOf(v) === i)
    .filter(f => !fs.existsSync(path.join(root, f)));
  T('index.html references no asset file that is not in the repo' +
    (missing.length ? ' (missing: ' + missing.join(', ') + ')' : ''), missing.length === 0);
  T('the optional login background is documented where the file would go',
    /login-bg\.jpg/.test(fs.readFileSync(path.join(root, 'assets', 'README.md'), 'utf8')));

  // ===== LEAVING THE LOG WINDOW BY THE NAV =====
  // On a phone the bottom nav sits at z-index 998, above the log overlay's 200
  // — deliberately, since the overlay reserves 86px of bottom padding for it.
  // So a tap on History while logging navigates underneath a window that never
  // closes, and the ledger is unreachable behind it.
  T('the app exposes the log window controls', typeof window.openLogOverlay === 'function' &&
    typeof window.switchNav === 'function');
  if (typeof window.openLogOverlay === 'function' && typeof window.switchNav === 'function') {
    const ov = $('logOverlay');
    window.openLogOverlay();
    T('the log window opens', ov && ov.style.display !== 'none');
    window.switchNav('hist', $('nav-hist'));
    T('switching views closes the log window instead of leaving it on top',
      ov && ov.style.display === 'none');
    T('and the view behind it really did change', $('view-hist').classList.contains('on'));

    // Leaving must not throw away what was typed — the draft is still in the
    // inputs when the window is reopened.
    window.openLogOverlay();
    $('tPurpose').value = 'Half-written purpose';
    window.switchNav('home', $('nav-home'));
    T('leaving mid-entry does not wipe the draft', $('tPurpose').value === 'Half-written purpose');
    window.openLogOverlay();
    T('reopening shows the draft again', $('tPurpose').value === 'Half-written purpose');
    window.switchNav('hist', $('nav-hist'));
    $('tPurpose').value = '';
  }

  // ===== THE LEGAL PAGES HAVE TO BE REACHABLE FROM THE APP =====
  // terms.html §1 says creating an account is agreement to the Terms. That
  // claim is only honest if the Terms are (a) stated at signup and (b) still
  // findable afterwards. Settings linked the Privacy Policy alone, so the one
  // document users were told they accepted was unreachable once signed in.
  const legal = $('authLegal');
  T('signup states that creating an account accepts the Terms', !!legal &&
    /creating an account you agree/i.test(legal.textContent));
  T('and that statement links both documents', !!legal &&
    !!legal.querySelector('a[href="terms.html"]') && !!legal.querySelector('a[href="privacy.html"]'));
  T('it is hidden while signing in, so only new accounts see it',
    !!legal && legal.style.display === 'none');

  const setView = $('view-set');
  T('Settings links the Privacy Policy', !!setView && !!setView.querySelector('a[href="privacy.html"]'));
  T('Settings links the Terms, not just the Privacy Policy',
    !!setView && !!setView.querySelector('a[href="terms.html"]'));
  T('Settings links the FAQ', !!setView && !!setView.querySelector('a[href="faq.html"]'));

  // Every legal link must open a file that exists, or it is worse than absent.
  const legalHrefs = [].slice.call(document.querySelectorAll('a[href$=".html"]'))
    .map(a => a.getAttribute('href'))
    .filter(h => /^(privacy|terms|faq)\.html$/.test(h))
    .filter((v, i, a) => a.indexOf(v) === i);
  T('the app links all three legal pages' + ' (' + legalHrefs.sort().join(', ') + ')',
    legalHrefs.length === 3);
  T('every legal page the app links actually exists',
    legalHrefs.every(h => fs.existsSync(path.join(root, h))));
  // They open in a new tab, so a half-written trip is not lost to a back button.
  T('legal links open in a new tab without leaking the opener',
    [].slice.call(document.querySelectorAll('a[href="terms.html"], a[href="privacy.html"], a[href="faq.html"]'))
      .every(a => a.getAttribute('target') === '_blank' && /noopener/.test(a.getAttribute('rel') || '')));

  // ===== DEEP LINK FROM THE PHONE (CarPlay / Shortcuts) =====
  // The web cannot detect a drive — iOS suspends the page when backgrounded —
  // so a Shortcut hands one over in the URL. The link must fill the form and
  // NEVER save, or a link someone sends you could write your tax records.
  const lk = window.__link;
  T('the deep-link functions are reachable under their documented names', !!lk);
  if (lk) {
    // Shortcuts hands over a flat address with a ZIP and a country on the end.
    let a = lk.split('2500 S State St, Salt Lake City, UT 84115, United States');
    T('a Shortcuts address splits into street, city and state',
      a.street === '2500 S State St' && a.city === 'Salt Lake City' && a.state === 'UT');
    T('the ZIP is not left stuck to the state', a.state === 'UT');
    a = lk.split('1113 S 4090 W, Syracuse, UT');
    T('an address without a ZIP or country still splits', a.street === '1113 S 4090 W' && a.city === 'Syracuse' && a.state === 'UT');
    a = lk.split('');
    T('an empty address yields empty fields, not undefined', a.street === '' && a.city === '' && a.state === '');
    a = lk.split('Somewhere');
    T('a one-part address does not invent a city or state', a.street === 'Somewhere' && a.city === '' && a.state === '');

    T('a real date is accepted', lk.validDate('2026-06-01'));
    T('a malformed date is rejected', !lk.validDate('06/01/2026') && !lk.validDate('2026-6-1') && !lk.validDate(''));
    T('an impossible date is rejected', !lk.validDate('2026-02-30') && !lk.validDate('2026-13-01'));
    T('a real category is accepted', lk.known('Client Meeting'));
    T('an unknown category is rejected', !lk.known('Not A Category') && !lk.known(''));

    // Capture: the query string is the untrusted part.
    const setUrl = q => window.history.replaceState(null, '', '/mileage-tracker/' + q);
    const SS = window.sessionStorage;
    const grab = () => { try { return JSON.parse(SS.getItem(lk.KEY) || 'null'); } catch (e) { return null; } };

    SS.removeItem(lk.KEY);
    setUrl('?ref=abc123');
    lk.capture();
    T('a URL with no trip parameters stores nothing', grab() === null);

    SS.removeItem(lk.KEY);
    setUrl('?log=1&to=2500%20S%20State%20St,%20Salt%20Lake%20City,%20UT&date=2026-06-01&miles=15.5&cat=Client%20Meeting&purpose=Client%20visit');
    lk.capture();
    let it = grab();
    T('a well-formed link is captured', !!it && it.to.indexOf('2500 S State St') === 0);
    T('its date is kept', !!it && it.date === '2026-06-01');
    T('its miles are kept', !!it && it.miles === '15.5');
    T('its category is kept', !!it && it.cat === 'Client Meeting');
    T('the trip is stripped from the address bar so a shared link cannot carry it',
      !/[?&](log|to|date|miles|cat|purpose)=/.test(window.location.search));

    // Junk must be dropped, not written into a tax record.
    SS.removeItem(lk.KEY);
    setUrl('?log=1&date=garbage&miles=-5&cat=Nonsense');
    lk.capture();
    it = grab();
    T('a garbage date is dropped rather than stored', !!it && it.date === '');
    T('negative mileage is dropped', !!it && it.miles === '');
    SS.removeItem(lk.KEY);
    setUrl('?log=1&miles=99999999');
    lk.capture();
    it = grab();
    T('mileage beyond the cap is dropped', !!it && it.miles === '');

    SS.removeItem(lk.KEY);
    setUrl('?log=1&purpose=' + encodeURIComponent('x'.repeat(500)));
    lk.capture();
    it = grab();
    T('an absurdly long field is truncated, not stored whole',
      !!it && it.purpose.length === lk.MAXLEN);

    // Apply: fills the form, opens it, and saves nothing.
    const tripsBefore = window.__trips().length;
    SS.removeItem(lk.KEY);
    setUrl('?log=1&from=1113%20S%204090%20W,%20Syracuse,%20UT&to=222%20S%20Main%20St,%20Salt%20Lake%20City,%20UT%2084101&date=2026-06-02&miles=42&cat=Team%20Meeting&purpose=Quarterly%20review');
    lk.capture();
    const applied = lk.apply();
    T('applying a captured link reports success', applied === true);
    T('it fills the origin fields', $('tFromStreet').value === '1113 S 4090 W' && $('tFromCity').value === 'Syracuse' && $('tFromState').value === 'UT');
    T('it fills the destination fields', $('tToStreet').value === '222 S Main St' && $('tToCity').value === 'Salt Lake City' && $('tToState').value === 'UT');
    T('it fills date, miles, category and purpose',
      $('tDate').value === '2026-06-02' && $('tMiles').value === '42' &&
      $('tCat').value === 'Team Meeting' && $('tPurpose').value === 'Quarterly review');
    T('it opens the log window', $('logOverlay').style.display !== 'none');
    T('IT SAVES NOTHING — the person still presses Save', window.__trips().length === tripsBefore);

    // One drive, one form. A refresh must not reopen it.
    T('the intent is consumed, so a token refresh cannot reopen it', lk.apply() === false);
    T('and nothing is left in session storage', SS.getItem(lk.KEY) === null);

    window.__clearF();
    setUrl('');
  }

  // ===== THE SORT ARROW MUST NOT LIE =====
  // sortBy() maps a header click onto the fSort dropdown, which is what
  // renderH() actually sorts by. It used to strip the direction off the three
  // text columns, and the dropdown had no 'purpose' option at all — so
  // clicking Purpose moved the arrow and left the rows exactly where they
  // were, and Route/Category/Value could never be reversed.
  const fSort = $('fSort');
  const opts = [].slice.call(fSort.options).map(o => o.value);
  ['date', 'route', 'purpose', 'category', 'miles', 'value'].forEach(col => {
    T('the dropdown can express ' + col + ' ascending', opts.indexOf(col + '_asc') >= 0);
    T('the dropdown can express ' + col + ' descending', opts.indexOf(col + '_desc') >= 0);
  });

  // Drive the headers the way a person does and watch the rows move.
  const seed = [
    { id: 9001, date: '2026-07-01', miles: 10, from: 'ZZZ St', to: 'ZZZ End', purpose: 'Zebra', category: 'Team Meeting' },
    { id: 9002, date: '2026-07-02', miles: 30, from: 'AAA St', to: 'AAA End', purpose: 'Apple', category: 'Bank / Finance' },
    { id: 9003, date: '2026-07-03', miles: 20, from: 'MMM St', to: 'MMM End', purpose: 'Mango', category: 'Office Visit' }
  ];
  const liveTrips = window.__trips();
  const stash = liveTrips.splice(0, liveTrips.length);
  seed.forEach(t => liveTrips.push(t));
  $('fYear').value = ''; $('fMonth').value = ''; $('fCat').value = '';

  const order = key => {
    window.__renderH();
    return [].slice.call(htableRows()).map(r => r[key]).join(',');
  };
  function htableRows() {
    return [].slice.call($('htable').querySelectorAll('tbody .cell-purpose'))
      .map(c => ({ purpose: c.textContent.trim() }));
  }
  const routeOrder = () => {
    window.__renderH();
    return [].slice.call($('htable').querySelectorAll('tbody .route-cell'))
      .map(c => c.textContent.trim().slice(0, 3)).join(',');
  };
  const purposeOrder = () => {
    window.__renderH();
    return [].slice.call($('htable').querySelectorAll('tbody .cell-purpose'))
      .map(c => c.textContent.trim()).join(',');
  };

  window.sortBy('purpose');
  T('clicking Purpose actually sorts the rows', purposeOrder() === 'Apple,Mango,Zebra', purposeOrder());
  window.sortBy('purpose');
  T('clicking Purpose again reverses them', purposeOrder() === 'Zebra,Mango,Apple', purposeOrder());

  window.sortBy('route');
  T('clicking Route sorts A-Z', routeOrder() === 'AAA,MMM,ZZZ', routeOrder());
  window.sortBy('route');
  T('clicking Route again reverses to Z-A', routeOrder() === 'ZZZ,MMM,AAA', routeOrder());

  window.sortBy('category');
  const cat1 = fSort.value;
  window.sortBy('category');
  T('Category toggles direction rather than sticking', fSort.value !== cat1 && /category_(asc|desc)/.test(fSort.value), cat1 + ' -> ' + fSort.value);

  window.sortBy('value');
  const v1 = fSort.value;
  window.sortBy('value');
  T('Value toggles direction too', fSort.value !== v1 && /value_(asc|desc)/.test(fSort.value), v1 + ' -> ' + fSort.value);

  // Whatever the header set, the dropdown must hold a key renderH can use —
  // an unknown key silently falls back to date_desc, which is the lie.
  ['date', 'route', 'purpose', 'category', 'miles', 'value'].forEach(col => {
    window.sortBy(col);
    T('a ' + col + ' header click leaves a usable sort key (' + fSort.value + ')',
      opts.indexOf(fSort.value) >= 0 && /_(asc|desc)$/.test(fSort.value));
  });

  // The indicator has to point at the column that is actually sorted.
  window.sortBy('purpose');
  const marked = [].slice.call(document.querySelectorAll('#htable .sort-ind'))
    .filter(e => (e.textContent || '').trim()).map(e => e.getAttribute('data-col'));
  T('only the sorted column shows an arrow', marked.length === 1 && marked[0] === 'purpose', marked.join(','));
  T('and the dropdown agrees with it', fSort.value.indexOf('purpose') === 0, fSort.value);

  liveTrips.splice(0, liveTrips.length);
  stash.forEach(t => liveTrips.push(t));
  fSort.value = 'date_desc';
  window.__renderH();

  // Personal miles belong on the charts, but never as deductible dollars.
  {
    const live = window.__trips(), was = live.slice();
    live.splice(0, live.length,
      { id: 1, date: '2026-08-03', miles: 100, from: 'A', to: 'B', purpose: 'x', category: 'Client Meeting' },
      { id: 2, date: '2026-08-04', miles: 50, from: 'A', to: 'C', purpose: 'gym', category: 'Personal (Non-deductible)' });
    window.renderPeriodSelects && window.renderPeriodSelects();
    atDate('2026-09-15T12:00:00', () => window.__renderAnalytics());
    const bar = $('aChart').querySelector('.chart-barg');
    T('a bar counts personal miles but not as deductible dollars',
      !!bar && bar.getAttribute('data-mi') === '150' && bar.getAttribute('data-val') === '76', bar ? bar.getAttribute('data-mi') + ' mi $' + bar.getAttribute('data-val') : 'no bar');
    live.splice(0, live.length); was.forEach(t => live.push(t));
    window.__renderAnalytics();
  }

  // ===== THE LEDGER PALETTE MUST CLEAR WCAG AA =====
  // Computed from the stylesheet, not from a rendered page, so this fails the
  // moment someone edits a colour — no browser needed. The ledger used to fail
  // in both themes: all ten category pills on white (Client Meeting at
  // 1.57:1 against a 4.5 floor for 11px text) and --text3 at 2.62:1 in dark.
  const srgb = h => { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
  const relLum = rgb => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const [r, g, b] = rgb.map(f); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const cr = (a, b) => { const l1 = relLum(a), l2 = relLum(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
  const over = (fg, alpha, bg) => fg.map((c, i) => c * alpha + bg[i] * (1 - alpha));
  const WHITE = [255, 255, 255];
  const AA = 4.5;

  // Each pill sits on a 12% tint of its own colour over the white row.
  const pillSrc = html.match(/body\.light \.p-[a-z]+\s*\{color:#[0-9a-f]{6};\}/g) || [];
  T('light mode defines a colour for every category pill', pillSrc.length === 10, 'found ' + pillSrc.length);
  pillSrc.forEach(rule => {
    const cls = rule.match(/\.p-([a-z]+)/)[1];
    const light = rule.match(/color:(#[0-9a-f]{6})/)[1];
    const darkRule = html.match(new RegExp('\\.p-' + cls + '\\s*\\{background:rgba\\(([\\d, ]+),\\s*0?\\.12\\)'));
    const tint = darkRule ? darkRule[1].split(',').map(n => parseFloat(n)) : [255, 255, 255];
    const ratio = cr(srgb(light), over(tint, 0.12, WHITE));
    T('pill ' + cls + ' clears AA on white (' + ratio.toFixed(2) + ':1)', ratio >= AA);
  });

  // --text3 in dark mode drives the column headers, month rows and subtotals.
  // Solve against --surface3, the lightest surface it lands on.
  // Read from the stylesheet itself, so a restyle can't leave this checking old
  // colours.
  const rootCss = html.slice(html.indexOf(':root {'), html.indexOf('body.light{'));
  const lightCss = html.slice(html.indexOf('body.light{\n    --bg:'), html.indexOf('</style>'));
  const tok = (css, n) => (css.match(new RegExp('--' + n + ':(#[0-9a-f]{6})')) || [])[1];
  T('both themes declare --text3', !!tok(rootCss, 'text3') && !!tok(lightCss, 'text3'));
  [['dark', rootCss], ['light', lightCss]].forEach(([mode, css]) => {
    ['bg', 'surface', 'surface2', 'surface3'].forEach(s => {
      const ratio = cr(srgb(tok(css, 'text3')), srgb(tok(css, s)));
      T(mode + ' --text3 clears AA on --' + s + ' (' + ratio.toFixed(2) + ':1)', ratio >= AA);
    });
    // Muted text must stay muted: --text2 has the stronger contrast of the two.
    T(mode + ' --text2 still outranks --text3',
      cr(srgb(tok(css, 'text2')), srgb(tok(css, 'surface'))) > cr(srgb(tok(css, 'text3')), srgb(tok(css, 'surface'))));
    [['button text', 'on-accent', 'accent'], ['accent text', 'accent', 'surface'],
     ['small text on the green sign', 'sign-soft', 'sign'], ['error text', 'red', 'surface']].forEach(([what, fg, bg]) => {
      const ratio = cr(srgb(tok(css, fg)), srgb(tok(css, bg)));
      T(mode + ' ' + what + ' clears AA (' + ratio.toFixed(2) + ':1)', ratio >= AA);
    });
  });

  // The ledger prints deductible values in --green on a white row.
  const lightGreen = (html.match(/--green:(#[0-9a-f]{6}); --green-bg/g) || [])
    .map(m => m.match(/#[0-9a-f]{6}/)[0]);
  const lg = lightGreen[lightGreen.length - 1];
  T('the light theme declares a --green', !!lg);
  if (lg) T('light --green clears AA on white (' + cr(srgb(lg), WHITE).toFixed(2) + ':1)',
    cr(srgb(lg), WHITE) >= AA);

  // ===== FIRST RUN, ICONS, TOOLTIPS =====
  // The tour's setup step used to write fields nothing reads, so everything a
  // new owner typed there was thrown away.
  const LS = window.localStorage;
  const cfgWas = LS.getItem('ml3_set');
  window.startOnboarding();
  window.onboardNext(); window.onboardDemoClassify('Client Meeting'); window.onboardNext();
  $('onbBiz').value = 'Acme Plumbing'; $('onbVehicle').value = 'F-150'; $('onbHome').value = '9 Oak Ave, Provo, UT';
  const tripsWas = window.__trips().length;
  window.onboardNext();
  const setNow = JSON.parse(LS.getItem('ml3_set') || '{}');
  T('tour answers are saved where the app reads them',
    setNow.biz === 'Acme Plumbing' && setNow.vehicle === 'F-150' && setNow.home === '9 Oak Ave, Provo, UT', JSON.stringify(setNow));
  T('and Settings shows them', $('sBiz').value === 'Acme Plumbing' && $('sVehicle').value === 'F-150' && $('sHomeStreet').value === '9 Oak Ave');
  window.onboardNext();
  T('finishing the tour adds nothing to the tax log', window.__trips().length === tripsWas);
  T('there is no sample-trip writer', typeof window.addSampleTrip === 'undefined' && html.indexOf('addSampleTrip') < 0);
  window.startOnboarding();
  T('replaying shows saved answers and an unpicked demo',
    $('onbBiz').value === 'Acme Plumbing' && !document.querySelector('.onboard-demo-cat.picked') && !$('demoSuccess').classList.contains('show'));
  $('onbBiz').value = '';
  window.onboardNext(); window.onboardDemoClassify('Personal (Non-deductible)'); window.onboardNext(); window.onboardNext();
  T('a blank answer does not wipe a saved one', JSON.parse(LS.getItem('ml3_set')).biz === 'Acme Plumbing');
  window.closeOnboarding('skip');
  if (cfgWas) LS.setItem('ml3_set', cfgWas);
  T("the owner's address is not in the shipped page", html.indexOf('4090 W') < 0);
  T("a stranger's report does not say Tesla", html.indexOf("vehicle:'Tesla'") < 0);

  const used = Array.from(new Set((html.match(/#i-[a-z]+(?=["'])/g) || [])
    .concat((html.match(/\bic\('([a-z]+)'\)/g) || []).map(m => '#i-' + m.slice(4, -2)))));
  const lost = used.filter(u => !document.getElementById(u.slice(1)));
  T('every icon used is in the sprite', used.length > 20 && lost.length === 0, lost.join(','));
  T("the fonts are ours, not Google's", html.indexOf('fonts.googleapis.com') < 0 &&
    sizeOf('assets/fonts/inter.woff2') > 1000 && sizeOf('assets/fonts/overpass.woff2') > 1000);

  const tb = document.createElement('button');
  tb.setAttribute('title', '<b>5</b> & up');
  document.body.appendChild(tb);
  window.showTip(tb);
  T('a tooltip shows its text as text', $('tip').classList.contains('show') && $('tip').textContent === '<b>5</b> & up' && !$('tip').querySelector('b'));
  T('the native title is lifted while ours shows', !tb.hasAttribute('title') && tb.getAttribute('aria-label') === '<b>5</b> & up');
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  T('Esc hides it and the title comes back', !$('tip').classList.contains('show') && tb.getAttribute('title') === '<b>5</b> & up');
  document.body.removeChild(tb);

  console.log(`\ndom.test.js: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();

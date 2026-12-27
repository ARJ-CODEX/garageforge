/* Paid-feature batch 3 (1.0.8): notifications, attachments, trips,
   printable report, forecast. Copyright (c) A.R.J.
   Standards: ISTQB boundary/equivalence + decision tables, property-style
   randomised sums, OWASP-style hostile input (script-bearing types,
   HTML injection in report), round-trip contracts (CSV/JSON). */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const require = createRequire(import.meta.url);
const C = require(path.join(root, "core.js"));

const b64 = (bytes) => Buffer.alloc(bytes, 7).toString("base64");
const att = (id, mime = "image/png", bytes = 100, name = "receipt.png") =>
  ({ id, name, mime, dataUrl: `data:${mime};base64,${b64(bytes)}` });
function baseState(extra = {}) {
  return C.sanitizeState({
    settings: { notificationsEnabled: true, mileageRatePerKm: 0.5 },
    vehicles: [{ id: "v1", name: "Car", initialOdometerKm: 0, currentOdometerKm: 10000 }],
    ...extra
  });
}

test("notifications: lead times decide due-soon, overdue daily, de-duplicated", () => {
  const state = baseState({
    schedules: [
      { id: "s-due", vehicleId: "v1", title: "Oil", intervalMonths: 12,
        lastDate: "2026-01-10", leadDays: 14, leadKm: 0 },
      { id: "s-km", vehicleId: "v1", title: "Tyres", intervalKm: 10000,
        lastOdometerKm: 400, leadDays: 0, leadKm: 500 },
      { id: "s-ok", vehicleId: "v1", title: "Brakes", intervalMonths: 12,
        lastDate: "2026-06-01", leadDays: 14, leadKm: 0 },
      { id: "s-off", vehicleId: "v1", title: "Off", intervalMonths: 1,
        lastDate: "2025-01-01", enabled: false }
    ],
    documents: [
      { id: "d-due", vehicleId: "v1", type: "Insurance", title: "Policy",
        expiryDate: "2027-01-20", leadDays: 30 },
      { id: "d-over", vehicleId: "v1", type: "Inspection", title: "MOT",
        expiryDate: "2026-12-20", leadDays: 30 }
    ],
    services: [{ id: "svc", vehicleId: "v1", date: "2026-06-01", title: "Oil",
      nextDate: "2027-01-05" }]
  });
  const plan = C.notificationPlan(state, "2026-12-27");
  const ids = plan.map((x) => x.id).sort();
  assert.deepEqual(ids, ["d-due", "d-over", "s-due", "s-km", "svc"],
    "due by date lead, due by km lead, doc lead, overdue, next-service lead");
  assert.ok(plan.find((x) => x.id === "d-over").title.startsWith("Overdue:"));
  assert.ok(plan.find((x) => x.id === "d-due").body.includes("due in 24"));
  // De-dupe: marking keys notified silences due-soon, overdue repeats next day
  state.settings.notifiedKeys = plan.map((x) => x.key);
  assert.equal(C.notificationPlan(state, "2026-12-27").length, 0);
  const nextDay = C.notificationPlan(state, "2026-12-28");
  assert.deepEqual(nextDay.map((x) => x.id), ["d-over"], "overdue at most daily");
  // Toggles and opt-in
  state.settings.notifiedKeys = [];
  state.settings.notifyOverdue = false;
  assert.ok(!C.notificationPlan(state, "2026-12-27").some((x) => x.state === "overdue"));
  state.settings.notifyDueSoon = false;
  assert.equal(C.notificationPlan(state, "2026-12-27").length, 0);
  state.settings.notificationsEnabled = false;
  state.settings.notifyOverdue = true; state.settings.notifyDueSoon = true;
  assert.equal(C.notificationPlan(state, "2026-12-27").length, 0, "opt-in required");
  // Custom next-service lead
  const s2 = baseState({ services: [{ id: "x", vehicleId: "v1",
    date: "2026-06-01", title: "Oil", nextDate: "2027-02-01" }] });
  assert.equal(C.notificationPlan(s2, "2026-12-27").length, 0, "36d > 14d lead");
  s2.settings.reminderLeadDays = 40;
  assert.equal(C.notificationPlan(s2, "2026-12-27").length, 1, "36d <= 40d lead");
  // Pruning bounds the log
  const keys = Array.from({ length: 400 }, (_, i) => `k${i}:2026-12-27`);
  assert.equal(C.pruneNotifiedKeys(keys, "2026-12-27").length, 300);
  assert.equal(C.pruneNotifiedKeys(["a:2026-01-01", "b"], "2026-12-27").length, 1);
});

test("attachments: type/size/count/total bounds, hostile types refused", () => {
  assert.equal(C.cleanAttachments([att("a")]).length, 1);
  assert.equal(C.cleanAttachments([att("a", "image/svg+xml")]).length, 0, "SVG can carry script");
  assert.equal(C.cleanAttachments([att("a", "text/html")]).length, 0);
  assert.equal(C.cleanAttachments([{ id: "a", name: "x", mime: "image/png",
    dataUrl: "data:image/jpeg;base64," + b64(10) }]).length, 0, "mime/prefix mismatch");
  assert.equal(C.cleanAttachments([att("a", "image/png", C.ATTACHMENT_LIMITS.perFileBytes)]).length, 1,
    "exactly at per-file cap");
  assert.equal(C.cleanAttachments([att("a", "image/png", C.ATTACHMENT_LIMITS.perFileBytes + 3)]).length, 0,
    "past per-file cap");
  const four = [att("1"), att("2"), att("3"), att("4")];
  assert.equal(C.cleanAttachments(four).length, 3, "per-record cap");
  assert.equal(C.cleanAttachments([att("1"), att("1")]).length, 1, "duplicate ids");
  assert.equal(C.cleanAttachments([{ id: "a", mime: "image/png",
    dataUrl: "data:image/png;base64,!!!not-base64!!!" }]).length, 0);
  assert.equal(C.cleanAttachments("junk").length, 0);
  // Global budget across collections in sanitize
  const big = () => att(C.uid(), "application/pdf", 300 * 1024, "r.pdf");
  const state = baseState({
    documents: Array.from({ length: 20 }, (_, i) => ({
      id: "d" + i, vehicleId: "v1", title: "Doc " + i,
      attachments: [big(), big(), big()] }))
  });
  const totals = C.attachmentTotals(state);
  assert.ok(totals.chars <= C.ATTACHMENT_LIMITS.totalChars,
    "total stored chars bounded: " + totals.chars);
  assert.ok(totals.count < 60, "over-budget attachments dropped, counted by backup check");
  // Backup round-trip + honest dropped count
  const good = baseState({ services: [{ id: "s", vehicleId: "v1",
    date: "2026-01-01", title: "Oil", attachments: [att("a1")] }] });
  const check = C.validateBackup({ app: "GarageForge", state: good });
  assert.equal(check.ok, true);
  assert.equal(check.counts.attachments, 1);
  assert.equal(check.droppedAttachments, 0);
  assert.equal(check.state.services[0].attachments[0].name, "receipt.png");
  const bad = C.validateBackup({ settings: {},
    vehicles: [{ id: "v1", name: "Car" }],
    services: [{ id: "s", vehicleId: "v1", date: "2026-01-01", title: "Oil",
      attachments: [att("ok"), att("bad", "image/svg+xml")] }] });
  assert.equal(bad.droppedAttachments, 1);
  assert.equal(bad.counts.attachments, 1);
});

test("trips: sanitize, report maths, period and rate", () => {
  const state = baseState({ trips: [
    { id: "t1", vehicleId: "v1", date: "2026-03-05", type: "Business",
      title: "Client", startOdometerKm: 9000, endOdometerKm: 9100, cost: 5 },
    { id: "t2", vehicleId: "v1", date: "2026-03-20", type: "Personal",
      title: "Lake", distanceKm: 50 },
    { id: "t3", vehicleId: "v1", date: "2026-04-02", type: "Business",
      title: "Site", distanceKm: 200, cost: 10 },
    { id: "bad", vehicleId: "v1", date: "2026-04-03", type: "Business",
      title: "Backwards", startOdometerKm: 100, endOdometerKm: 50 },
    { id: "bad2", vehicleId: "ghost", date: "2026-04-03", distanceKm: 10 },
    { id: "bad3", vehicleId: "v1", date: "2026-04-03", distanceKm: 0 }
  ]});
  assert.equal(state.trips.length, 3, "backwards/ghost/zero trips rejected");
  assert.equal(state.trips[0].distanceKm, 100, "distance derived from odometer");
  const all = C.tripReport(state, "v1");
  assert.equal(all.businessKm, 300);
  assert.equal(all.personalKm, 50);
  assert.equal(all.reimbursement, 150, "300 km x 0.5, business only");
  assert.ok(Math.abs(all.businessShare - 300 / 350) < 1e-9);
  assert.equal(all.byMonth.length, 2);
  const march = C.tripReport(state, "v1", { from: "2026-03-01", to: "2026-03-31" });
  assert.equal(march.count, 2);
  assert.equal(march.reimbursement, 50);
  // Property: random trips, report sums match independent totals
  let seed = 42; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const trips = []; let biz = 0, tot = 0;
  for (let i = 0; i < 500; i++) {
    const type = C.TRIP_TYPES[Math.floor(rnd() * 4)];
    const d = Math.round(rnd() * 4000) / 10 + 0.1;
    trips.push({ id: "r" + i, vehicleId: "v1",
      date: "2026-" + String(1 + Math.floor(rnd() * 12)).padStart(2, "0") + "-15",
      type, title: "T" + i, distanceKm: d });
    tot += d; if (type === "Business") biz += d;
  }
  const rep = C.tripReport(baseState({ trips }), "v1");
  assert.ok(Math.abs(rep.distanceKm - tot) < 0.01);
  assert.ok(Math.abs(rep.businessKm - biz) < 0.01);
});

test("trips CSV: round-trip shape, units, mismatch and duplicates reported", () => {
  const settings = { distanceUnit: "mi", volumeUnit: "L" };
  const { items, errors } = C.importCsvRows("trips", [
    { date: "2026-01-05", type: "business", title: "Client", from: "A", to: "B",
      start_odometer: "100", end_odometer: "160", distance: "60", cost: "3" },
    { date: "2026-01-06", type: "Work", title: "Bad type", distance: "10" },
    { date: "2026-01-07", type: "Personal", title: "Mismatch",
      start_odometer: "0", end_odometer: "100", distance: "10" },
    { date: "2026-01-08", type: "Personal", title: "No distance" },
    { date: "2026-01-05", type: "Business", title: "Client",
      start_odometer: "100", end_odometer: "160", distance: "60" }
  ], "v1", settings, { lines: [2, 3, 4, 5, 6] });
  assert.equal(items.length, 1);
  assert.equal(errors.length, 4);
  assert.ok(errors[0].startsWith("Line 3:"));
  assert.ok(Math.abs(items[0].distanceKm - 60 * C.KM_PER_MILE) < 1e-9, "miles converted");
  const app = read("app.js");
  assert.match(app, /"date", "vehicle", "type", "title", "from", "to", "start_odometer"/,
    "trips CSV export headers match import");
});

test("forecast: driving-rate projection, complete-month cost, honest gaps", () => {
  const fuel = [];
  for (let i = 0; i < 6; i++)
    fuel.push({ id: "f" + i, vehicleId: "v1",
      date: C.addDays("2026-12-27", -150 + i * 30),
      odometerKm: 5000 + i * 1500, volumeL: 40, totalCost: 60, fullTank: true });
  const state = baseState({
    vehicles: [{ id: "v1", name: "Car", initialOdometerKm: 5000, currentOdometerKm: 12500 }],
    fuel,
    services: [
      { id: "s1", vehicleId: "v1", date: "2026-10-10", title: "Oil and filter change", cost: 90 },
      { id: "s2", vehicleId: "v1", date: "2026-11-10", title: "Oil and filter change", cost: 110 }
    ],
    schedules: [{ id: "sch", vehicleId: "v1", title: "Oil and filter change",
      intervalKm: 10000, lastOdometerKm: 5000, leadKm: 500, leadDays: 14 }],
    documents: [{ id: "d", vehicleId: "v1", type: "Insurance", title: "Policy",
      issueDate: "2026-01-01", expiryDate: "2027-06-01", cost: 420, leadDays: 30 }]
  });
  const f = C.forecast(state, "v1", "2026-12-27");
  assert.ok(f.rate && f.rate.kmPerDay > 40 && f.rate.kmPerDay < 60,
    "rate ~50 km/day: " + (f.rate && f.rate.kmPerDay));
  assert.equal(f.rate.confidence, "high");
  assert.equal(f.nextService.title, "Oil and filter change");
  // due at 15000, current 12500, 2500 km at ~50/day = ~50 days
  const days = C.daysBetween("2026-12-27", f.nextService.predictedDate);
  assert.ok(days >= 40 && days <= 60, "projected in ~50 days, got " + days);
  assert.equal(f.estimatedNextServiceCost, 100, "average of same-title services");
  assert.ok(f.monthly && f.monthly.total > 0);
  assert.equal(f.projectedYearCost, f.monthly.total * 12);
  assert.equal(f.upcomingDocumentCost, 420);
  // Insufficient data is stated, not invented
  const empty = C.forecast(baseState(), "v1", "2026-12-27");
  assert.equal(empty.rate, null);
  assert.equal(empty.monthly, null);
  assert.equal(empty.nextService, null);
  // Future-dated readings cannot skew the rate
  const future = baseState({ fuel: [
    { id: "a", vehicleId: "v1", date: "2026-12-01", odometerKm: 9000, volumeL: 40 },
    { id: "b", vehicleId: "v1", date: "2027-12-01", odometerKm: 99000, volumeL: 40 }] });
  const fr = C.forecast(future, "v1", "2026-12-27");
  assert.ok(!fr.rate || fr.rate.kmPerDay < 200, "future reading ignored");
});

test("report: structure, HTML escaping, no script, print path", () => {
  const state = baseState({
    vehicles: [{ id: "v1", name: '<script>alert(1)</script>', plate: "A&B",
      initialOdometerKm: 0, currentOdometerKm: 10000 }],
    services: [{ id: "s", vehicleId: "v1", date: "2026-01-01",
      title: 'Oil <img src=x onerror=alert(2)>', cost: 50,
      attachments: [att("a1", "image/png", 10, "<b>receipt</b>.png")] }],
    trips: [{ id: "t", vehicleId: "v1", date: "2026-02-01", type: "Business",
      title: "Client", distanceKm: 80 }]
  });
  const html = C.reportHtml(state, "v1", "2026-12-27");
  assert.ok(!html.includes("<script>alert"), "vehicle name escaped");
  assert.ok(!html.includes("onerror=alert(2)>"), "service title escaped");
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(html.includes("© A.R.J"));
  assert.ok(html.includes("Mileage (trips)") && html.includes("Forecast"));
  assert.ok(!/https?:\/\//.test(html), "self-contained, no external refs");
  assert.equal(C.reportHtml(state, "ghost", "2026-12-27"), "");
  assert.equal(C.vehicleReport(state, "ghost", "2026-12-27"), null);
  const app = read("app.js"), css = read("style.css");
  assert.match(app, /Print \/ save PDF report/);
  assert.match(app, /window\.print\(\)/);
  assert.match(css, /@media print/);
  assert.match(css, /#printReport\{display:block/);
});

test("settings sanitize: hostile notification/rate values bounded", () => {
  const s = C.sanitizeState({ settings: {
    notificationsEnabled: "yes", reminderLeadDays: -5, reminderLeadKm: 1e12,
    mileageRatePerKm: -1, notifiedKeys: ["ok", 42, "x".repeat(500)] } });
  assert.equal(s.settings.notificationsEnabled, false, "only true enables");
  assert.equal(s.settings.reminderLeadDays, 0);
  assert.equal(s.settings.reminderLeadKm, 1e6);
  assert.equal(s.settings.mileageRatePerKm, 0);
  assert.deepEqual(s.settings.notifiedKeys, ["ok"]);
  const old = C.sanitizeState({ settings: { currency: "EUR" },
    vehicles: [{ id: "v", name: "Old" }] });
  assert.equal(old.settings.notificationsEnabled, false, "old backups default off");
  assert.deepEqual(old.trips, [], "old backups gain empty trips");
});

test("UI wiring: trips nav, notifications panel, attachments, no By A.R.J, icons", () => {
  const app = read("app.js"), html = read("index.html");
  assert.match(app, /\["trips", "Trips"\]/);
  assert.match(app, /notificationPanel\(\)/);
  assert.match(app, /Notification\.requestPermission/);
  assert.match(app, /attachmentField\(existing, api\)/);
  assert.ok((app.match(/attachmentField\(existing, api\)/g) || []).length >= 4,
    "fuel/service/expense/document editors carry attachments");
  assert.doesNotMatch(app + html, /By A\.R\.J/, "no By A.R.J text in the app");
  assert.equal((html.match(/class="arj-links"/g) || []).length, 1,
    "exactly one static A.R.J links set (menu-only)");
  assert.match(html, /© A\.R\.J/);
  assert.match(app, /GarageForge 1\.0\.8/);
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.version, "1.0.8");
  for (const f of ["README.md", "GUIDE.md", "guide.js", "CHANGELOG.md"]) {
    const text = read(f);
    assert.ok(text.includes("1.0.8"), f + " mentions 1.0.8");
    for (const word of ["notification", "attachment", "trip", "forecast", "report"])
      assert.ok(text.toLowerCase().includes(word), f + " documents " + word);
  }
});

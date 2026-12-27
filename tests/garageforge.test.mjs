/* GarageForge core tests. Copyright (c) A.R.J. */
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const C = createRequire(import.meta.url)("../core.js");

const fuel = (id, date, odo, vol, cost, full, missed = false) =>
  ({ id, vehicleId: "v1", date, odometerKm: odo, volumeL: vol, totalCost: cost, fullTank: full, missedPrevious: missed, station: "", notes: "" });

test("dates validate strictly", () => {
  assert.equal(C.isValidDate("2026-02-29"), false);
  assert.equal(C.isValidDate("2024-02-29"), true);
  assert.equal(C.isValidDate("2026-13-01"), false);
  assert.equal(C.isValidDate("16/12/2026"), false);
  assert.equal(C.addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(C.addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(C.daysBetween("2026-12-01", "2026-12-16"), 15);
});

test("full-tank consumption excludes opening fill", () => {
  const segs = C.fuelSegments([
    fuel("a", "2026-01-01", 10000, 40, 60, true),
    fuel("b", "2026-01-20", 10612, 41.3, 64, true)
  ]);
  assert.equal(segs.length, 1);
  assert.equal(segs[0].distanceKm, 612);
  assert.ok(Math.abs(segs[0].l100 - 6.748) < 0.001);
});

test("partial fills between full tanks are aggregated", () => {
  const segs = C.fuelSegments([
    fuel("a", "2026-01-01", 10000, 40, 60, true),
    fuel("b", "2026-01-10", 10300, 20, 30, false),
    fuel("c", "2026-01-20", 10600, 22, 33, true)
  ]);
  assert.equal(segs.length, 1);
  assert.equal(segs[0].volumeL, 42);
  assert.ok(Math.abs(segs[0].l100 - 7) < 1e-9);
  assert.equal(segs[0].fills, 2);
});

test("missed fill breaks the chain; partial-only gives nothing", () => {
  const segs = C.fuelSegments([
    fuel("a", "2026-01-01", 10000, 40, 60, true),
    fuel("b", "2026-02-01", 11000, 40, 60, true, true),
    fuel("c", "2026-02-20", 11600, 42, 63, true)
  ]);
  assert.equal(segs.length, 1);
  assert.equal(segs[0].fromId, "b");
  assert.equal(C.fuelSegments([fuel("x", "2026-01-01", 100, 10, 15, false),
    fuel("y", "2026-01-10", 400, 10, 15, false)]).length, 0);
});

test("average consumption is total/total, not mean of ratios", () => {
  const segs = [
    { distanceKm: 100, volumeL: 10, cost: 0, l100: 10 },
    { distanceKm: 900, volumeL: 45, cost: 0, l100: 5 }
  ];
  assert.ok(Math.abs(C.averageConsumption(segs) - 5.5) < 1e-9);
});

test("unit conversions use exact constants", () => {
  assert.ok(Math.abs(C.convertConsumption(6.4, "mpgUK") - 44.14) < 0.05);
  assert.ok(Math.abs(C.convertConsumption(6.4, "mpgUS") - 36.75) < 0.05);
  assert.ok(Math.abs(C.convertConsumption(6.4, "kmL") - 15.625) < 1e-9);
  assert.ok(Math.abs(C.distToKm(100, "mi") - 160.9344) < 1e-9);
  assert.ok(Math.abs(C.volToLitres(10, "galUS") - 37.85411784) < 1e-9);
  assert.ok(Math.abs(C.volToLitres(10, "galUK") - 45.4609) < 1e-9);
  assert.equal(C.convertConsumption(0, "mpgUS"), null);
});

test("money formatting", () => {
  assert.equal(C.formatMoney(1234.5, "USD"), "$1,234.50");
  assert.equal(C.formatMoney(-20, "EUR"), "-€20.00");
  assert.equal(C.formatMoney(null, "USD"), "—");
});

test("schedule status by date and mileage, whichever first", () => {
  const v = { currentOdometerKm: 20000 };
  const base = { enabled: true, intervalDays: 365, intervalKm: 10000, lastDate: "2026-01-01", lastOdometerKm: 12000, leadDays: 30, leadKm: 500 };
  assert.equal(C.scheduleStatus(base, v, "2026-06-01").state, "ok");
  assert.equal(C.scheduleStatus(base, { currentOdometerKm: 21800 }, "2026-06-01").state, "due");
  assert.equal(C.scheduleStatus(base, { currentOdometerKm: 22100 }, "2026-06-01").state, "overdue");
  assert.equal(C.scheduleStatus(base, v, "2027-01-10").state, "overdue");
  assert.equal(C.scheduleStatus({ ...base, enabled: false }, v, "2027-01-10").state, "disabled");
  assert.equal(C.scheduleStatus({ ...base, lastDate: "", lastOdometerKm: null }, v, "2026-06-01").state, "unknown");
});

test("document status with lead time", () => {
  const doc = { expiryDate: "2027-01-15", leadDays: 30 };
  assert.equal(C.documentStatus(doc, "2026-12-01").state, "ok");
  assert.equal(C.documentStatus(doc, "2026-12-20").state, "due");
  assert.equal(C.documentStatus(doc, "2027-01-16").state, "overdue");
  assert.equal(C.documentStatus({ expiryDate: "", leadDays: 30 }, "2026-12-01").state, "unknown");
});

test("sanitize rejects hostile and malformed data", () => {
  const s = C.sanitizeState({
    settings: { currency: "XXX", distanceUnit: "furlongs" },
    vehicles: [{ id: "v1", name: "<img src=x onerror=alert(1)>", currentOdometerKm: -5 },
               { id: "v1", name: "duplicate" }, { name: "" }, "junk", null],
    fuel: [{ vehicleId: "v1", date: "2026-02-30", odometerKm: 100, volumeL: 10 },
           { vehicleId: "ghost", date: "2026-01-01", odometerKm: 100, volumeL: 10 },
           { vehicleId: "v1", date: "2026-01-01", odometerKm: 100, volumeL: -3 },
           { vehicleId: "v1", date: "2026-01-01", odometerKm: 100, volumeL: 10, totalCost: 15, fullTank: true }],
    services: [{ vehicleId: "v1", date: "2026-01-01", title: "Oil", cost: -50 }],
    expenses: [{ vehicleId: "v1", date: "2026-01-01", title: "Parking", amount: "lots" }]
  });
  assert.equal(s.settings.currency, "USD");
  assert.equal(s.settings.distanceUnit, "km");
  assert.equal(s.vehicles.length, 1);
  assert.equal(s.vehicles[0].currentOdometerKm, 0);
  assert.equal(s.fuel.length, 1);
  assert.equal(s.services[0].cost, 0);
  assert.equal(s.expenses.length, 0);
  assert.deepEqual(C.sanitizeState(null).vehicles, []);
  assert.deepEqual(C.sanitizeState("x").fuel, []);
  assert.deepEqual(C.sanitizeState([1, 2]).vehicles, []);
});

test("vehicle stats and monthly spend", () => {
  const state = C.sampleState("2026-12-16");
  const stats = C.vehicleStats(state, "sample-vehicle-1");
  assert.ok(stats.fuelCount >= 5);
  assert.ok(stats.averageL100 > 4 && stats.averageL100 < 10);
  assert.ok(stats.totalCost > stats.fuelCost);
  assert.ok(stats.costPerKmAll > 0);
  const months = C.monthlySpend(state, null, 12, "2026-12-16");
  assert.equal(months.length, 12);
  assert.equal(months[11].month, "2026-12");
  assert.ok(months.reduce((a, m) => a + m.total, 0) > 0);
  const cats = C.categoryTotals(state, null);
  assert.ok(cats.length > 2 && cats[0].total >= cats[1].total);
});

test("reminders sort overdue first and include documents", () => {
  const state = C.sampleState("2026-12-16");
  const reminders = C.collectReminders(state, "2026-12-16");
  assert.ok(reminders.length >= 3);
  assert.equal(reminders[0].state, "overdue");
  assert.ok(reminders.some((r) => r.kind === "document"));
});

test("CSV round-trip, quoting and formula-injection guard", () => {
  const csv = C.toCsv(["date", "notes"], [["2026-01-01", 'a,"b"'], ["2026-01-02", "=SUM(A1:A2)"]]);
  assert.ok(csv.includes("'=SUM"));
  const { records } = C.parseCsv(csv);
  assert.equal(records[0].notes, 'a,"b"');
  assert.equal(records.length, 2);
  const parsed = C.parseCsv('date,odometer\r\n2026-01-01,100\r\n');
  assert.equal(parsed.records[0].odometer, "100");
});

test("CSV import converts units and reports bad lines", () => {
  const settings = { distanceUnit: "mi", volumeUnit: "galUS" };
  const { items, errors } = C.importCsvRows("fuel", [
    { date: "2026-01-01", odometer: "100", volume: "10", total_cost: "40", full_tank: "yes" },
    { date: "not-a-date", odometer: "200", volume: "10" },
    { date: "2026-01-02", odometer: "abc", volume: "10" },
    { date: "2026-01-03", odometer: "300", volume: "-1" }
  ], "v1", settings);
  assert.equal(items.length, 1);
  assert.equal(errors.length, 3);
  assert.ok(Math.abs(items[0].odometerKm - 160.9344) < 1e-9);
  assert.ok(Math.abs(items[0].volumeL - 37.85411784) < 1e-9);
  assert.equal(items[0].fullTank, true);
});

test("search requires every word", () => {
  assert.equal(C.matchesQuery(["Front brake pads", "Brakes"], "brake pads"), true);
  assert.equal(C.matchesQuery(["Front brake pads"], "brake oil"), false);
  assert.equal(C.matchesQuery(["anything"], ""), true);
});

test("licence key checksum and entitlements", () => {
  const payload = "ABCD1234EFGH";
  const key = "GF-PRO-ABCD-1234-EFGH-" + C.licenseChecksum(payload);
  assert.equal(C.validateLicenseKey(key).valid, true);
  assert.equal(C.validateLicenseKey("GF-PRO-ABCD-1234-EFGH-ZZ").valid, false);
  assert.equal(C.validateLicenseKey("hello").valid, false);
  const free = C.sanitizeState({});
  assert.equal(C.hasEntitlement(free, "fuel.log"), true);
  assert.equal(C.hasEntitlement(free, "stats.advanced"), true, "advanced stats are free");
  assert.equal(C.hasEntitlement(free, "reports.printable"), true);
  assert.equal(C.hasEntitlement(free, "receipts.attachments"), true);
  assert.equal(C.hasEntitlement(free, "sync.cloud"), false);
  const pro = C.sanitizeState({ pro: { licenseKey: key } });
  assert.equal(C.hasEntitlement(pro, "sync.cloud"), true);
});

test("large dataset stays correct and fast", () => {
  const entries = [];
  for (let i = 0; i < 20000; i++)
    entries.push(fuel("f" + i, "2026-01-01", 10000 + i * 600, 42, 63, true));
  const start = Date.now();
  const segs = C.fuelSegments(entries);
  assert.equal(segs.length, 19999);
  assert.ok(Math.abs(C.averageConsumption(segs) - 7) < 1e-9);
  assert.ok(Date.now() - start < 3000, "segment calculation too slow");
});

/* Motion law: animated everywhere, compositor-only, reduced-motion safe. */
import fs from "node:fs";
const css = fs.readFileSync(new URL("../style.css", import.meta.url), "utf8");
const appJs = fs.readFileSync(new URL("../app.js", import.meta.url), "utf8");
const indexHtml = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("no layout-property transitions (no layout thrash)", () => {
  for (const m of css.matchAll(/transition\s*:\s*([^;}]+)/g))
    assert.doesNotMatch(m[1], /\b(width|height|top|left|right|bottom|margin|padding|font-size)\b/,
      "layout transition: " + m[0]);
  assert.doesNotMatch(appJs, /style\.width\s*=/, "progress must scale, not set width");
  assert.match(css, /\.progress>div\{[^}]*transform:scaleX\(var\(--p/);
});

test("keyframes animate only transform, opacity or stroke-dashoffset", () => {
  const blocks = css.match(/@keyframes[^{]+\{(?:[^{}]|\{[^{}]*\})*\}/g) || [];
  assert.ok(blocks.length >= 15, "expected a full animation set, got " + blocks.length);
  for (const block of blocks)
    for (const decl of block.matchAll(/([a-z-]+)\s*:/g))
      assert.ok(["transform", "opacity", "stroke-dashoffset"].includes(decl[1]),
        "non-compositor property in " + block.slice(0, 60) + ": " + decl[1]);
});

test("reduced motion removes delays, loops and hover travel", () => {
  const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion:reduce)"));
  assert.match(reduced, /animation-delay:0s!important/);
  assert.match(reduced, /transition-delay:0s!important/);
  assert.match(reduced, /animation-iteration-count:1!important/);
  assert.match(reduced, /transform:none!important/);
  assert.match(appJs, /prefers-reduced-motion: reduce/);
});

test("every surface has an entrance, exit or feedback animation", () => {
  for (const needle of [".view-panel", ".modal-backdrop.closing", "#toast.toast-success",
    "#toast.toast-error", "#toast.toast-loading", ".skeleton-bar", ".chart-bar",
    ".chart-line", ".chart-point", ".dial-arc", "details.more-options[open]",
    ".field-error.show", ".btn.is-success", "@media (hover:hover)"])
    assert.ok(css.includes(needle), "missing animation surface " + needle);
  for (const needle of ['"view-panel"', "closeBackdrop", '"loading"', '"error"',
    "requestAnimationFrame", "animateEl"])
    assert.ok(appJs.includes(needle), "missing motion wiring " + needle);
  assert.ok(indexHtml.includes("skeleton"), "loading skeleton missing");
});

/* ---- 1.0.2 regressions ---- */
test("today is the local calendar day, not UTC", () => {
  // 2026-12-31T21:30Z is 2027-01-01 01:00 in Tehran (UTC+3:30) and
  // 2026-12-31 16:30 in New York; todayStr must follow the local zone.
  const ms = Date.parse("2026-12-31T21:30:00Z");
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, "0");
  assert.equal(C.todayStr(ms), `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
});

test("maintenance months are calendar months; legacy days preserved", () => {
  const v = { currentOdometerKm: 0 };
  const sch = { enabled: true, intervalMonths: 1, intervalDays: null, intervalKm: null,
    lastDate: "2026-01-31", lastOdometerKm: null, leadDays: 0, leadKm: 0 };
  assert.equal(C.scheduleStatus(sch, v, "2026-02-01").dueDate, "2026-02-28");
  assert.equal(C.scheduleStatus({ ...sch, intervalMonths: 12, lastDate: "2024-02-29" }, v, "2024-03-01").dueDate, "2025-02-28");
  const legacy = { ...sch, intervalMonths: null, intervalDays: 30 };
  assert.equal(C.scheduleStatus(legacy, v, "2026-02-01").dueDate, "2026-03-02");
  const clean = C.sanitizeState({ vehicles: [{ id: "v1", name: "A" }],
    schedules: [{ vehicleId: "v1", title: "Oil", intervalMonths: 6, lastDate: "2026-01-31" }] });
  assert.equal(clean.schedules[0].intervalMonths, 6);
});

test("document expiry: due on the day, overdue the day after", () => {
  const doc = { expiryDate: "2026-12-16", leadDays: 30 };
  assert.equal(C.documentStatus(doc, "2026-12-16").state, "due");
  assert.equal(C.documentStatus(doc, "2026-12-17").state, "overdue");
});

test("missing fill cost does not fabricate cost-per-distance or price", () => {
  const segs = C.fuelSegments([
    fuel("a", "2026-01-01", 0, 40, 60, true),
    fuel("b", "2026-01-10", 300, 20, null, false),
    fuel("c", "2026-01-20", 600, 22, 33, true)
  ]);
  assert.equal(segs[0].costComplete, false);
  assert.equal(segs[0].costPerKm, null);
  assert.ok(Math.abs(segs[0].l100 - 7) < 1e-9);
  const state = C.sanitizeState({ vehicles: [{ id: "v1", name: "A", initialOdometerKm: 0, currentOdometerKm: 600 }],
    fuel: [fuel("a", "2026-01-01", 0, 40, 60, true), fuel("b", "2026-01-10", 300, 20, null, false),
           fuel("c", "2026-01-20", 600, 22, 33, true)] });
  const stats = C.vehicleStats(state, "v1");
  assert.equal(stats.fuelCostPerKm, null);
  assert.ok(Math.abs(stats.avgPricePerLitre - 93 / 62) < 1e-9); // costed fills only
});

test("validateBackup rejects unrelated JSON, accepts real backups", () => {
  assert.equal(C.validateBackup({ hello: 1 }).ok, false);
  assert.equal(C.validateBackup({ app: "OtherApp", state: { vehicles: [] } }).ok, false);
  assert.equal(C.validateBackup(null).ok, false);
  assert.equal(C.validateBackup([1]).ok, false);
  const good = C.validateBackup({ app: "GarageForge", exportedAt: "2026-12-16", state: C.sampleState("2026-12-16") });
  assert.equal(good.ok, true);
  assert.equal(good.counts.vehicles, 2);
  assert.equal(good.dropped, 0);
  const dirty = C.validateBackup({ vehicles: [{ id: "v1", name: "A" }, { name: "" }],
    fuel: [{ vehicleId: "ghost", date: "2026-01-01", odometerKm: 1, volumeL: 1 }] });
  assert.equal(dirty.ok, true);
  assert.equal(dirty.dropped, 2);
});

test("CSV: semicolons, decimal commas, real line numbers, duplicates, vehicle column", () => {
  const parsed = C.parseCsv("date;vehicle;odometer;volume;total_cost;full_tank\n\n2026-01-01;Car A;100;12,5;20;yes\n2026-01-02;Ghost;200;10;16;yes\nbad;Car A;300;10;16;yes\n");
  assert.deepEqual(parsed.lines, [3, 4, 5]);
  const { items, errors } = C.importCsvRows("fuel", parsed.records, "vX",
    { distanceUnit: "km", volumeUnit: "L" },
    { lines: parsed.lines, vehicles: [{ id: "v1", name: "Car A" }], existing: [] });
  assert.equal(items.length, 1);
  assert.equal(items[0].vehicleId, "v1");
  assert.equal(items[0].volumeL, 12.5);
  assert.ok(errors.some((e) => e.startsWith("Line 4:") && e.includes("Ghost")));
  assert.ok(errors.some((e) => e.startsWith("Line 5:")));
  const dup = C.importCsvRows("fuel", parsed.records.slice(0, 1), "v1",
    { distanceUnit: "km", volumeUnit: "L" }, { vehicles: [{ id: "v1", name: "Car A" }], existing: items });
  assert.equal(dup.items.length, 0);
  assert.ok(dup.errors[0].includes("duplicate"));
});

test("CSV import bounds and category/bool validation", () => {
  const settings = { distanceUnit: "km", volumeUnit: "L" };
  const svc = C.importCsvRows("services", [
    { date: "2026-01-01", title: "Oil", odometer: "-500", cost: "10" },
    { date: "2026-01-01", title: "Oil", category: "Warp drive", cost: "10" },
    { date: "2026-01-01", title: "Oil", cost: "99999999999" },
    { date: "2026-01-01", title: "Oil", cost: "10", next_odometer: "20000", next_date: "2027-01-01" }
  ], "v1", settings);
  assert.equal(svc.items.length, 1);
  assert.equal(svc.items[0].nextOdometerKm, 20000);
  assert.equal(svc.errors.length, 3);
  const bad = C.importCsvRows("fuel", [
    { date: "2026-01-01", odometer: "99999999", volume: "10" },
    { date: "2026-01-01", odometer: "100", volume: "10", full_tank: "maybe" }
  ], "v1", settings);
  assert.equal(bad.items.length, 0);
  assert.equal(bad.errors.length, 2);
  assert.equal(C.parseNumber("1,234.50"), 1234.5);
  assert.equal(C.parseNumber("1.234,50"), 1234.5);
  assert.equal(C.parseNumber("12,5"), 12.5);
});

test("icon and packaging references exist on disk", () => {
  const fs2 = fs;
  for (const f of ["icon-192.png", "icon-512.png", "icon-maskable-512.png", "icon-1024.png",
    "apple-touch-icon.png", "favicon.ico", "icon.svg", "manifest.webmanifest", "sw.js",
    "desktop/scripts/stage-web.mjs", "mobile/scripts/stage-web.mjs", "GUIDE.md", "guide.js", "LICENSE"])
    assert.ok(fs2.existsSync(new URL("../" + f, import.meta.url)), "missing " + f);
  const sw = fs2.readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  for (const asset of ["index.html", "style.css", "core.js", "guide.js", "app.js", "icon-192.png"])
    assert.ok(sw.includes(asset), "sw cache missing " + asset);
  const main = fs2.readFileSync(new URL("../desktop/main.js", import.meta.url), "utf8");
  assert.ok(main.includes('"www", "index.html"'), "desktop must load staged www");
  const guide = fs2.readFileSync(new URL("../guide.js", import.meta.url), "utf8");
  assert.doesNotMatch(guide, /^#|Settings → Data:/m, "in-app guide must be structured, not raw markdown");
});

test("re-review: stats exact at 100k fills, SW/multi-tab/quota guards present", () => {
  const fuel = [];
  for (let i = 0; i < 100000; i++)
    fuel.push({ id: "f" + i, vehicleId: "v", date: "2026-01-01",
      odometerKm: i * 10, volumeL: 1, totalCost: 2, fullTank: true });
  const st = C.sanitizeState({ vehicles: [{ id: "v", name: "V",
    initialOdometerKm: 0, currentOdometerKm: 999990 }], fuel });
  const stats = C.vehicleStats(st, "v");
  assert.equal(stats.segments.length, 99999);
  assert.equal(stats.bestL100, 10);
  assert.equal(stats.worstL100, 10);
  assert.equal(stats.averageL100, 10);
  const sw = fs.readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  assert.match(sw, /Promise\.allSettled\(OPTIONAL/);
  const app = fs.readFileSync(new URL("../app.js", import.meta.url), "utf8");
  for (const needle of ["lastKnownRaw", "pendingExternalRaw",
    'addEventListener("storage"', "parseStored", "preservedRaw",
    "reminders.slice(0, 200)", "docs.slice(0, 200)"])
    assert.ok(app.includes(needle), "app.js missing " + needle);
  assert.doesNotMatch(app, /Math\.min\(\.\.\.segments/);
});

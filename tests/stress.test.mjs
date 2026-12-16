/* GarageForge heavy-volume / hostile-input stress tests. Copyright (c) A.R.J.
   Budgets are generous (shared CI CPU) but catch quadratic blow-ups. */
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const C = createRequire(import.meta.url)("../core.js");

const timed = (label, budgetMs, fn) => {
  const t0 = Date.now();
  const out = fn();
  const ms = Date.now() - t0;
  console.log(`stress: ${label} ${ms} ms (budget ${budgetMs} ms)`);
  assert.ok(ms < budgetMs, `${label} too slow: ${ms} ms`);
  return out;
};

test("stress: 40 vehicles x 1000 fill-ups sanitize + stats + reminders", () => {
  const vehicles = [], fuel = [], schedules = [], documents = [], services = [], expenses = [];
  for (let v = 0; v < 40; v++) {
    const id = "v" + v;
    vehicles.push({ id, name: "Vehicle " + v, initialOdometerKm: 0, currentOdometerKm: 600000 });
    for (let i = 0; i < 1000; i++)
      fuel.push({ id: `f${v}-${i}`, vehicleId: id, date: "2026-01-01",
        odometerKm: i * 600, volumeL: 42, totalCost: 63, fullTank: true });
    for (let i = 0; i < 20; i++) {
      schedules.push({ id: `s${v}-${i}`, vehicleId: id, title: "Service " + i,
        intervalMonths: 12, intervalKm: 10000, lastDate: "2026-01-31", lastOdometerKm: 590000 });
      documents.push({ id: `d${v}-${i}`, vehicleId: id, type: "Insurance", title: "Policy " + i,
        expiryDate: "2027-01-15", cost: 100 });
      services.push({ id: `sv${v}-${i}`, vehicleId: id, date: "2026-06-01", title: "Oil", cost: 50 });
      expenses.push({ id: `e${v}-${i}`, vehicleId: id, date: "2026-06-01", title: "Parking", amount: 10 });
    }
  }
  const state = timed("sanitize 40k fuel + 3.2k other", 8000, () =>
    C.sanitizeState({ vehicles, fuel, schedules, documents, services, expenses }));
  assert.equal(state.vehicles.length, 40);
  assert.equal(state.fuel.length, 40000);
  const stats = timed("vehicleStats one vehicle (1k fills)", 3000, () => C.vehicleStats(state, "v7"));
  assert.ok(Math.abs(stats.averageL100 - 7) < 1e-9);
  assert.equal(stats.segments.length, 999);
  const reminders = timed("collectReminders 6k items", 3000, () => C.collectReminders(state, "2026-12-16"));
  assert.equal(reminders.length, 1600);
  timed("monthlySpend + categoryTotals over 43k rows", 3000, () => {
    assert.equal(C.monthlySpend(state, null, 12, "2026-12-16").length, 12);
    assert.ok(C.categoryTotals(state, null).length > 0);
  });
  const json = timed("JSON serialize full state", 3000, () => JSON.stringify(state));
  console.log(`stress: full-state JSON ${(json.length / 1048576).toFixed(1)} MiB ` +
    `(localStorage quota is typically ~5 MiB: quota warning path matters)`);
  const back = timed("validateBackup round-trip 40k rows", 12000, () =>
    C.validateBackup(JSON.parse(JSON.stringify({ app: "GarageForge", state }))));
  assert.equal(back.ok, true);
  assert.equal(back.counts.fuel, 40000);
});

test("stress: 20k-row CSV import, duplicates and hostile rows", () => {
  const lines = ["date,vehicle,odometer,volume,total_cost,full_tank,station,notes"];
  for (let i = 0; i < 19998; i++)
    lines.push(`2026-01-01,Car A,${i * 10},40,60,yes,"Station, ""quoted""","=SUM(A1:A2) <script>alert(1)</script>"`);
  lines.push("2026-01-01,Car A,0,40,60,yes,dupe,dupe"); // duplicate of row 2
  lines.push("not-a-date,Car A,1,40,60,yes,x,x");
  lines.push("2026-01-03,Car A,999999,40,60,yes,beyond,beyond"); // row 20001: beyond cap
  const text = lines.join("\n");
  const parsed = timed("parseCsv 20k rows", 5000, () => C.parseCsv(text));
  assert.equal(parsed.records.length, 20001);
  const { items, errors } = timed("importCsvRows 20k rows", 8000, () =>
    C.importCsvRows("fuel", parsed.records, "v1", { distanceUnit: "km", volumeUnit: "L" },
      { lines: parsed.lines, vehicles: [{ id: "v1", name: "Car A" }], existing: [] }));
  assert.equal(items.length, 19998);
  assert.ok(errors.some((e) => e.includes("duplicate")));
  assert.ok(errors.some((e) => e.includes("invalid date")));
  assert.ok(errors.some((e) => e.includes("not imported"))); // beyond 20k cap is reported, not silent
  // Re-importing the same file adds nothing (all duplicates).
  const again = timed("re-import 20k rows (all duplicates)", 8000, () =>
    C.importCsvRows("fuel", parsed.records.slice(0, 19998), "v1",
      { distanceUnit: "km", volumeUnit: "L" },
      { vehicles: [{ id: "v1", name: "Car A" }], existing: items }));
  assert.equal(again.items.length, 0);
  assert.equal(again.errors.length, 19998);
});

test("stress: hostile imports cannot break sanitize or backup validation", () => {
  const hostile = {
    app: "GarageForge",
    state: {
      settings: { currency: "__proto__", distanceUnit: "mi" },
      vehicles: [
        { id: "v1", name: "x".repeat(100000), currentOdometerKm: 1e308 },
        { id: "__proto__", name: "Proto" },
        { id: "v1", name: "duplicate id" },
        null, 42, "junk", [], { name: { nested: true } }
      ],
      fuel: Array.from({ length: 5000 }, (_, i) => ({
        id: "f" + i, vehicleId: i % 2 ? "v1" : "ghost",
        date: i % 3 ? "2026-02-30" : "2026-01-01",
        odometerKm: i % 5 ? -i : i * 100, volumeL: i % 7 ? "lots" : 40,
        totalCost: 1e308, station: "<img src=x onerror=alert(1)>".repeat(50)
      })),
      schedules: [{ vehicleId: "v1", title: "Oil", intervalMonths: -3, intervalKm: "x" }],
      documents: [{ vehicleId: "v1", type: "Insurance", title: "P", expiryDate: "9999-99-99", leadDays: 1e9 }],
      pro: { licenseKey: "GF-PRO-AAAA-AAAA-AAAA-AA" }
    }
  };
  const check = timed("validateBackup hostile", 3000, () => C.validateBackup(hostile));
  assert.equal(check.ok, true);
  assert.ok(check.dropped > 4000);
  assert.equal(check.state.settings.currency, "USD");
  assert.ok(check.state.vehicles.every((v) => v.name.length <= 80));
  assert.ok(check.state.fuel.every((f) => f.volumeL > 0 && f.odometerKm >= 0));
  assert.equal({}.polluted, undefined);
  // Deeply wrong shapes are rejected, never sanitised into an empty restore.
  for (const bad of [undefined, null, 0, "x", [], {}, { state: null }, { vehicles: "all" },
    { app: "GarageForge" }, { app: "GarageForge", state: { vehicles: [] } }])
    assert.equal(C.validateBackup(bad).ok, false, JSON.stringify(bad));
  // A genuine empty backup (exported with no vehicles) is still accepted.
  assert.equal(C.validateBackup({ app: "GarageForge", state: C.sanitizeState({}) }).ok, true);
});

test("stress: long-session arithmetic stays exact (10 years of fills)", () => {
  const entries = [];
  for (let i = 0; i < 520; i++) // weekly fills for 10 years
    entries.push({ id: "f" + i, vehicleId: "v1", date: C.addDays("2016-01-04", i * 7),
      odometerKm: i * 613, volumeL: 41.37, totalCost: 62.11, fullTank: i % 3 !== 1,
      missedPrevious: i === 260 });
  const segs = timed("fuelSegments 520 fills / 10 years", 1000, () => C.fuelSegments(entries));
  assert.ok(segs.length > 150);
  const avg = C.averageConsumption(segs);
  assert.ok(avg > 5 && avg < 9, "avg " + avg);
  for (const mode of ["L100", "kmL", "mpgUS", "mpgUK"])
    assert.ok(C.convertConsumption(avg, mode) > 0);
  // Round-trip unit conversions do not drift.
  for (let i = 0; i < 1000; i++) {
    assert.ok(Math.abs(C.kmToDist(C.distToKm(i * 1.7, "mi"), "mi") - i * 1.7) < 1e-9);
    assert.ok(Math.abs(C.litresToVol(C.volToLitres(i * 0.31, "galUK"), "galUK") - i * 0.31) < 1e-9);
  }
});

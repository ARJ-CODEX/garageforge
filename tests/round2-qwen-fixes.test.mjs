/* Round-2 Qwen4-Max review regressions (2026-12-22). Copyright (c) A.R.J.
   Evidence level E1 (unit + mock DOM/plugin slices): proves the logic
   branches. Real-phone share sheet, real Windows save picker and real
   hardware Back remain E4 NOT TESTED.
   Locks in: editors re-resolve records after a quota rollback (no false
   "saved" over a detached object), confirm dialogs defer other-tab data
   and own Back/Escape, partial-corrupt loads preserve the original,
   CSV vehicle-name round-trip and cap-after-cleaning, export-cache
   retention, and honest import-preview cap wording. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const require = createRequire(import.meta.url);
const Core = require(path.join(root, "core.js"));
const settings = { distanceUnit: "km", volumeUnit: "L" };

test("CSV: formula-guarded vehicle names round-trip to the same vehicle", () => {
  for (const name of ["=Car", "@Home", "-Truck", "+Van"]) {
    const csv = Core.toCsv(
      ["date", "vehicle", "odometer", "volume"],
      [["2026-01-01", name, 100, 40]]);
    assert.ok(csv.includes("'" + name), "export still neutralises " + name);
    const back = Core.importCsvRows("fuel", Core.parseCsv(csv).records, "other",
      settings, { vehicles: [{ id: "v1", name }] });
    assert.equal(back.errors.length, 0, name + ": " + back.errors.join("; "));
    assert.equal(back.items[0].vehicleId, "v1", name + " files under itself");
  }
});

test("CSV cap: invalid rows do not eat cap slots; unread rows are reported", () => {
  const valid = Array.from({ length: Core.LIMITS.fuel }, (_, i) => ({
    date: "2026-01-01", odometer: String(i * 10), volume: "40" }));
  const withInvalidFirst = Core.importCsvRows("fuel",
    [{ date: "bad", odometer: "1", volume: "1" }, ...valid], "v1", settings, {});
  assert.equal(withInvalidFirst.items.length, Core.LIMITS.fuel,
    "the valid row past the old slice point is still imported");
  assert.ok(withInvalidFirst.errors.some((e) => e.includes("invalid date")));
  assert.ok(!withInvalidFirst.errors.some((e) => e.includes("not imported")),
    "nothing valid was left unread");
  const over = Core.importCsvRows("fuel",
    [...valid,
     { date: "2026-01-02", odometer: "999990", volume: "40" },
     { date: "2026-01-02", odometer: "999991", volume: "40" }],
    "v1", settings, {});
  assert.equal(over.items.length, Core.LIMITS.fuel);
  assert.ok(over.errors.some((e) => e.includes("2 row(s) beyond that were not imported")),
    "rows past the valid cap are counted, never silently dropped");
});

test("CSV: every skipped line keeps its own error (preview promise)", () => {
  const bad = Array.from({ length: 1500 }, () => ({
    date: "bad", odometer: "1", volume: "1" }));
  const r = Core.importCsvRows("fuel", bad, "v1", settings, {});
  assert.equal(r.items.length, 0);
  assert.equal(r.errors.length, 1500);
  assert.match(r.errors[1499], /Line 1501:/);
});

test("editors re-resolve the edited record (quota-rollback retry cannot fake-save)", () => {
  const app = read("app.js");
  assert.doesNotMatch(app, /Object\.assign\(existing,/,
    "no editor assigns to the captured, possibly detached object");
  for (const coll of ["vehicles", "fuel", "services", "expenses", "schedules", "documents"])
    assert.match(app, new RegExp("state\\." + coll + "\\.find\\(\\(x\\) => x\\.id === existing\\.id\\)"),
      coll + " editor re-resolves its target in current state");
  assert.match(app, /no longer exists\. Close this form/,
    "a vanished record is reported instead of silently recreated/lost");
});

test("vehicle form really offers the VIN and purchase fields the guide claims", () => {
  const app = read("app.js");
  for (const label of ['field("VIN", vin)', 'field("Purchase date", purchaseDate)',
                       'field("Purchase price ("'])
    assert.ok(app.includes(label), label + " present");
  assert.match(app, /Purchase price must be 0 or more/);
  assert.ok(read("guide.js").includes("VIN, tank size and purchase details"));
  assert.ok(read("GUIDE.md").includes("VIN, fuel type, tank"));
});

test("schedule/document lead values are validated, not silently clamped", () => {
  const app = read("app.js");
  assert.match(app, /Distance interval cannot be negative/);
  assert.match(app, /Warn-days must be a whole number between 0 and 3650/);
  assert.match(app, /Warn distance must be 0 or more/);
  assert.doesNotMatch(app, /leadDays: Math\.min\(3650, Math\.max\(0,/,
    "no silent leadDays clamp remains");
});

test("multi-tab: external data defers under a confirm dialog too", () => {
  const app = read("app.js");
  const apply = app.slice(app.indexOf("function applyExternal"),
    app.indexOf('window.addEventListener("storage"'));
  assert.match(apply, /confirmState\)\) \{\s*\n\s*\/\* Also defer under a confirm dialog/,
    "state never swaps under an open confirm (delete-all cannot wipe unseen newer data)");
  assert.match(app, /pendingExternalRaw !== undefined && !modalState/,
    "confirm cleanup applies the deferred external data");
  assert.match(app, /lastKnownRaw = raw;\s*\n\s*preserveUnreadable\(raw, "Data saved by another tab/,
    "corrupt external bytes become last-known so saves are not refused forever");
});

test("partial-corrupt load preserves the original instead of silently dropping entries", () => {
  const app = read("app.js");
  assert.match(app, /return \{ state: clean, dropped \};/);
  assert.match(app, /could not be read and were left out; everything readable is shown/);
  assert.match(app, /function preserveUnreadable\(raw, message\)/);
  assert.match(app, /preservedSafe = true; preservedRaw = ""; loadWarning = "";/,
    "warning clears once the preserved copy is safely downloaded");
});

test("Back law: confirm owns Back, Capacitor delegates, browser Back guards dialogs/settings", () => {
  const app = read("app.js");
  assert.match(app, /if \(confirmState\) \{ confirmState\.cancel\(\); return true; \}/,
    "__arjBack cancels an open confirm instead of stacking exit/leaving");
  assert.match(app, /if \(window\.__arjBack\) \{ window\.__arjBack\(\); return; \}/,
    "Capacitor backButton uses the same Back law as the manual shell");
  assert.match(app, /window\.__arjAllowPopstate/);
  assert.match(app, /__arjSettingsDirty && window\.__arjSettingsDirty\(\)/,
    "browser Back/Escape cannot discard unapplied settings silently");
  assert.match(app, /history\.pushState\(\{ view \}, ""\)/,
    "guarded popstate restores the history entry");
});

test("confirm dialogs never silently drop an async action", () => {
  const app = read("app.js");
  assert.match(app, /confirmState\) \{[\s\S]{0,300}return false;/);
  assert.match(app, /Restore stopped: another dialog is open/);
  assert.match(app, /return true;\s*\n  \}\s*\n\s*\/\* ---------- form helpers/,
    "confirmDialog reports whether it was shown");
});

test("archive, mark-done and welcome-keep roll back on a failed save", () => {
  const app = read("app.js");
  assert.match(app, /if \(!ok && lastSaveFailure !== "external"\) target\.archived = before;/);
  assert.match(app, /if \(!ok && lastSaveFailure !== "external" && sch && before\) Object\.assign\(sch, before\);/);
  assert.match(app, /if \(!save\(\) && lastSaveFailure !== "external"\) state\.welcomeDismissed = before;/);
  assert.match(app, /localStorage\.removeItem\(PREV_KEY\); \} catch \(ignored\) \{\}/,
    "a failed undo mirror removes any stale snapshot instead of resurrecting it");
});

test("CSV import preview states the collection cap before confirming", () => {
  const app = read("app.js");
  assert.match(app, /const overCap = items\.length > 0 &&/);
  assert.match(app, /This import cannot be applied: GarageForge holds up to/);
  assert.match(app, /items\.length && !overCap \? "Import "/,
    "over-cap preview offers Close, not an Import that then refuses");
});

test("export cache sweep keeps recent share copies, deletes only day-old ones", async () => {
  const app = read("app.js");
  const start = app.indexOf("let exportInFlight");
  const end = app.indexOf("async function exportJson", start);
  const sandbox = {
    window: {}, toast() {}, el: () => ({ click() {}, remove() {} }),
    document: { body: { append() {} } }, Blob,
    URL: { createObjectURL: () => "blob:x", revokeObjectURL() {} },
    setTimeout: () => 0
  };
  vm.createContext(sandbox);
  vm.runInContext(app.slice(start, end) +
    "\n;this.__api = { download, sweepExportCache };", sandbox);
  const deleted = [];
  const now = Date.now();
  const plugins = { Filesystem: {
    readdir: async () => ({ files: [
      { name: "recent.json", mtime: now - 60 * 1000 },
      { name: "old.json", mtime: now - 25 * 60 * 60 * 1000 },
      { name: "unknown.json" },
      "plain-string.json"
    ] }),
    deleteFile: async ({ path: p }) => { deleted.push(p); }
  } };
  await sandbox.__api.sweepExportCache(plugins);
  assert.deepEqual(deleted, ["exports/old.json"],
    "only the day-old copy is swept; a recipient may still read recent ones");
  assert.match(app, /setTimeout\(\(\) => URL\.revokeObjectURL\(url\), 60000\)/,
    "blob URL outlives a slow large download start");
});

test("docs make no absolute re-import claim and use lockfile installs", () => {
  for (const f of ["README.md", "GUIDE.md", "guide.js"])
    assert.doesNotMatch(read(f), /can always be imported back/, f);
  assert.doesNotMatch(read("README.md"), /npm install/,
    "development instructions install from the lockfile (npm ci)");
  assert.doesNotMatch(read("guide.js"), /sort by date, odometer or cost where offered/,
    "guide does not claim sort controls that do not exist");
});

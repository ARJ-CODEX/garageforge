/* Round-1 Qwen4-Max review regressions (2026-12-22). Copyright (c) A.R.J.
   Evidence level E1 (unit + mock picker/DOM slices): proves the logic
   branches. Real-phone share sheet and real Windows save picker remain
   E4 NOT TESTED.
   Locks in: export/import ceiling symmetry, sanitize cap after cleaning,
   honest export cancel/unconfirmed on web/desktop, multi-tab undo and
   rollback guards, archived-vehicle options, staged-file completeness,
   and CI version/test gating. */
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

test("cap: invalid/duplicate entries do not eat cap slots", () => {
  const vehicles = [{ id: "bad", name: "" },
    ...Array.from({ length: 200 }, (_, i) => ({ id: "v" + i, name: "V" + i }))];
  assert.equal(Core.sanitizeState({ vehicles }).vehicles.length, 200,
    "all 200 valid vehicles kept despite a leading invalid entry");
  const dupFuel = {
    vehicles: [{ id: "v1", name: "Car" }],
    fuel: [{ id: "f0", vehicleId: "v1", date: "bad", odometerKm: 1, volumeL: 1 },
      ...Array.from({ length: 3 }, (_, i) => ({
        id: "f" + (i + 1), vehicleId: "v1", date: "2026-01-01",
        odometerKm: i, volumeL: 10 }))]
  };
  assert.equal(Core.sanitizeState(dupFuel).fuel.length, 3);
});

test("cap: own largest export fits the import ceilings", () => {
  const fuel = Array.from({ length: Core.LIMITS.fuel }, (_, i) => ({
    id: "f" + i, vehicleId: "v1", date: "2026-01-01", odometerKm: i,
    volumeL: 40, totalCost: 60, fullTank: true, station: "S", notes: "" }));
  const state = Core.sanitizeState({ vehicles: [{ id: "v1", name: "Car" }], fuel });
  assert.equal(state.fuel.length, Core.LIMITS.fuel);
  const compact = JSON.stringify({ app: "GarageForge", exportedAt: "2026-01-01", state });
  assert.ok(compact.length < Core.IMPORT_FILE_MAX_BYTES,
    "compact backup at the fuel cap fits the 64 MiB import ceiling");
  assert.ok(!read("app.js").includes("state }, null, 2)"),
    "exports are compact, not pretty-printed past the ceiling");
  assert.ok(read("app.js").includes("C.IMPORT_FILE_MAX_BYTES"),
    "file picker ceiling comes from the shared constant");
});

test("cap: CSV import accepts a full 100k-row export, reports beyond-cap rows", () => {
  const records = Array.from({ length: Core.LIMITS.fuel }, (_, i) => ({
    date: "2026-01-01", odometer: String(i * 10), volume: "40" }));
  const full = Core.importCsvRows("fuel", records, "v1", settings, {});
  assert.equal(full.items.length, Core.LIMITS.fuel);
  assert.equal(full.errors.length, 0);
  const over = Core.importCsvRows("fuel",
    [...records, { date: "2026-01-02", odometer: "999999", volume: "40" }],
    "v1", settings, {});
  assert.equal(over.items.length, Core.LIMITS.fuel);
  assert.ok(over.errors.some((e) => e.includes("not imported")),
    "the row past the cap is reported, never silently dropped");
});

test("CSV: ambiguous vehicle name is reported, formula guard round-trips", () => {
  const amb = Core.importCsvRows("fuel",
    [{ date: "2026-01-01", vehicle: "Car", odometer: "100", volume: "40" }],
    "v2", settings, { vehicles: [{ id: "v1", name: "Car" }, { id: "v2", name: "Car" }] });
  assert.equal(amb.items.length, 0);
  assert.match(amb.errors[0], /matches 2 vehicles/);
  const csv = Core.toCsv(
    ["date", "vehicle", "odometer", "volume", "total_cost", "full_tank", "missed_previous", "station", "notes"],
    [["2026-01-01", "Car", 100, 40, 60, "yes", "no", "=SUM(A1)", "@home"]]);
  assert.ok(csv.includes("'=SUM(A1)"), "export still neutralises formulas");
  const back = Core.importCsvRows("fuel", Core.parseCsv(csv).records, "v1",
    settings, { vehicles: [{ id: "v1", name: "Car" }] });
  assert.equal(back.items[0].station, "=SUM(A1)", "no apostrophe accumulates");
  assert.equal(back.items[0].notes, "@home");
});

/* ---------- web/desktop export completion (mock save picker) ---------- */
function loadDownload(windowExtra) {
  const app = read("app.js");
  const start = app.indexOf("let exportInFlight");
  const end = app.indexOf("async function exportJson", start);
  assert.ok(start > 0 && end > start, "download block found");
  const toasts = [];
  const sandbox = {
    window: windowExtra,
    toast: (msg, kind) => toasts.push([msg, kind || "success"]),
    el: () => ({ click() {}, remove() {} }),
    document: { body: { append() {} } },
    Blob, URL: { createObjectURL: () => "blob:x", revokeObjectURL() {} },
    setTimeout: () => 0
  };
  vm.createContext(sandbox);
  vm.runInContext(app.slice(start, end) + "\n;this.__api = { download };", sandbox);
  return Object.assign(sandbox.__api, { toasts });
}

test("export cancel: save-picker AbortError resolves false, honest toast", async () => {
  const abort = new Error("cancelled"); abort.name = "AbortError";
  const x = loadDownload({ showSaveFilePicker: async () => { throw abort; } });
  assert.equal(await x.download("garageforge-backup.json", "{}", "application/json"), false);
  assert.match(x.toasts[0][0], /cancelled\. Nothing was exported/);
  assert.equal(x.toasts[0][1], "error");
});

test("export success: save-picker write+close resolves true with content", async () => {
  const written = [];
  const x = loadDownload({ showSaveFilePicker: async (opts) => {
    assert.equal(opts.suggestedName, "garageforge-fuel.csv");
    return { createWritable: async () => ({
      write: async (c) => written.push(c), close: async () => written.push("closed") }) };
  } });
  assert.equal(await x.download("garageforge-fuel.csv", "a,b", "text/csv"), true);
  assert.deepEqual(written, ["a,b", "closed"]);
  assert.deepEqual(x.toasts, []);
});

test("export unconfirmed: no picker resolves null, callers never claim exported", async () => {
  const x = loadDownload({});
  assert.equal(await x.download("garageforge-backup.json", "{}", "application/json"), null);
  const app = read("app.js");
  assert.match(app, /result === null[\s\S]{0,200}download started/);
  assert.match(app, /backedUp === null[\s\S]{0,400}Did the auto-backup save\?/,
    "restore asks before replacing data on an unconfirmed auto-backup");
  assert.match(app, /lastKnownRaw !== rawAtStart/,
    "restore stops if another tab changed data during the auto-backup");
});

/* ---------- multi-tab / storage guards (source-level, E1) ---------- */
test("multi-tab: undo never overwrites newer data; external defers under a form", () => {
  const app = read("app.js");
  const apply = app.slice(app.indexOf("function applyExternal"),
    app.indexOf('window.addEventListener("storage"'));
  assert.match(apply, /undoSnapshot = null/,
    "applying another tab's data invalidates the stale undo snapshot");
  assert.match(apply, /pendingExternalRaw = raw;\s*\n\s*return false;/,
    "external data defers while a form is open instead of swapping state under it");
  assert.match(app, /JSON\.stringify\(state\) !== after\) restoreUndo\(true\)/,
    "toast Undo asks first when interim edits would be discarded");
});

test("storage-full: destructive/import/form actions roll back, success after save", () => {
  const app = read("app.js");
  assert.ok((app.match(/rollbackToSnapshot\(/g) || []).length >= 5,
    "delete/import/restore paths roll back on quota failure");
  assert.match(app, /lastSaveFailure = "quota"/);
  assert.match(app, /lastSaveFailure = "external"/);
  assert.doesNotMatch(app, /toast\("(Fill-up|Service entry|Expense|Schedule|Document) saved\."\)/,
    "editors no longer announce success before save() runs");
  assert.match(app, /if \(save\(\)\) \{\s*\n\s*saveBtn\.classList\.add\("is-success"\)/,
    "form success only after a confirmed save");
  assert.match(app, /preservedRaw && !preservedSafe/,
    "unpreserved unreadable data is never overwritten");
});

test("forms: out-of-range values rejected; archived vehicle stays selectable", () => {
  const app = read("app.js");
  for (const bound of ["C.MAX_ODO_KM", "C.MAX_VOLUME_L", "C.MAX_MONEY"])
    assert.ok(app.includes(bound), bound + " enforced in editors");
  assert.match(app, /v\.id === currentId \|\| v\.id === activeVehicleId/,
    "archived own/active vehicle remains an option (no empty select value)");
});

/* ---------- packaging / CI ---------- */
test("packaging: every script index.html loads is staged and cached offline", () => {
  const scripts = [...read("index.html").matchAll(/<script src="([^"]+)"><\/script>/g)]
    .map((m) => m[1]);
  assert.ok(scripts.includes("locale-en.js"));
  for (const f of ["desktop/scripts/stage-web.mjs", "mobile/scripts/stage-web.mjs", "sw.js"])
    for (const script of scripts)
      assert.ok(read(f).includes('"' + script + '"'), f + " includes " + script);
});

test("CI: versions stamped, failures unmasked, tag builds test-gated", () => {
  const android = read(".github/workflows/android.yml");
  assert.doesNotMatch(android, /\|\| true/, "no masked build failures");
  assert.doesNotMatch(android, /assembleRelease/,
    "no unsigned release artifact masquerading as the signed release");
  assert.match(android, /versionName/);
  assert.match(android, /mobile\/package\.json/);
  for (const f of [".github/workflows/android.yml", ".github/workflows/windows.yml"])
    assert.match(read(f), /node --test/, f + " runs tests before building");
  assert.match(read(".github/workflows/test.yml"), /npm ci/,
    "test workflow installs from the lockfile like the others");
  const versions = [".", "mobile", "desktop"].map((d) =>
    JSON.parse(read(path.join(d, "package.json"))).version);
  assert.ok(versions.every((v) => v === versions[0]),
    "root/mobile/desktop versions agree: " + versions.join(", "));
});

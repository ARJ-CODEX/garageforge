/* Round-3 Qwen review regressions (2026-12-22). Copyright (c) A.R.J.
   Evidence level E1 (unit + mock DOM slices): proves the logic branches.
   Real-phone/WebView storage quota and file picker remain E4 NOT TESTED.
   Findings as briefed: M1 large-import silent deletion, M2 image-decode
   memory guard, M3 decode concurrency. Verified against source:
   GarageForge has NO photo/image feature and no image decode path at all
   (receipt attachments are listed as planned only), and no 7 MB import
   cap (files over 64 MB are refused before reading). The real M1 core:
   unknown/photo data in a backup was stripped silently, a collection of
   the wrong type was not counted as dropped, and a state at the record
   caps serialises to ~7.5 MiB -- past typical ~5 MiB device storage --
   with no warning before restore. The real M3 core: import files (up to
   64 MB each) could be read/parsed concurrently. Those are fixed and
   locked in here; no dead decode code was added for a feature that does
   not exist. */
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

test("M1: import past a record cap reports exact dropped counts, keeps the cap", () => {
  const vehicles = Array.from({ length: Core.LIMITS.vehicles + 3 }, (_, i) => ({
    id: "v" + i, name: "Car " + i }));
  const fuel = Array.from({ length: 5 }, (_, i) => ({
    id: "f" + i, vehicleId: "v0", date: "2026-01-01",
    odometerKm: 100 + i, volumeL: 40 }));
  fuel.push({ id: "bad", vehicleId: "ghost", date: "2026-01-01",
    odometerKm: 1, volumeL: 1 });
  const r = Core.validateBackup({ settings: {}, vehicles, fuel });
  assert.equal(r.ok, true);
  assert.equal(r.counts.vehicles, Core.LIMITS.vehicles, "kept exactly at cap");
  assert.equal(r.droppedByCollection.vehicles, 3, "over-cap vehicles counted");
  assert.equal(r.droppedByCollection.fuel, 1, "unknown-vehicle fuel counted");
  assert.equal(r.dropped, 4);
  const app = read("app.js");
  assert.match(app, /droppedByCollection/, "preview shows the per-collection breakdown");
  assert.match(app, /will be dropped \(invalid, duplicate, unknown vehicle/);
});

test("M1: photos/unknown data and unreadable lists are reported, never silently deleted", () => {
  const r = Core.validateBackup({
    settings: {},
    vehicles: [{ id: "v1", name: "A", photo: "data:image/jpeg;base64,AAAA" }],
    fuel: "not-a-list",
    photos: [{ id: "p1" }, { id: "p2" }, { id: "p3" }],
    documents: [{ id: "d1", vehicleId: "v1", title: "Insurance",
      attachments: ["receipt.jpg"] }]
  });
  assert.equal(r.ok, true);
  assert.deepEqual(r.ignoredCollections, [{ key: "photos", count: 3 }]);
  assert.equal(r.ignoredPhotoFields, 1, "vehicle photo counted (no storage for it)");
  assert.equal(r.droppedAttachments, 1, "invalid document attachment reported, not silent");
  assert.deepEqual(r.unreadableCollections, ["fuel"]);
  assert.equal(r.droppedByCollection.fuel, 1, "wrong-type list counts as dropped");
  assert.equal(r.counts.vehicles, 1, "the vehicle itself still imports");
  assert.equal(r.counts.documents, 1, "the document itself still imports");
  const app = read("app.js");
  assert.match(app, /has no storage for; they will NOT be imported/);
  assert.match(app, /droppedAttachments/, "preview reports dropped attachments");
  assert.match(app, /could not be read at all and will be left out/);
});

test("M1: a stored-size import past typical device quota warns before confirming, deletes nothing", () => {
  const fuel = Array.from({ length: 10000 }, (_, i) => ({
    id: "f" + i, vehicleId: "v1", date: "2026-01-01",
    odometerKm: i, volumeL: 40, notes: "x".repeat(500) }));
  const r = Core.validateBackup({
    settings: {}, vehicles: [{ id: "v1", name: "A" }], fuel });
  assert.equal(r.ok, true);
  assert.ok(r.storedChars > Core.LARGE_STATE_WARN_CHARS,
    "fixture really is past the warning threshold: " + r.storedChars);
  assert.match(r.sizeWarning, /may exceed this device's storage limit/);
  assert.match(r.sizeWarning, /nothing is partially imported and no records are deleted to make room/);
  assert.equal(r.counts.fuel, 10000, "warning only: no records trimmed to fit");
  assert.equal(r.dropped, 0);
  assert.equal(Core.storageSizeWarning(Core.LARGE_STATE_WARN_CHARS), "",
    "at the threshold there is no warning");
  assert.match(Core.storageSizeWarning(Core.LARGE_STATE_WARN_CHARS + 1),
    /MB when stored/);
  const app = read("app.js");
  assert.match(app, /if \(check\.sizeWarning\) lines\.push\(check\.sizeWarning\);/,
    "JSON restore preview carries the warning");
  assert.match(app, /C\.storageSizeWarning\(C\.serializedChars\(state\) \+ JSON\.stringify\(items\)\.length\)/,
    "CSV import preview warns on the resulting stored size too");
  assert.match(app, /Restore not saved: storage is full or unavailable, so /,
    "a quota-failed restore still rolls back and says so (neighbour behaviour)");
});

test("M1 neighbour: an ordinary backup imports with no warning and no drops", () => {
  const good = Core.validateBackup({ app: "GarageForge",
    exportedAt: "2026-12-16", state: Core.sampleState("2026-12-16") });
  assert.equal(good.ok, true);
  assert.equal(good.dropped, 0);
  assert.deepEqual(good.ignoredCollections, []);
  assert.equal(good.ignoredPhotoFields, 0);
  assert.deepEqual(good.unreadableCollections, []);
  assert.equal(good.sizeWarning, "");
});

test("M2: attachment reads are bounded before reading; large imports refused before reading", () => {
  const appSrc = read("app.js");
  assert.doesNotMatch(appSrc, /createImageBitmap|drawImage|getContext\(/,
    "no canvas decode path; attachments are stored as bounded data URLs");
  const att = appSrc.slice(appSrc.indexOf("function attachmentField"),
    appSrc.indexOf("function viewAttachment"));
  assert.ok(att.indexOf("file.size > C.ATTACHMENT_LIMITS.perFileBytes") <
    att.indexOf("reader.readAsDataURL(file)"),
    "per-file attachment ceiling refuses before the file is read");
  assert.ok(att.indexOf("ATTACHMENT_TYPES, file.type") <
    att.indexOf("reader.readAsDataURL(file)"),
    "attachment type is checked before reading");
  const app = read("app.js");
  const pick = app.slice(app.indexOf("function pickFile"),
    app.indexOf("/* Preview dialog"));
  assert.ok(pick.indexOf("file.size > C.IMPORT_FILE_MAX_BYTES") <
    pick.indexOf("file.text()"),
    "the 64 MB ceiling refuses the file before it is read into memory");
  assert.match(pick, /MB and was not imported/);
});

test("M3: at most one import file is read at a time; the guard releases after read and after failure", async () => {
  const app = read("app.js");
  const start = app.indexOf("let importReadInFlight");
  const end = app.indexOf("/* Preview dialog", start);
  const toasts = [];
  const inputs = [];
  const sandbox = {
    C: Core,
    toast: (msg, kind) => toasts.push({ msg, kind }),
    $: () => null,
    el: () => {
      const input = { files: [], _change: null,
        addEventListener: (ev, fn) => { if (ev === "change") input._change = fn; },
        click() {} };
      inputs.push(input);
      return input;
    }
  };
  vm.createContext(sandbox);
  vm.runInContext(app.slice(start, end) + "\n;this.__pickFile = pickFile;", sandbox);
  const deferred = () => {
    let resolve, reject;
    const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
    return { promise, resolve, reject };
  };
  const choose = (name, textPromise) => {
    const got = [];
    sandbox.__pickFile(".json", (t) => got.push(t));
    const input = inputs[inputs.length - 1];
    input.files = [{ name, size: 10, text: () => textPromise }];
    input._change();
    return got;
  };

  const first = deferred();
  const gotFirst = choose("a.json", first.promise);
  const second = deferred();
  const gotSecond = choose("b.json", second.promise);
  assert.ok(toasts.some((t) => t.kind === "error" &&
    /Another import file is still being read/.test(t.msg) &&
    /Nothing was imported/.test(t.msg)),
    "concurrent large-file read is refused honestly, not queued silently");
  first.resolve("{}");
  await first.promise;
  await Promise.resolve();
  assert.deepEqual(gotFirst, ["{}"], "first import still delivered");
  assert.deepEqual(gotSecond, [], "refused import delivered nothing");

  const failing = deferred();
  choose("c.json", failing.promise);
  failing.reject(new Error("read failed"));
  await failing.promise.catch(() => {});
  await Promise.resolve();
  assert.ok(toasts.some((t) => /Could not read that file/.test(t.msg)));
  const after = deferred();
  const gotAfter = choose("d.json", after.promise);
  after.resolve("[]");
  await after.promise;
  await Promise.resolve();
  assert.deepEqual(gotAfter, ["[]"],
    "guard released after success and after failure: imports are not wedged");
});

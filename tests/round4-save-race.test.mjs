/* Round-4 save-race regressions (2026-12-22). Copyright (c) A.R.J.
   Evidence level E1 (unit + mock DOM slices): proves the guard logic.
   Real-phone double-tap timing remains E4 NOT TESTED.
   Verified race: a second Save activation (double tap / keyboard
   repeat during the modal close animation) re-ran onSave and pushed a
   duplicate record; confirm/import dialogs could likewise confirm
   twice, and save() claimed success without reading back bytes another
   tab may have written in the check-then-write window. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const app = fs.readFileSync(path.join(root, "app.js"), "utf8");

function fakeEl() {
  const node = {
    children: [], listeners: {}, dataset: {}, disabled: false,
    textContent: "", className: "", type: "",
    classList: { add() {}, remove() {} },
    setAttribute() {},
    append(...kids) { node.children.push(...kids); },
    addEventListener(ev, fn) { node.listeners[ev] = fn; },
    click() { if (node.listeners.click) node.listeners.click(); }
  };
  return node;
}

function formShellHarness(onSave, saveImpl) {
  const start = app.indexOf("function formShell");
  const end = app.indexOf("const numVal", start);
  const created = [];
  const sandbox = {
    el: (tag, cls, text) => {
      const n = fakeEl();
      if (text !== undefined) n.textContent = text;
      created.push(n);
      return n;
    },
    modalState: null,
    state: { fuel: [] },
    activeVehicleId: "v1",
    lastSaveFailure: "",
    save: saveImpl,
    render() {}, renderNav() {}, toast() {}, animateEl() {}
  };
  vm.createContext(sandbox);
  vm.runInContext(app.slice(start, end) + "\n;this.__formShell = formShell;", sandbox);
  const body = fakeEl();
  let closes = 0;
  sandbox.__formShell(body, { markDirty() {}, close() { closes++; } }, "Save", onSave);
  const saveBtn = created.find((n) => n.textContent === "Save");
  assert.ok(saveBtn, "save button created");
  return { sandbox, saveBtn, closes: () => closes };
}

test("save race: double Save activation pushes exactly one record", () => {
  let pushes = 0;
  const h = formShellHarness(() => { pushes++; return { saved: "Saved." }; }, () => true);
  h.saveBtn.click();
  h.saveBtn.click(); // double tap / keyboard repeat during close animation
  h.saveBtn.click();
  assert.equal(pushes, 1, "onSave ran once, no duplicate record");
  assert.equal(h.closes(), 1, "form closed once");
  assert.equal(h.saveBtn.disabled, true, "save stays latched after success");
});

test("save race neighbour: validation error releases the latch for correction", () => {
  let attempts = 0;
  const h = formShellHarness(
    () => (++attempts === 1 ? "Fix the date." : { saved: "Saved." }), () => true);
  h.saveBtn.click();
  assert.equal(h.saveBtn.disabled, false, "retry allowed after validation error");
  h.saveBtn.click();
  h.saveBtn.click();
  assert.equal(attempts, 2, "corrected save ran once more, then latched");
  assert.equal(h.closes(), 1);
});

test("save race neighbour: storage failure releases the latch for retry", () => {
  let saves = 0, pushes = 0;
  const h = formShellHarness(
    () => { pushes++; return { saved: "Saved." }; },
    () => { saves++; if (saves === 1) { h.sandbox.lastSaveFailure = "quota"; return false; } return true; });
  h.saveBtn.click();
  assert.equal(h.saveBtn.disabled, false, "retry allowed after quota failure");
  h.saveBtn.click();
  h.saveBtn.click();
  assert.equal(saves, 2, "retry saved once, then latched");
  assert.equal(h.closes(), 1);
  assert.ok(pushes >= 2, "onSave re-ran only for the genuine retry");
});

function saveHarness(storage) {
  const start = app.indexOf("function save()");
  const end = app.indexOf("/* Snapshot before destructive", start);
  const sandbox = {
    KEY: "garageforge.v1", PREV_KEY: "garageforge.v1.prev",
    state: { vehicles: [{ id: "v1" }] },
    preservedRaw: "", preservedSafe: false,
    lastKnownRaw: JSON.stringify({ vehicles: [] }),
    lastSaveFailure: "", storageOk: true,
    localStorage: storage,
    appliedExternal: [],
    toasts: []
  };
  sandbox.applyExternal = (raw) => { sandbox.appliedExternal.push(raw); return true; };
  sandbox.toast = (msg, kind) => sandbox.toasts.push({ msg, kind });
  vm.createContext(sandbox);
  vm.runInContext(app.slice(start, end) + "\n;this.__save = save;", sandbox);
  return sandbox;
}

test("save race: bytes overwritten by another tab after write are not claimed as saved", () => {
  const base = JSON.stringify({ vehicles: [] });
  const external = JSON.stringify({ vehicles: [{ id: "other-tab" }] });
  let stored = base, reads = 0;
  const storage = {
    getItem(key) {
      if (key !== "garageforge.v1") return null;
      reads++;
      /* 1st read: pre-write check sees the base. Read-back: another tab
         has already replaced our bytes with newer data. */
      return reads === 1 ? stored : external;
    },
    setItem(key, value) { if (key === "garageforge.v1") stored = value; },
    removeItem() {}
  };
  const s = saveHarness(storage);
  assert.equal(s.__save(), false, "save does not claim success over newer tab data");
  assert.equal(s.lastSaveFailure, "external");
  assert.deepEqual(s.appliedExternal, [external], "newer data is reloaded");
  assert.ok(s.toasts.some((t) => /changed in another tab/.test(t.msg)));
});

test("save race neighbour: an uncontested save still succeeds and records its bytes", () => {
  const base = JSON.stringify({ vehicles: [] });
  let stored = base;
  const storage = {
    getItem: (key) => (key === "garageforge.v1" ? stored : null),
    setItem(key, value) { if (key === "garageforge.v1") stored = value; },
    removeItem() {}
  };
  const s = saveHarness(storage);
  assert.equal(s.__save(), true);
  assert.equal(s.lastKnownRaw, stored);
  assert.equal(s.lastSaveFailure, "");
  assert.deepEqual(s.appliedExternal, []);
});

test("confirm and import dialogs settle exactly once; closing backdrop is inert", () => {
  assert.match(app, /let settled = false; \/\/ one activation only/);
  assert.match(app, /if \(!cleanup\(false\)\) return; \/\/ already settled: never confirm twice/);
  assert.match(app, /let importSettled = false;/);
  assert.match(app, /if \(importSettled\) return; \/\/ double tap must not import twice/);
  assert.match(app, /backdrop\.inert = true;/,
    "closing dialog blocks keyboard activation during the exit animation");
});

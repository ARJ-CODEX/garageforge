/* Pre-dump hardening regressions (2026-12-22). Copyright (c) A.R.J.
   Evidence level E1 (mock bridge / fake DOM): proves the export, modal
   and cap logic branches. Real-phone share sheet remains E4 NOT TESTED.
   Locks in: Android export via Capacitor Filesystem + Share files:[uri]
   (blob a[download] saves nothing in the WebView shell), success only
   after hand-off, honest cancel/failure, restore gating on the
   auto-backup, modal focus trap / inert / scroll lock / single confirm,
   collection-cap guards, and reproducible lockfiles + npm ci. */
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

/* ---------- Android export (mock Capacitor bridge) ---------- */
function loadExport({ native = true, plugins, arjNative = false } = {}) {
  const app = read("app.js");
  const start = app.indexOf("let exportInFlight");
  const end = app.indexOf("async function exportCsv", start);
  assert.ok(start > 0 && end > start, "export block found");
  const toasts = [], anchors = [];
  const window = {};
  if (native) window.Capacitor = { isNativePlatform: () => true, Plugins: plugins };
  if (arjNative) window.ArjNative = { exitApp() {} };
  const sandbox = {
    window,
    toast: (msg, kind) => toasts.push([msg, kind || "success"]),
    el: (tag) => {
      const a = { tag, click() { this.clicked = true; }, remove() {} };
      anchors.push(a); return a;
    },
    document: { body: { append() {} } },
    Blob, URL: { createObjectURL: () => "blob:x", revokeObjectURL() {} },
    setTimeout: () => 0,
    today: () => "2026-12-22",
    state: { vehicles: [] }
  };
  vm.createContext(sandbox);
  vm.runInContext(app.slice(start, end) +
    "\n;this.__api = { download, exportJson };", sandbox);
  return Object.assign(sandbox.__api, { toasts, anchors });
}
function mockPlugins(shareImpl, writeImpl) {
  const calls = [];
  return { calls, plugins: {
    Filesystem: {
      readdir: async () => ({ files: [{ name: "old-export.json",
        mtime: Date.now() - 25 * 60 * 60 * 1000 }] }),
      writeFile: async (a) => { calls.push(["write", a]);
        if (writeImpl) return writeImpl(a);
        return { uri: "file:///cache/" + a.path }; },
      deleteFile: async (a) => { calls.push(["delete", a]); }
    },
    Share: { share: async (a) => { calls.push(["share", a]); return shareImpl && shareImpl(a); } }
  } };
}

test("native export writes cache file and shares files:[uri], success after hand-off", async () => {
  const { calls, plugins } = mockPlugins();
  const x = loadExport({ plugins });
  assert.equal(await x.download("garageforge-backup-2026-12-22.json", "{}", "application/json"), true);
  const write = calls.find((c) => c[0] === "write")[1];
  assert.match(write.path, /^exports\/garageforge-backup-2026-12-22-.+\.json$/,
    "unique cache path keeps the friendly name");
  assert.equal(write.directory, "CACHE"); assert.equal(write.encoding, "utf8");
  assert.equal(write.data, "{}");
  const share = calls.find((c) => c[0] === "share")[1];
  assert.equal(share.files.length, 1);
  assert.equal(share.files[0], "file:///cache/" + write.path);
  assert.equal(share.url, undefined, "Share.share url:file:// is forbidden");
  assert.ok(calls.some((c) => c[0] === "delete" && c[1].path === "exports/old-export.json"),
    "stranded earlier export copy swept");
  assert.deepEqual(x.toasts, [], "no error toast on success");
  assert.equal(x.anchors.length, 0, "no blob anchor on native");
});

test("native export cancel/failure resolves false, honest toast, cache copy removed", async () => {
  const cancelled = mockPlugins(() => { throw new Error("cancelled"); });
  const x = loadExport({ plugins: cancelled.plugins });
  assert.equal(await x.download("garageforge-fuel.csv", "a,b", "text/csv"), false);
  assert.match(x.toasts[0][0], /cancelled or could not be saved/);
  assert.equal(x.toasts[0][1], "error");
  const write = cancelled.calls.find((c) => c[0] === "write")[1];
  assert.ok(cancelled.calls.some((c) => c[0] === "delete" && c[1].path === write.path),
    "temporary copy deleted after cancel");

  const failed = mockPlugins(null, () => { throw new Error("disk full"); });
  const y = loadExport({ plugins: failed.plugins });
  assert.equal(await y.download("garageforge-fuel.csv", "a,b", "text/csv"), false);
  assert.ok(!failed.calls.some((c) => c[0] === "share"), "no share after failed write");
  assert.match(y.toasts[0][0], /Nothing was exported/);
});

test("manual shell without save plugins fails honestly instead of fake blob success", async () => {
  const x = loadExport({ native: false, arjNative: true });
  assert.equal(await x.download("garageforge-backup.json", "{}", "application/json"), false);
  assert.match(x.toasts[0][0], /not available in this Android build/);
  assert.equal(x.anchors.length, 0, "blob download never attempted in the shell");
});

test("web/desktop blob download is unconfirmed (null), never fake success; double export is refused", async () => {
  const web = loadExport({ native: false });
  assert.equal(await web.download("garageforge-fuel.csv", "a,b", "text/csv"), null,
    "blob download completion/cancel cannot be detected");
  assert.equal(web.anchors[0].download, "garageforge-fuel.csv");
  assert.equal(web.anchors[0].clicked, true);

  let releaseShare;
  const slow = mockPlugins(() => new Promise((r) => { releaseShare = r; }));
  const x = loadExport({ plugins: slow.plugins });
  const first = x.download("a.json", "{}", "application/json");
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(await x.download("b.json", "{}", "application/json"), false,
    "second export refused while one is in flight");
  releaseShare();
  assert.equal(await first, true);
  assert.equal(slow.calls.filter((c) => c[0] === "write").length, 1);
});

test("exportJson claims success only after a real hand-off", async () => {
  const ok = mockPlugins();
  const a = loadExport({ plugins: ok.plugins });
  await a.exportJson();
  assert.deepEqual(a.toasts, [["Backup exported. Keep the file somewhere safe.", "success"]]);
  const cancelled = mockPlugins(() => { throw new Error("cancelled"); });
  const b = loadExport({ plugins: cancelled.plugins });
  await b.exportJson();
  assert.ok(!b.toasts.some((t) => /Backup exported/.test(t[0])),
    "no success toast after a cancelled share");
});

test("restore is gated on the confirmed auto-backup; no Share url anywhere", () => {
  const app = read("app.js");
  const gate = app.indexOf("backedUp === false");
  const replace = app.indexOf("state = incoming;", gate);
  assert.ok(gate > 0 && replace > gate, "auto-backup check precedes replacing state");
  assert.match(app.slice(gate, replace), /Restore stopped/);
  assert.doesNotMatch(app, /Share\.share\(\{[^}]*\burl:/);
  const mobile = JSON.parse(read("mobile/package.json"));
  assert.ok(mobile.dependencies["@capacitor/filesystem"], "filesystem plugin declared");
  assert.ok(mobile.dependencies["@capacitor/share"], "share plugin declared");
  assert.equal(mobile.dependencies["@capacitor/filesystem"].split(".")[0],
    mobile.dependencies["@capacitor/core"].split(".")[0], "plugin major matches core");
});

/* ---------- modal framework (fake DOM) ---------- */
class FakeEl {
  constructor(tag, doc) {
    this.tagName = tag.toUpperCase(); this.doc = doc; this.children = [];
    this.dataset = {}; this.style = {}; this.listeners = {}; this.attrs = {};
    this.parent = null; this.isConnected = true; this.disabled = false;
    const set = new Set();
    this.classList = { add: (c) => set.add(c), remove: (c) => set.delete(c),
      contains: (c) => set.has(c) };
  }
  append(...nodes) { for (const n of nodes) { n.parent = this; this.children.push(n); } }
  remove() { if (this.parent) this.parent.children =
    this.parent.children.filter((c) => c !== this); this.parent = null; }
  setAttribute(k, v) { this.attrs[k] = v; }
  getAttribute(k) { return this.attrs[k]; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  dispatch(type, e = {}) { for (const fn of this.listeners[type] || []) fn(e); }
  focus() { this.doc.activeElement = this; }
  contains(node) { return node === this || this.children.some((c) => c.contains(node)); }
  descendants() { return this.children.flatMap((c) => [c, ...c.descendants()]); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  querySelectorAll(sel) {
    const tags = sel.split(",").map((s) => s.trim().split(/[:[]/)[0].toUpperCase());
    return this.descendants().filter((n) => tags.includes(n.tagName) && !n.disabled &&
      !(sel.includes("aria-label='Close'") && n.getAttribute("aria-label") === "Close"));
  }
}
function loadModal() {
  const app = read("app.js");
  const start = app.indexOf("let modalState = null;");
  const end = app.indexOf("/* ---------- form helpers", start);
  assert.ok(start > 0 && end > start, "modal block found");
  const doc = { activeElement: null, body: { style: {} }, listeners: {},
    addEventListener(type, fn) { this.listeners[type] = fn; } };
  const modalRoot = new FakeEl("div", doc), appEl = new FakeEl("div", doc);
  const sandbox = {
    document: doc,
    $: (sel) => sel === "#modalRoot" ? modalRoot : sel === "#app" ? appEl : null,
    el: (tag, cls, text) => { const n = new FakeEl(tag, doc);
      n.className = cls || ""; if (text !== undefined) n.textContent = text; return n; },
    reducedMotion: () => true, renderNav() {}, applyExternal() {},
    pendingExternalRaw: undefined, historyStack: []
  };
  vm.createContext(sandbox);
  vm.runInContext(app.slice(start, end) +
    "\n;this.__api = { openModal, closeModal, confirmDialog," +
    " get modalState() { return modalState; }, get confirmState() { return confirmState; } };",
    sandbox);
  const key = (k, shiftKey = false) => {
    const e = { key: k, shiftKey, prevented: false,
      preventDefault() { this.prevented = true; } };
    doc.listeners.keydown(e); return e;
  };
  return Object.assign(sandbox.__api, { doc, modalRoot, appEl, key, FakeEl });
}

test("dirty form: Escape opens one discard confirm, Escape again cancels only it", () => {
  const m = loadModal();
  let api;
  m.openModal("Edit", (body, a) => { api = a;
    const input = new m.FakeEl("input", m.doc); body.append(input); });
  assert.equal(m.appEl.inert, true, "background inert while modal open");
  assert.equal(m.doc.body.style.overflow, "hidden", "scroll locked");
  api.markDirty();
  m.key("Escape");
  assert.ok(m.confirmState, "discard confirm open");
  assert.equal(m.modalRoot.children.length, 2);
  m.key("Escape"); // must cancel the confirm, not stack another
  assert.equal(m.confirmState, null);
  assert.ok(m.modalState, "dirty form still open");
  assert.equal(m.modalRoot.children.length, 1, "no stacked confirm");
  m.key("Escape");
  assert.ok(m.confirmState, "discard confirm reopens once");
  const buttons = m.confirmState.modal.descendants()
    .filter((n) => n.tagName === "BUTTON");
  buttons[1].dispatch("click"); // Discard changes
  assert.equal(m.modalState, null);
  assert.equal(m.confirmState, null);
  assert.equal(m.appEl.inert, false, "inert released");
  assert.equal(m.doc.body.style.overflow, "", "scroll unlocked");
});

test("modal traps Tab at both ends; confirm dialogs never stack", () => {
  const m = loadModal();
  m.openModal("Edit", (body) => {
    body.append(new m.FakeEl("input", m.doc), new m.FakeEl("button", m.doc));
  });
  const focusable = m.modalState.modal.descendants()
    .filter((n) => ["BUTTON", "INPUT"].includes(n.tagName));
  const last = focusable[focusable.length - 1];
  last.focus();
  assert.equal(m.key("Tab").prevented, true, "Tab at last wraps");
  assert.equal(m.doc.activeElement, focusable[0]);
  assert.equal(m.key("Tab", true).prevented, true, "Shift+Tab at first wraps");
  assert.equal(m.doc.activeElement, last);
  m.confirmDialog("Sure?", "Really?", "Yes", () => {});
  m.confirmDialog("Again?", "Stacked?", "Yes", () => {});
  assert.equal(m.modalRoot.children.length, 2, "only one confirm over the form");
});

/* ---------- collection caps ---------- */
test("cap guards refuse before sanitize would truncate on reload", () => {
  assert.equal(Core.wouldExceedCap("vehicles", 199, 1), false);
  assert.equal(Core.wouldExceedCap("vehicles", 200, 1), true);
  assert.equal(Core.wouldExceedCap("fuel", 99999, 1), false);
  assert.equal(Core.wouldExceedCap("fuel", 90000, 20000), true);
  assert.equal(Core.wouldExceedCap("nope", 10 ** 9, 1), false);
  const many = { vehicles: Array.from({ length: 201 }, (_, i) =>
    ({ id: "v" + i, name: "V" + i })) };
  assert.equal(Core.sanitizeState(many).vehicles.length, Core.LIMITS.vehicles);
  const app = read("app.js");
  for (const coll of Object.keys(Core.LIMITS))
    assert.ok(app.includes(`wouldExceedCap("${coll}"`) ||
      app.includes("wouldExceedCap(kind"), coll + " add path guarded");
});

/* ---------- reproducible build ---------- */
for (const dir of [".", "mobile", "desktop"]) {
  test(`lockfile in sync: ${dir}`, () => {
    const pkg = JSON.parse(read(path.join(dir, "package.json")));
    const lock = JSON.parse(read(path.join(dir, "package-lock.json")));
    assert.equal(lock.lockfileVersion, 3);
    assert.equal(lock.name, pkg.name);
    assert.equal(lock.version, pkg.version);
    assert.deepEqual(lock.packages[""].dependencies || {}, pkg.dependencies || {});
    assert.deepEqual(lock.packages[""].devDependencies || {}, pkg.devDependencies || {});
    for (const dep of [...Object.keys(pkg.dependencies || {}),
                       ...Object.keys(pkg.devDependencies || {})]) {
      const entry = lock.packages["node_modules/" + dep];
      assert.ok(entry && /^\d+\.\d+\.\d+/.test(entry.version), dep + " pinned");
      assert.ok(entry.resolved && entry.integrity, dep + " resolved+integrity");
    }
  });
}
test("CI installs from lockfiles; gitignore hides secrets, not lockfiles", () => {
  for (const f of [".github/workflows/android.yml", ".github/workflows/windows.yml"]) {
    assert.match(read(f), /run: npm ci/);
    assert.doesNotMatch(read(f), /run: npm install/);
  }
  const ignore = read(".gitignore");
  for (const pat of ["node_modules/", "*.keystore", "*.jks", ".env"])
    assert.ok(ignore.includes(pat), ".gitignore covers " + pat);
  assert.doesNotMatch(ignore, /package-lock/, "lockfiles stay committable");
  assert.match(read("sw.js"), /garageforge-v10/, "SW cache moved with shipped app.js");
});

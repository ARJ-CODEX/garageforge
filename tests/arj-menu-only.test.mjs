/* A.R.J links menu-only placement regressions. Copyright (c) A.R.J.
   Phone: no icons/copy row above the bottom nav and no footer bar; the
   set lives in Settings -> About. Desktop: side rail set only. Exactly
   one set visible in every state. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");

test("no A.R.J footer bar element or style exists in any state", () => {
  assert.doesNotMatch(read("index.html"), /arj-footer/);
  assert.doesNotMatch(read("style.css"), /arj-footer/);
  assert.equal((read("index.html").match(/class="arj-links"/g) || []).length, 1,
    "only the desktop rail set is in the static HTML");
});

test("phone hides the rail set and shows the Settings panel set", () => {
  const css = read("style.css");
  const phone = css.slice(css.lastIndexOf("@media(max-width:820px)"));
  assert.match(phone, /#rail>\.arj-links,#rail>\.arj-copy\{display:none\}/);
  assert.match(phone, /\.arj-panel-links\{display:block/);
  assert.doesNotMatch(phone, /order:-2|142px|152px/,
    "reclaimed icons strip must not reserve modal/toast space");
  assert.match(css, /\.arj-panel-links\{display:none\}/,
    "desktop hides the panel copy so only the rail set shows");
});

test("Settings About panel builds the three icons plus copy", () => {
  const app = read("app.js");
  assert.match(app, /arj-panel-links/);
  assert.match(app, /railLinks\.cloneNode\(true\)/);
  assert.match(app, /"© A\.R\.J"/);
  assert.doesNotMatch(app + read("guide.js"), /at the bottom of the app/);
});

/* Stage the shared app code into desktop/www so the packaged Electron app
   contains its own copy. Copyright (c) A.R.J.
   (Previously electron-builder was pointed at ../ files while main.js
   loaded ../index.html, which does not exist inside the packaged app.) */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const www = path.join(root, "desktop", "www");
const files = ["index.html", "style.css", "core.js", "guide.js", "app.js",
  "manifest.webmanifest", "locale-en.js", "icon.svg", "icon-192.png", "icon-512.png",
  "icon-maskable-512.png", "apple-touch-icon.png", "favicon.ico", "arj-home.webp", "arj-donate.webp"];
fs.rmSync(www, { recursive: true, force: true });
fs.mkdirSync(www, { recursive: true });
for (const f of files) fs.copyFileSync(path.join(root, f), path.join(www, f));
console.log(`Staged ${files.length} files into desktop/www`);

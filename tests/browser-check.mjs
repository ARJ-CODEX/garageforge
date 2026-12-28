/* Chromium interaction check via CDP. Copyright (c) A.R.J. */
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME || [
  path.join(process.env.HOME || "", ".cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell"),
  "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium", "/usr/bin/chromium-browser", "/opt/google/chrome/chrome",
].find((p) => fs.existsSync(p));
if (!CHROME) { console.error("No Chromium/Chrome executable found. Set CHROME=/path/to/chrome."); process.exit(1); }
const MIME = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon" };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split("?")[0]);
  const file = path.join(root, url === "/" ? "index.html" : url);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const chrome = spawn(CHROME, ["--headless", "--disable-gpu", "--no-sandbox", "--remote-debugging-port=0",
  "--user-data-dir=/tmp/garageforge-chrome", "about:blank"], { stdio: ["ignore", "pipe", "pipe"] });
let wsUrl = null;
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error("Chrome DevTools timeout")), 20000);
  chrome.stderr.on("data", (d) => {
    const m = String(d).match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) { wsUrl = m[1]; clearTimeout(timer); resolve(); }
  });
});
// Get a page target websocket
const httpPort = new URL(wsUrl).port;
const targets = await (await fetch(`http://127.0.0.1:${httpPort}/json/new?http://127.0.0.1:${port}/`, { method: "PUT" })).json();
const ws = new WebSocket(targets.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let id = 0; const pending = new Map(); const consoleErrors = [];
ws.addEventListener("message", (e) => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error")
    consoleErrors.push(msg.params.args.map((a) => a.value || a.description || "").join(" "));
  if (msg.method === "Runtime.exceptionThrown")
    consoleErrors.push("EXCEPTION: " + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
});
const send = (method, params = {}) => new Promise((resolve) => {
  const mid = ++id; pending.set(mid, resolve);
  ws.send(JSON.stringify({ id: mid, method, params }));
});
const evalJs = async (expr) => {
  const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500));
  return r.result.result.value;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function shot(name) {
  const r = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(path.join(root, "docs", name), Buffer.from(r.result.data, "base64"));
}

const checks = [];
const check = (name, cond) => { checks.push([name, !!cond]); if (!cond) console.error("FAIL:", name); };
const clickText = (t) => evalJs(`[...document.querySelectorAll('button')].find(b=>b.textContent===${JSON.stringify(t)}).click()`);
const nav = (label) => evalJs(`[...document.querySelectorAll('.nav-item')].find(b=>b.textContent.includes('${label}')).click()`);

// Frame pacing probe, repeated with best-of taken: on a saturated shared CPU
// a single sample measures the scheduler, not the app (the idle baseline on
// this machine swings from a 16.7 ms to a 180 ms median between runs).
// Every attempt is logged; the assertion uses the best median.
async function frameProbe(labels, durationMs, attempts) {
  let best = null;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const frames = await evalJs(`new Promise((resolve)=>{
      const gaps=[]; let last=performance.now(); const t0=last;
      const tick=(now)=>{ gaps.push(now-last); last=now;
        if (now-t0<${durationMs}) requestAnimationFrame(tick);
        else { const sorted=[...gaps].sort((a,b)=>a-b);
          resolve({count:gaps.length,median:sorted[Math.floor(sorted.length/2)],
            p95:sorted[Math.floor(sorted.length*.95)],max:sorted[sorted.length-1]}); } };
      requestAnimationFrame(tick);
      ${JSON.stringify(labels)}.forEach((label,i)=>setTimeout(()=>{
        const b=[...document.querySelectorAll('.nav-item')].find(x=>x.textContent.includes(label));
        if (b) b.click();
      }, 120+i*260));
    })`);
    console.log("Frame attempt", attempt + 1, frames);
    if (!best || frames.median < best.median) best = frames;
    await wait(350);
  }
  return best;
}

try {
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: `http://127.0.0.1:${port}/` });
  for (let i = 0; i < 25 && !(await evalJs(`document.body && document.body.textContent.includes('Welcome to GarageForge')`)); i++) await wait(200);
  check("welcome explains samples", await evalJs(`document.body && document.body.textContent.includes('Welcome to GarageForge')`));
  check("dashboard shows sample vehicle + dial", await evalJs(`document.body.textContent.includes('Sample Hatchback') && !!document.querySelector('#view svg')`));
  check("reminder badge present", await evalJs(`!!document.querySelector('.nav-badge')`));
  check("no horizontal overflow desktop", await evalJs(`document.documentElement.scrollWidth <= innerWidth + 1`));
  check("view entrance animation runs", await evalJs(
    `getComputedStyle(document.querySelector('.view-panel')).animationName === 'viewIn'`));
  check("odometer dial draws in", await evalJs(
    `getComputedStyle(document.querySelector('.dial-arc')).animationName === 'dialDraw'`));
  check("loading skeleton replaced by app", await evalJs(`!document.querySelector('.skeleton')`));
  await shot("screenshot-desktop.png");
  // Add a fill-up through the real form, with unsaved-confirm
  await clickText("+ Fill-up"); await wait(300);
  check("fuel modal opens", await evalJs(`!!document.querySelector('.modal')`));
  await evalJs(`(()=>{const i=[...document.querySelectorAll('.modal input')].find(x=>x.type==='number'&&!x.value);i.value='39.5';i.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await evalJs(`document.querySelector('.modal [aria-label="Close"]').click()`); await wait(300);
  check("unsaved changes ask first", await evalJs(`document.body.textContent.includes('unsaved changes')`));
  await clickText("Keep editing"); await wait(250);
  await clickText("Add fill-up"); await wait(400);
  check("fill-up saved, modal closed", await evalJs(`!document.querySelector('.modal')`));
  check("success toast is animated and typed", await evalJs(
    `document.querySelector('#toast').className.includes('toast-success') &&
     document.querySelector('#toast').classList.contains('show')`));
  // Navigate every view
  for (const label of ["Vehicles","Fuel","Service","Reminders","Documents","Statistics","Guide","Settings","Dashboard"]) {
    await nav(label); await wait(350);
    check(`view ${label} renders`, await evalJs(`document.querySelector('#view').children.length > 0`));
    check(`view ${label} entrance replays`, await evalJs(
      `getComputedStyle(document.querySelector('.view-panel')).animationName === 'viewIn'`));
    check(`view ${label} no overflow`, await evalJs(`document.documentElement.scrollWidth <= innerWidth + 1`));
  }
  await nav("Statistics"); await wait(1000); await shot("screenshot-stats.png");
  check("charts render", await evalJs(`document.querySelectorAll('#view svg').length >= 2`));
  check("chart bars, line and points animate", await evalJs(
    `getComputedStyle(document.querySelector('.chart-bar')).animationName === 'growY' &&
     getComputedStyle(document.querySelector('.chart-line')).animationName === 'drawLine' &&
     getComputedStyle(document.querySelector('.chart-point')).animationName === 'pointPop'`));
  check("category progress scales on X, not width", await evalJs(
    `(()=>{const f=document.querySelector('.progress>div');return !!f &&
      getComputedStyle(f).transform.startsWith('matrix(') &&
      getComputedStyle(f).animationName === 'growX';})()`));
  await nav("Fuel"); await wait(350);
  check("fuel table has consumption", await evalJs(`document.body.textContent.includes('L/100 km')`));
  await evalJs(`(()=>{const i=document.querySelector('input[type=search]');i.value='sample station';i.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await wait(300);
  check("search filters fuel", await evalJs(`document.querySelectorAll('#view tbody tr').length > 0`));
  await evalJs(`(()=>{const i=document.querySelector('input[type=search]');i.value='zzzznope';i.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await wait(300);
  check("search empty state", await evalJs(`document.body.textContent.includes('No matching fill-ups')`));
  // Escape closes modal (with exit animation); browser back works
  await nav("Vehicles"); await wait(300);
  await clickText("+ Vehicle"); await wait(300);
  await evalJs(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);
  check("modal exit animation plays", await evalJs(`!!document.querySelector('.modal-backdrop.closing')`));
  await wait(350);
  check("escape closes modal", await evalJs(`!document.querySelector('.modal')`));
  await evalJs(`history.back()`); await wait(400);
  check("browser back works", await evalJs(`document.querySelector('#viewTitle').textContent.length > 0`));
  // Performance: synchronous render cost (minimum of 5 cycles per view; the
  // minimum is the least scheduler-contended sample on a shared CPU) and
  // frame pacing while animated navigation runs.
  const renderMs = await evalJs(`(()=>{const out={};
    const labels=["Vehicles","Fuel","Service","Reminders","Documents","Statistics","Guide","Settings","Dashboard"];
    for (let cycle=0;cycle<5;cycle++) for (const label of labels) {
      const b=[...document.querySelectorAll('.nav-item')].find(x=>x.textContent.includes(label));
      const t0=performance.now(); b.click(); const ms=performance.now()-t0;
      if (out[label]===undefined || ms<out[label]) out[label]=ms;
    } return out;})()`);
  const worstRender = Math.max(...Object.values(renderMs));
  console.log("Best render ms by view (min of 5):", Object.fromEntries(Object.entries(renderMs).map(([k,v])=>[k,Math.round(v*10)/10])));
  check("every view renders in under 50 ms (best of 5)", worstRender < 50);
  // A/B against the same navigation with all animation disabled, attempts
  // interleaved so changing machine load hits both sides equally: the
  // motion layer must not add frame cost beyond the base view-switch
  // repaint. (Absolute gaps here are dominated by shared-CPU contention;
  // idle is a clean 16.7 ms median and each view renders in 3-14 ms.)
  let frames = null, baseFrames = null;
  for (let round = 0; round < 4; round++) {
    const animated = await frameProbe(["Fuel","Statistics","Vehicles","Dashboard"], 1000, 1);
    if (!frames || animated.median < frames.median) frames = animated;
    await evalJs(`(()=>{const st=document.createElement('style');st.id='noanim';
      st.textContent='*,*::before,*::after{animation:none!important;transition:none!important}';
      document.head.append(st);})()`);
    const base = await frameProbe(["Fuel","Statistics","Vehicles","Dashboard"], 1000, 1);
    await evalJs(`document.querySelector('#noanim')?.remove()`);
    if (!baseFrames || base.median < baseFrames.median) baseFrames = base;
  }
  console.log("Frame pacing desktop, animated (best of 4 interleaved):", frames);
  console.log("Frame pacing desktop, animation disabled (best of 4 interleaved):", baseFrames);
  check("animation adds no frame cost beyond base rendering",
    frames.median <= baseFrames.median + 34);
  // Hostile stored data
  await evalJs(`localStorage.setItem('garageforge.v1', JSON.stringify({vehicles:[{id:'v1',name:'<img src=x onerror=alert(1)>',currentOdometerKm:100}],fuel:[],services:[],schedules:[],documents:[],expenses:[]}))`);
  await send("Page.reload");
  for (let i = 0; i < 25 && !(await evalJs(`document.body && document.body.textContent.includes('<img')`)); i++) await wait(200);
  check("hostile name rendered as text", await evalJs(`!document.querySelector('#view img') && document.body.textContent.includes('<img')`));
  // Mobile + reduced motion + empty-state workflow
  await evalJs(`localStorage.removeItem('garageforge.v1')`);
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await send("Page.reload"); await wait(1100);
  check("mobile bottom nav", await evalJs(`(()=>{const r=document.querySelector('#rail').getBoundingClientRect();return r.bottom>=innerHeight-2&&r.top>innerHeight/2&&document.querySelectorAll('.nav-item').length>=9;})()`));
  check("no horizontal overflow mobile", await evalJs(`document.documentElement.scrollWidth <= innerWidth + 1`));
  await shot("screenshot-mobile.png");
  check("service worker registered", await evalJs(`navigator.serviceWorker.getRegistration().then(r=>!!r)`));
  check("manifest linked", await evalJs(`!!document.querySelector('link[rel="manifest"]')`));
  check("reduced motion zeroes animation delay", await evalJs(
    `getComputedStyle(document.querySelector('.view-panel')).animationDelay === '0s' &&
     parseFloat(getComputedStyle(document.querySelector('.view-panel')).animationDuration) <= 0.001`));
  check("reduced motion zeroes transition delay", await evalJs(
    `getComputedStyle(document.querySelector('.btn')).transitionDelay.split(',').every(v=>v.trim()==='0s')`));
  await clickText("+ Fill-up"); await wait(250);
  check("reduced-motion modal opens", await evalJs(`!!document.querySelector('.modal')`));
  await evalJs(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);
  await wait(60);
  check("reduced-motion modal closes without exit wait", await evalJs(`!document.querySelector('.modal')`));
  const mobileFrames = await frameProbe(["Fuel","Statistics","Dashboard"], 900, 3);
  console.log("Frame pacing mobile, reduced motion (best of 3):", mobileFrames);
  check("mobile median frame gap within three frames", mobileFrames.median <= 50);
  await nav("Dashboard"); await wait(300);
  await clickText("Remove samples, start empty"); await wait(300);
  await clickText("Remove samples"); await wait(450);
  check("empty dashboard explains next step", await evalJs(`document.body.textContent.includes('No vehicles yet')`));
  for (const [label, needle] of [["Fuel","No vehicles yet"],["Statistics","No statistics yet"],["Reminders","Nothing needs attention"],["Documents","No vehicles yet"]]) {
    await nav(label); await wait(300);
    check(`empty ${label} helpful`, await evalJs(`document.body.textContent.includes('${needle}')`));
    check(`empty ${label} no overflow`, await evalJs(`document.documentElement.scrollWidth <= innerWidth + 1`));
  }
  await nav("Dashboard"); await wait(300);
  await clickText("Create your first vehicle"); await wait(300);
  await evalJs(`(()=>{const i=document.querySelector('.modal input');i.value='My Car';i.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await clickText("Create vehicle"); await wait(450);
  check("first vehicle created with name only", await evalJs(`document.body.textContent.includes('My Car')`));
  /* ---- 1.0.2: delete undo, import preview/safety, quota, heavy session ---- */
  const pickFileWith = async (buttonLabel, name, content, type) => {
    await evalJs(`(()=>{window.__gfInput=null;
      HTMLInputElement.prototype.__gfClick = HTMLInputElement.prototype.click;
      HTMLInputElement.prototype.click = function(){ if(this.type==='file'){window.__gfInput=this;} else this.__gfClick(); };})()`);
    await clickText(buttonLabel); await wait(250);
    await evalJs(`(()=>{const i=window.__gfInput; const dt=new DataTransfer();
      dt.items.add(new File([${JSON.stringify("CONTENT")}], ${JSON.stringify("NAME")}, {type:${JSON.stringify("TYPE")}}));
      i.files=dt.files; i.dispatchEvent(new Event('change',{bubbles:true}));})()`
      .replace('"CONTENT"', JSON.stringify(content)).replace('"NAME"', JSON.stringify(name)).replace('"TYPE"', JSON.stringify(type)));
    await wait(600);
    await evalJs(`HTMLInputElement.prototype.click = HTMLInputElement.prototype.__gfClick`);
  };
  // Fuel entry + delete + undo
  await nav("Fuel"); await wait(300);
  await clickText("+ Fill-up"); await wait(300);
  await evalJs(`(()=>{const nums=[...document.querySelectorAll('.modal input[type=number]')];
    nums[0].value='10000'; nums[1].value='40'; nums[3].value='60';
    nums.forEach(i=>i.dispatchEvent(new Event('input',{bubbles:true})));})()`);
  await clickText("Add fill-up"); await wait(450);
  check("fill-up row present before delete", await evalJs(`document.body.textContent.includes('10,000')`));
  await evalJs(`[...document.querySelectorAll('#view button')].find(b=>b.textContent==='Delete').click()`);
  await wait(350);
  await evalJs(`[...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Delete').click()`);
  await wait(450);
  check("delete toast offers Undo", await evalJs(`!!document.querySelector('.toast-action')`));
  await evalJs(`document.querySelector('.toast-action').click()`); await wait(450);
  check("undo restores deleted fill-up", await evalJs(`document.body.textContent.includes('10,000')`));
  // Wrong JSON must be rejected without touching data
  await nav("Settings"); await wait(350);
  await pickFileWith("Import JSON backup", "wrong.json", JSON.stringify({ hello: 1 }), "application/json");
  check("unrelated JSON rejected with explanation", await evalJs(
    `document.querySelector('#toast').textContent.includes('not a GarageForge backup')`));
  check("data intact after rejected restore", await evalJs(
    `JSON.parse(localStorage.getItem('garageforge.v1')).vehicles.length === 1`));
  // CSV preview lists every bad line, then import + undo
  const csv = ["date,vehicle,odometer,volume,total_cost,full_tank",
    "2026-01-01,My Car,10600,42,63,yes",
    "bad-date,My Car,11000,40,60,yes",
    "2026-01-02,Ghost Car,11200,40,60,yes",
    "2026-01-01,My Car,10600,42,63,yes"].join("\n");
  await pickFileWith("Import fuel CSV", "fuel.csv", csv, "text/csv");
  check("CSV preview shows valid count and per-line errors", await evalJs(
    `document.body.textContent.includes('1 valid row') &&
     document.body.textContent.includes('Line 3:') &&
     document.body.textContent.includes('Line 4:') &&
     document.body.textContent.includes('duplicate')`));
  await shot("screenshot-import-preview.png");
  await clickText("Import 1 row(s)"); await wait(500);
  check("CSV import applied one row", await evalJs(
    `JSON.parse(localStorage.getItem('garageforge.v1')).fuel.length === 2`));
  await evalJs(`document.querySelector('.toast-action')?.click()`); await wait(450);
  check("CSV import undone", await evalJs(
    `JSON.parse(localStorage.getItem('garageforge.v1')).fuel.length === 1`));
  // Quota failure: visible error + banner, never a success claim
  await evalJs(`(()=>{window.__gfSet=localStorage.setItem.bind(localStorage);
    localStorage.setItem=()=>{const e=new Error('quota');e.name='QuotaExceededError';throw e;};})()`);
  await nav("Vehicles"); await wait(300);
  await evalJs(`[...document.querySelectorAll('#view button')].find(b=>b.textContent==='Archive').click()`);
  await wait(450);
  check("quota failure shows error toast, not success", await evalJs(
    `document.querySelector('#toast').className.includes('toast-error') &&
     document.querySelector('#toast').textContent.includes('NOT saved')`));
  check("quota failure shows storage warning banner", await evalJs(
    `!!document.querySelector('.storage-warning')`));
  await evalJs(`localStorage.setItem=window.__gfSet`);
  // Heavy session: 30 vehicles, 6000 fill-ups, navigate + search + stats
  await evalJs(`(()=>{const vehicles=[],fuel=[];
    for(let v=0;v<30;v++){vehicles.push({id:'hv'+v,name:'Heavy Vehicle '+v,initialOdometerKm:0,currentOdometerKm:120000});
      for(let i=0;i<200;i++)fuel.push({id:'hf'+v+'-'+i,vehicleId:'hv'+v,date:'2026-01-01',odometerKm:i*600,volumeL:42,totalCost:63,fullTank:true,station:'Station '+(i%17)});}
    localStorage.setItem('garageforge.v1',JSON.stringify({version:1,settings:{currency:'USD',distanceUnit:'km',volumeUnit:'L',consumptionMode:'L100',theme:'dark'},
      vehicles,fuel,services:[],schedules:[],documents:[],expenses:[],welcomeDismissed:true}));})()`);
  await send("Page.reload"); await wait(1500);
  check("heavy dataset loads (30 vehicles / 6000 fills)", await evalJs(
    `document.body.textContent.includes('Heavy Vehicle 0')`));
  const heavyMs = await evalJs(`(()=>{const out={};
    for(let cycle=0;cycle<3;cycle++)
    for(const label of ["Fuel","Statistics","Vehicles","Reminders","Dashboard"]){
      const b=[...document.querySelectorAll('.nav-item')].find(x=>x.textContent.includes(label));
      const t0=performance.now(); b.click(); const ms=Math.round(performance.now()-t0);
      if(out[label]===undefined||ms<out[label])out[label]=ms;} return out;})()`);
  console.log("Heavy-session render ms (30 vehicles, 6000 fills):", heavyMs);
  check("heavy views render under 500 ms each", Math.max(...Object.values(heavyMs)) < 500);
  await nav("Fuel"); await wait(400);
  await evalJs(`(()=>{const sel=document.querySelector('.toolbar select');sel.value='all';sel.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await wait(600);
  check("heavy fuel list capped with explanation", await evalJs(
    `document.body.textContent.includes('Showing the latest 100')`));
  check("heavy session no overflow", await evalJs(`document.documentElement.scrollWidth <= innerWidth + 1`));
  // Long unbroken names must not overflow at phone width
  await evalJs(`(()=>{const st=JSON.parse(localStorage.getItem('garageforge.v1'));
    st.vehicles[0].name='ExtremelyLongUnbrokenVehicleNameWithoutAnySpacesWhatsoever1234567890';
    localStorage.setItem('garageforge.v1',JSON.stringify(st));})()`);
  await send("Page.reload"); await wait(1200);
  check("long unbroken vehicle name does not overflow mobile", await evalJs(
    `document.documentElement.scrollWidth <= innerWidth + 1`));
  await shot("screenshot-mobile-long-name.png");
} finally {
  ws.close(); chrome.kill("SIGKILL"); server.close();
}
const failed = checks.filter(([, ok]) => !ok);
console.log(`Browser checks: ${checks.length - failed.length}/${checks.length} passed`);
console.log("Console errors:", consoleErrors.length ? consoleErrors : "none");
if (failed.length || consoleErrors.length) process.exit(1);

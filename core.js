/* GarageForge core logic. Copyright (c) A.R.J. All rights reserved.
   Pure, testable domain logic. Canonical storage: distance in kilometres,
   volume in litres, money as plain numbers in the chosen currency.
   Display/input units are converted at the edges only. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.GarageCore = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const KM_PER_MILE = 1.609344;
  const L_PER_GAL_US = 3.785411784;
  const L_PER_GAL_UK = 4.54609;
  const MAX_MONEY = 1e9, MAX_ODO_KM = 1e7, MAX_VOLUME_L = 1e5, MAX_TEXT = 500;
  /* Collection caps: sanitizeState truncates past these on load, so every
     add/import path must refuse before crossing them instead of letting
     records vanish silently on the next launch. */
  const LIMITS = { vehicles: 200, fuel: 100000, services: 100000,
    schedules: 5000, documents: 5000, expenses: 100000 };
  /* Import file ceiling must cover GarageForge's own largest export:
     a compact JSON backup at every collection cap is well under 64 MiB,
     and a CSV export holds up to LIMITS[kind] rows, so CSV import accepts
     the same row count instead of truncating its own export at 20,000. */
  const IMPORT_FILE_MAX_BYTES = 64 * 1024 * 1024;
  /* A state at every collection cap serialises to roughly 7.5 MiB, past
     the roughly 5 MiB localStorage quota many browsers/WebViews allow.
     Imports that large must warn BEFORE the user confirms, and must stop
     unchanged if the save does not fit -- never delete records or photos
     to make room. The threshold warns only; devices with a larger quota
     can still import, and the quota-failed save rolls back honestly. */
  const LARGE_STATE_WARN_CHARS = 4500000;
  const serializedChars = (st) => {
    try { return JSON.stringify(st).length; } catch (e) { return 0; }
  };
  const storageSizeWarning = (chars) => !(chars > LARGE_STATE_WARN_CHARS) ? "" :
    "Warning: this data is about " + (chars / 1048576).toFixed(1) +
    " MB when stored, which may exceed this device's storage limit for " +
    "GarageForge. If it does not fit, the import stops and your current " +
    "data is kept unchanged; nothing is partially imported and no records " +
    "are deleted to make room.";
  const wouldExceedCap = (collection, current, adding) =>
    LIMITS[collection] !== undefined && current + adding > LIMITS[collection];
  const CURRENCIES = { USD: "$", EUR: "€", GBP: "£", JPY: "¥", INR: "₹", AUD: "A$", CAD: "C$", CHF: "CHF ", AED: "AED ", TRY: "₺" };
  const DOC_TYPES = ["Insurance", "Registration", "Inspection", "Warranty", "Driving licence", "Road tax", "Other"];
  const EXPENSE_CATEGORIES = ["Parking", "Tolls", "Washing", "Accessories", "Fines", "Tax", "Insurance", "Other"];
  const SERVICE_CATEGORIES = ["Oil and filters", "Tyres", "Brakes", "Battery", "Engine", "Transmission", "Suspension", "Electrical", "Bodywork", "Inspection", "Other repair", "Other service"];

  const isNum = (v) => typeof v === "number" && Number.isFinite(v);
  const clampNum = (v, min, max, fallback) => (isNum(v) ? Math.min(max, Math.max(min, v)) : fallback);
  const text = (v, max) => (typeof v === "string" ? v.slice(0, max || MAX_TEXT) : "");
  const uid = () => "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 9);

  /* ---------- dates (UTC calendar days, YYYY-MM-DD) ---------- */
  function isValidDate(s) {
    if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const [y, m, d] = s.split("-").map(Number);
    if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1 || d > 31) return false;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }
  const toMs = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  const fmtDate = (ms) => new Date(ms).toISOString().slice(0, 10);
  /* "Today" is the user's LOCAL calendar day, not the UTC day: at 01:00 in
     Tehran (UTC+3:30) the UTC date is still yesterday, which would shift
     expiry/overdue states by a day. Stored dates stay YYYY-MM-DD calendar
     days and all differences are computed in UTC, so DST never intrudes. */
  const todayStr = (now) => {
    const d = new Date(now === undefined ? Date.now() : now);
    const pad = (n) => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  };
  const addDays = (s, days) => fmtDate(toMs(s) + days * 86400000);
  const daysBetween = (a, b) => Math.round((toMs(b) - toMs(a)) / 86400000);
  function addMonths(s, months) {
    const [y, m, d] = s.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1 + months, 1));
    const last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
    return fmtDate(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), Math.min(d, last)));
  }

  /* ---------- units ---------- */
  const distToKm = (v, unit) => (unit === "mi" ? v * KM_PER_MILE : v);
  const kmToDist = (km, unit) => (unit === "mi" ? km / KM_PER_MILE : km);
  const volToLitres = (v, unit) => (unit === "galUS" ? v * L_PER_GAL_US : unit === "galUK" ? v * L_PER_GAL_UK : v);
  const litresToVol = (l, unit) => (unit === "galUS" ? l / L_PER_GAL_US : unit === "galUK" ? l / L_PER_GAL_UK : l);
  const distLabel = (unit) => (unit === "mi" ? "mi" : "km");
  const volLabel = (unit) => (unit === "galUS" ? "gal (US)" : unit === "galUK" ? "gal (UK)" : "L");

  /* Consumption is stored/derived as L/100km; other views are exact inverses. */
  function convertConsumption(l100, mode) {
    if (!isNum(l100) || l100 <= 0) return null;
    if (mode === "kmL") return 100 / l100;
    if (mode === "mpgUS") return (100 * L_PER_GAL_US / KM_PER_MILE) / l100;
    if (mode === "mpgUK") return (100 * L_PER_GAL_UK / KM_PER_MILE) / l100;
    return l100;
  }
  const consumptionLabel = (mode) => ({ L100: "L/100 km", kmL: "km/L", mpgUS: "mpg (US)", mpgUK: "mpg (UK)" }[mode] || "L/100 km");

  function formatMoney(amount, currency) {
    if (!isNum(amount)) return "—";
    const sym = CURRENCIES[currency] || (currency ? currency + " " : "");
    const neg = amount < 0;
    const abs = Math.abs(amount);
    const body = abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return (neg ? "-" : "") + sym + body;
  }
  const round2 = (v) => Math.round(v * 100) / 100;

  /* ---------- sanitisation of stored / imported data ---------- */
  function cleanVehicle(v) {
    if (!v || typeof v !== "object") return null;
    const name = text(v.name, 80).trim();
    if (!name) return null;
    return {
      id: text(v.id, 64) || uid(), name,
      make: text(v.make, 60), model: text(v.model, 60),
      year: isNum(v.year) && v.year >= 1900 && v.year <= 2100 ? Math.round(v.year) : null,
      plate: text(v.plate, 24), vin: text(v.vin, 32),
      fuelType: ["Petrol", "Diesel", "Electric", "Hybrid", "LPG", "Other"].includes(v.fuelType) ? v.fuelType : "Petrol",
      initialOdometerKm: clampNum(v.initialOdometerKm, 0, MAX_ODO_KM, 0),
      currentOdometerKm: clampNum(v.currentOdometerKm, 0, MAX_ODO_KM, clampNum(v.initialOdometerKm, 0, MAX_ODO_KM, 0)),
      tankCapacityL: isNum(v.tankCapacityL) && v.tankCapacityL > 0 ? Math.min(MAX_VOLUME_L, v.tankCapacityL) : null,
      purchaseDate: isValidDate(v.purchaseDate) ? v.purchaseDate : "",
      purchasePrice: isNum(v.purchasePrice) && v.purchasePrice >= 0 ? Math.min(MAX_MONEY, v.purchasePrice) : null,
      notes: text(v.notes, 1000), archived: v.archived === true, sample: v.sample === true
    };
  }
  function cleanFuel(f, vehicleIds) {
    if (!f || typeof f !== "object" || !vehicleIds.has(f.vehicleId)) return null;
    if (!isValidDate(f.date) || !isNum(f.odometerKm) || f.odometerKm < 0 || f.odometerKm > MAX_ODO_KM) return null;
    if (!isNum(f.volumeL) || f.volumeL <= 0 || f.volumeL > MAX_VOLUME_L) return null;
    const total = isNum(f.totalCost) && f.totalCost >= 0 ? Math.min(MAX_MONEY, f.totalCost) : null;
    return {
      id: text(f.id, 64) || uid(), vehicleId: f.vehicleId, date: f.date,
      odometerKm: f.odometerKm, volumeL: f.volumeL, totalCost: total,
      fullTank: f.fullTank === true, missedPrevious: f.missedPrevious === true,
      station: text(f.station, 80), notes: text(f.notes, 500), sample: f.sample === true
    };
  }
  function cleanService(s, vehicleIds) {
    if (!s || typeof s !== "object" || !vehicleIds.has(s.vehicleId)) return null;
    if (!isValidDate(s.date) || !text(s.title, 120).trim()) return null;
    return {
      id: text(s.id, 64) || uid(), vehicleId: s.vehicleId, date: s.date,
      title: text(s.title, 120).trim(),
      category: SERVICE_CATEGORIES.includes(s.category) ? s.category : "Other service",
      odometerKm: isNum(s.odometerKm) && s.odometerKm >= 0 && s.odometerKm <= MAX_ODO_KM ? s.odometerKm : null,
      cost: isNum(s.cost) && s.cost >= 0 ? Math.min(MAX_MONEY, s.cost) : 0,
      provider: text(s.provider, 80), notes: text(s.notes, 1000),
      nextDate: isValidDate(s.nextDate) ? s.nextDate : "",
      nextOdometerKm: isNum(s.nextOdometerKm) && s.nextOdometerKm >= 0 && s.nextOdometerKm <= MAX_ODO_KM ? s.nextOdometerKm : null,
      sample: s.sample === true
    };
  }
  function cleanSchedule(s, vehicleIds) {
    if (!s || typeof s !== "object" || !vehicleIds.has(s.vehicleId)) return null;
    if (!text(s.title, 120).trim()) return null;
    const intervalMonths = isNum(s.intervalMonths) && s.intervalMonths > 0 ? Math.min(1200, Math.round(s.intervalMonths)) : null;
    const intervalDays = isNum(s.intervalDays) && s.intervalDays > 0 ? Math.min(36500, Math.round(s.intervalDays)) : null;
    const intervalKm = isNum(s.intervalKm) && s.intervalKm > 0 ? Math.min(MAX_ODO_KM, s.intervalKm) : null;
    if (!intervalMonths && !intervalDays && !intervalKm) return null;
    return {
      id: text(s.id, 64) || uid(), vehicleId: s.vehicleId, title: text(s.title, 120).trim(),
      intervalMonths, intervalDays, intervalKm,
      lastDate: isValidDate(s.lastDate) ? s.lastDate : "",
      lastOdometerKm: isNum(s.lastOdometerKm) && s.lastOdometerKm >= 0 && s.lastOdometerKm <= MAX_ODO_KM ? s.lastOdometerKm : null,
      leadDays: clampNum(s.leadDays, 0, 3650, 14), leadKm: clampNum(s.leadKm, 0, 1e6, 500),
      notes: text(s.notes, 500), enabled: s.enabled !== false, sample: s.sample === true
    };
  }
  function cleanDocument(d, vehicleIds) {
    if (!d || typeof d !== "object" || !vehicleIds.has(d.vehicleId)) return null;
    if (!text(d.title, 120).trim() && !DOC_TYPES.includes(d.type)) return null;
    return {
      id: text(d.id, 64) || uid(), vehicleId: d.vehicleId,
      type: DOC_TYPES.includes(d.type) ? d.type : "Other",
      title: text(d.title, 120).trim() || d.type,
      provider: text(d.provider, 80), reference: text(d.reference, 60),
      issueDate: isValidDate(d.issueDate) ? d.issueDate : "",
      expiryDate: isValidDate(d.expiryDate) ? d.expiryDate : "",
      cost: isNum(d.cost) && d.cost >= 0 ? Math.min(MAX_MONEY, d.cost) : 0,
      leadDays: clampNum(d.leadDays, 0, 3650, 30),
      notes: text(d.notes, 1000), sample: d.sample === true
    };
  }
  function cleanExpense(e, vehicleIds) {
    if (!e || typeof e !== "object" || !vehicleIds.has(e.vehicleId)) return null;
    if (!isValidDate(e.date) || !isNum(e.amount) || e.amount < 0 || e.amount > MAX_MONEY) return null;
    if (!text(e.title, 120).trim()) return null;
    return {
      id: text(e.id, 64) || uid(), vehicleId: e.vehicleId, date: e.date,
      title: text(e.title, 120).trim(),
      category: EXPENSE_CATEGORIES.includes(e.category) ? e.category : "Other",
      amount: e.amount,
      odometerKm: isNum(e.odometerKm) && e.odometerKm >= 0 && e.odometerKm <= MAX_ODO_KM ? e.odometerKm : null,
      notes: text(e.notes, 500), sample: e.sample === true
    };
  }

  function defaultSettings() {
    return { currency: "USD", distanceUnit: "km", volumeUnit: "L", consumptionMode: "L100", theme: "dark" };
  }
  function sanitizeState(raw) {
    const empty = { version: 1, settings: defaultSettings(), vehicles: [], fuel: [], services: [], schedules: [], documents: [], expenses: [], pro: { licenseKey: "", activatedAt: "" }, welcomeDismissed: false };
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return empty;
    const s = raw.settings && typeof raw.settings === "object" ? raw.settings : {};
    empty.settings = {
      currency: Object.prototype.hasOwnProperty.call(CURRENCIES, s.currency) ? s.currency : "USD",
      distanceUnit: s.distanceUnit === "mi" ? "mi" : "km",
      volumeUnit: ["L", "galUS", "galUK"].includes(s.volumeUnit) ? s.volumeUnit : "L",
      consumptionMode: ["L100", "kmL", "mpgUS", "mpgUK"].includes(s.consumptionMode) ? s.consumptionMode : "L100",
      theme: s.theme === "light" ? "light" : "dark"
    };
    /* Clean and de-duplicate BEFORE applying the cap: slicing first let
       invalid or duplicate entries eat cap slots, silently dropping valid
       records that were within the limit. Stop once the cap is filled. */
    const cleanCollection = (arr, limit, cleaner) => {
      const seen = new Set(), out = [];
      if (!Array.isArray(arr)) return out;
      for (const rawItem of arr) {
        if (out.length >= limit) break;
        const item = cleaner(rawItem);
        if (item && !seen.has(item.id)) { seen.add(item.id); out.push(item); }
      }
      return out;
    };
    empty.vehicles = cleanCollection(raw.vehicles, LIMITS.vehicles, cleanVehicle);
    const ids = new Set(empty.vehicles.map((v) => v.id));
    empty.fuel = cleanCollection(raw.fuel, LIMITS.fuel, (f) => cleanFuel(f, ids));
    empty.services = cleanCollection(raw.services, LIMITS.services, (x) => cleanService(x, ids));
    empty.schedules = cleanCollection(raw.schedules, LIMITS.schedules, (x) => cleanSchedule(x, ids));
    empty.documents = cleanCollection(raw.documents, LIMITS.documents, (x) => cleanDocument(x, ids));
    empty.expenses = cleanCollection(raw.expenses, LIMITS.expenses, (x) => cleanExpense(x, ids));
    if (raw.pro && typeof raw.pro === "object") {
      empty.pro = { licenseKey: text(raw.pro.licenseKey, 64), activatedAt: isValidDate(raw.pro.activatedAt) ? raw.pro.activatedAt : "" };
    }
    empty.welcomeDismissed = raw.welcomeDismissed === true;
    return empty;
  }

  /* ---------- fuel consumption: full-tank to full-tank ----------
     The opening full fill is the baseline (its volume is excluded). Every
     later fill up to and including the closing full fill counts as fuel used.
     A "missed previous fill" flag breaks the chain: that fill can only start
     a new baseline. Partial fills alone never produce a figure. */
  function fuelSegments(entries) {
    const sorted = [...entries].sort((a, b) => a.odometerKm - b.odometerKm || (a.date < b.date ? -1 : 1));
    const segments = [];
    let baseline = null, pendingVolume = 0, pendingCost = 0, pendingCount = 0, pendingMissingCost = false;
    for (const e of sorted) {
      if (e.missedPrevious) { baseline = e.fullTank ? e : null; pendingVolume = 0; pendingCost = 0; pendingCount = 0; pendingMissingCost = false; continue; }
      if (!baseline) {
        if (e.fullTank) baseline = e;
        continue;
      }
      pendingVolume += e.volumeL;
      if (isNum(e.totalCost)) pendingCost += e.totalCost; else pendingMissingCost = true;
      pendingCount += 1;
      if (e.fullTank) {
        const distanceKm = e.odometerKm - baseline.odometerKm;
        if (distanceKm > 0 && pendingVolume > 0) {
          segments.push({
            fromId: baseline.id, toId: e.id, fromDate: baseline.date, toDate: e.date,
            fromOdometerKm: baseline.odometerKm, toOdometerKm: e.odometerKm,
            distanceKm, volumeL: pendingVolume, cost: pendingCost,
            costComplete: !pendingMissingCost,
            fills: pendingCount, l100: pendingVolume / distanceKm * 100,
            /* A segment with a fill of unknown cost must not present a
               partial sum as an exact cost per distance. */
            costPerKm: !pendingMissingCost && pendingCost > 0 ? pendingCost / distanceKm : null
          });
        }
        baseline = e; pendingVolume = 0; pendingCost = 0; pendingCount = 0; pendingMissingCost = false;
      }
    }
    return segments;
  }
  function averageConsumption(segments) {
    const d = segments.reduce((a, s) => a + s.distanceKm, 0);
    const v = segments.reduce((a, s) => a + s.volumeL, 0);
    return d > 0 && v > 0 ? v / d * 100 : null; // total/total, never mean of ratios
  }

  /* ---------- reminders ---------- */
  function scheduleStatus(sch, vehicle, today) {
    if (!sch.enabled) return { state: "disabled", dueDate: "", dueOdometerKm: null, daysLeft: null, kmLeft: null };
    /* Calendar months, not 30.44-day approximations: 31 Jan + 1 month is
       28 Feb, and 12 months always lands on the same calendar date.
       Legacy day-based intervals keep their exact stored due dates. */
    const dueDate = sch.lastDate
      ? (sch.intervalMonths ? addMonths(sch.lastDate, sch.intervalMonths)
        : sch.intervalDays ? addDays(sch.lastDate, sch.intervalDays) : "")
      : "";
    const dueOdo = sch.intervalKm && isNum(sch.lastOdometerKm) ? sch.lastOdometerKm + sch.intervalKm : null;
    const daysLeft = dueDate ? daysBetween(today, dueDate) : null;
    const kmLeft = dueOdo !== null && vehicle ? dueOdo - vehicle.currentOdometerKm : null;
    let state = "ok";
    if ((daysLeft !== null && daysLeft < 0) || (kmLeft !== null && kmLeft < 0)) state = "overdue";
    else if ((daysLeft !== null && daysLeft <= sch.leadDays) || (kmLeft !== null && kmLeft <= sch.leadKm)) state = "due";
    else if (daysLeft === null && kmLeft === null) state = "unknown";
    return { state, dueDate, dueOdometerKm: dueOdo, daysLeft, kmLeft };
  }
  function documentStatus(doc, today) {
    if (!doc.expiryDate) return { state: "unknown", daysLeft: null };
    const daysLeft = daysBetween(today, doc.expiryDate);
    const state = daysLeft < 0 ? "overdue" : daysLeft <= doc.leadDays ? "due" : "ok";
    return { state, daysLeft };
  }
  function collectReminders(state, today) {
    const byId = new Map(state.vehicles.map((v) => [v.id, v]));
    const out = [];
    for (const sch of state.schedules) {
      const v = byId.get(sch.vehicleId); if (!v || v.archived) continue;
      const st = scheduleStatus(sch, v, today);
      if (st.state === "disabled") continue;
      out.push({ kind: "schedule", id: sch.id, vehicleId: v.id, vehicleName: v.name, title: sch.title, ...st });
    }
    for (const doc of state.documents) {
      const v = byId.get(doc.vehicleId); if (!v || v.archived) continue;
      const st = documentStatus(doc, today);
      out.push({ kind: "document", id: doc.id, vehicleId: v.id, vehicleName: v.name, title: doc.title + " (" + doc.type + ")", dueDate: doc.expiryDate, dueOdometerKm: null, kmLeft: null, ...st });
    }
    for (const svc of state.services) {
      const v = byId.get(svc.vehicleId); if (!v || v.archived) continue;
      if (!svc.nextDate && !isNum(svc.nextOdometerKm)) continue;
      const daysLeft = svc.nextDate ? daysBetween(today, svc.nextDate) : null;
      const kmLeft = isNum(svc.nextOdometerKm) ? svc.nextOdometerKm - v.currentOdometerKm : null;
      let st = "ok";
      if ((daysLeft !== null && daysLeft < 0) || (kmLeft !== null && kmLeft < 0)) st = "overdue";
      else if ((daysLeft !== null && daysLeft <= 14) || (kmLeft !== null && kmLeft <= 500)) st = "due";
      out.push({ kind: "service-next", id: svc.id, vehicleId: v.id, vehicleName: v.name, title: "Next: " + svc.title, state: st, dueDate: svc.nextDate, dueOdometerKm: svc.nextOdometerKm, daysLeft, kmLeft });
    }
    const rank = { overdue: 0, due: 1, ok: 2, unknown: 3 };
    return out.sort((a, b) => rank[a.state] - rank[b.state] ||
      (a.daysLeft === null ? 1e9 : a.daysLeft) - (b.daysLeft === null ? 1e9 : b.daysLeft) ||
      (a.kmLeft === null ? 1e9 : a.kmLeft) - (b.kmLeft === null ? 1e9 : b.kmLeft));
  }

  /* ---------- statistics ---------- */
  function vehicleStats(state, vehicleId) {
    const fuel = state.fuel.filter((f) => f.vehicleId === vehicleId);
    const services = state.services.filter((s) => s.vehicleId === vehicleId);
    const expenses = state.expenses.filter((e) => e.vehicleId === vehicleId);
    const documents = state.documents.filter((d) => d.vehicleId === vehicleId);
    const segments = fuelSegments(fuel);
    const fuelCost = fuel.reduce((a, f) => a + (f.totalCost || 0), 0);
    const serviceCost = services.reduce((a, s) => a + s.cost, 0);
    const expenseCost = expenses.reduce((a, e) => a + e.amount, 0);
    const documentCost = documents.reduce((a, d) => a + d.cost, 0);
    const total = fuelCost + serviceCost + expenseCost + documentCost;
    const vehicle = state.vehicles.find((v) => v.id === vehicleId);
    const trackedKm = vehicle ? Math.max(0, vehicle.currentOdometerKm - vehicle.initialOdometerKm) : 0;
    const completeSegs = segments.filter((s) => s.costComplete);
    const segKm = completeSegs.reduce((a, s) => a + s.distanceKm, 0);
    const segCost = completeSegs.reduce((a, s) => a + s.cost, 0);
    const costedFuel = fuel.filter((f) => isNum(f.totalCost));
    const costedVolumeL = costedFuel.reduce((a, f) => a + f.volumeL, 0);
    return {
      fuelCount: fuel.length, serviceCount: services.length,
      fuelCost, serviceCost, expenseCost, documentCost, totalCost: total,
      segments, averageL100: averageConsumption(segments),
      bestL100: segments.length ?
        segments.reduce((a, x) => Math.min(a, x.l100), Infinity) : null,
      worstL100: segments.length ?
        segments.reduce((a, x) => Math.max(a, x.l100), -Infinity) : null,
      lastL100: segments.length ? segments[segments.length - 1].l100 : null,
      totalVolumeL: fuel.reduce((a, f) => a + f.volumeL, 0),
      trackedKm,
      costPerKmAll: trackedKm > 0 && total > 0 ? total / trackedKm : null,
      fuelCostPerKm: segKm > 0 && segCost > 0 ? segCost / segKm : null,
      /* Price divides only by the volume of fills whose cost is known. */
      avgPricePerLitre: costedVolumeL > 0 && fuelCost > 0 ? fuelCost / costedVolumeL : null,
    };
  }
  function monthlySpend(state, vehicleId, months, today) {
    const out = [];
    const base = today.slice(0, 7);
    for (let i = months - 1; i >= 0; i--) {
      const key = addMonths(base + "-01", -i).slice(0, 7);
      out.push({ month: key, fuel: 0, service: 0, other: 0, total: 0 });
    }
    const byKey = new Map(out.map((m) => [m.month, m]));
    const add = (date, field, amount) => { const m = byKey.get(date.slice(0, 7)); if (m && isNum(amount)) { m[field] += amount; m.total += amount; } };
    for (const f of state.fuel) if (!vehicleId || f.vehicleId === vehicleId) add(f.date, "fuel", f.totalCost || 0);
    for (const s of state.services) if (!vehicleId || s.vehicleId === vehicleId) add(s.date, "service", s.cost);
    for (const e of state.expenses) if (!vehicleId || e.vehicleId === vehicleId) add(e.date, "other", e.amount);
    for (const d of state.documents) if ((!vehicleId || d.vehicleId === vehicleId) && d.issueDate) add(d.issueDate, "other", d.cost);
    return out;
  }
  function categoryTotals(state, vehicleId) {
    const totals = new Map();
    const add = (cat, amount) => { if (amount > 0) totals.set(cat, (totals.get(cat) || 0) + amount); };
    for (const f of state.fuel) if (!vehicleId || f.vehicleId === vehicleId) add("Fuel", f.totalCost || 0);
    for (const s of state.services) if (!vehicleId || s.vehicleId === vehicleId) add(s.category, s.cost);
    for (const e of state.expenses) if (!vehicleId || e.vehicleId === vehicleId) add(e.category, e.amount);
    for (const d of state.documents) if (!vehicleId || d.vehicleId === vehicleId) add(d.type, d.cost);
    return [...totals.entries()].map(([category, total]) => ({ category, total })).sort((a, b) => b.total - a.total);
  }

  /* ---------- search / filter ---------- */
  function matchesQuery(haystacks, query) {
    const q = String(query || "").trim().toLowerCase();
    if (!q) return true;
    return q.split(/\s+/).every((word) => haystacks.some((h) => String(h || "").toLowerCase().includes(word)));
  }

  /* ---------- CSV ---------- */
  function csvEscape(v) {
    let s = v === null || v === undefined ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // neutralise spreadsheet formula injection
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  /* Inverse of the export formula guard, so a GarageForge CSV round-trip
     does not accumulate a leading apostrophe on text like "=SUM(A1)". */
  const csvUnguard = (v) => (typeof v === "string" && /^'[=+\-@\t\r]/.test(v) ? v.slice(1) : v);
  function toCsv(headers, rows) {
    return [headers.join(","), ...rows.map((r) => r.map(csvEscape).join(","))].join("\r\n") + "\r\n";
  }
  function parseCsv(textIn) {
    const src = String(textIn || "").replace(/^\uFEFF/, "");
    /* Delimiter from the header line: comma, semicolon (common in locales
       that use a decimal comma) or tab. */
    const firstLine = src.split(/\r\n|\r|\n/, 1)[0] || "";
    const count = (ch) => firstLine.split(ch).length - 1;
    const delim = count(";") > count(",") && count(";") >= count("\t") ? ";"
      : count("\t") > count(",") ? "\t" : ",";
    const rows = [], rowLines = [], errors = [];
    let row = [], field = "", inQuotes = false, line = 1, rowStartLine = 1, fieldQuoted = false;
    const pushRow = () => {
      row.push(field); field = "";
      if (row.some((x) => x.trim() !== "")) { rows.push(row); rowLines.push(rowStartLine); }
      row = [];
    };
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (inQuotes) {
        if (c === '"') { if (src[i + 1] === '"') { field += '"'; i++; } else inQuotes = false; }
        else { if (c === "\n") line++; field += c; }
      } else if (c === '"' && field === "") { inQuotes = true; fieldQuoted = true; }
      else if (c === delim) { row.push(field); field = ""; fieldQuoted = false; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && src[i + 1] === "\n") i++;
        line++; pushRow(); rowStartLine = line; fieldQuoted = false;
      } else field += c;
    }
    if (inQuotes) errors.push("Line " + rowStartLine + ": a quoted field is never closed.");
    pushRow();
    if (!rows.length) return { headers: [], records: [], lines: [], errors };
    const headers = rows[0].map((h) => h.trim().toLowerCase());
    const seen = new Set();
    for (const h of headers) {
      if (h && seen.has(h)) errors.push("Duplicate column header: " + h + ".");
      seen.add(h);
    }
    const records = rows.slice(1).map((r) => {
      const rec = {};
      headers.forEach((h, i) => { if (!(h in rec)) rec[h] = (r[i] === undefined ? "" : r[i]).trim(); });
      return rec;
    });
    return { headers, records, lines: rowLines.slice(1), errors };
  }
  const parseNumber = (v) => {
    if (typeof v === "number") return Number.isFinite(v) ? v : null;
    let s = String(v || "").trim().replace(/[\s\u00a0]/g, "");
    if (s.includes(",") && s.includes(".")) {
      /* The last separator is the decimal one: 1,234.50 or 1.234,50. */
      if (s.lastIndexOf(",") > s.lastIndexOf(".")) s = s.replace(/\./g, "").replace(",", ".");
      else s = s.replace(/,/g, "");
    } else if (/^-?\d+,\d+$/.test(s)) s = s.replace(",", "."); // decimal comma: 12,5
    if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  };
  const parseBool = (v) => /^(true|yes|y|1|full)$/i.test(String(v || "").trim());
  const BOOL_WORDS = /^(true|false|yes|no|y|n|1|0|full|partial|)$/i;

  /* Import fuel/service/expense CSV rows. Units in the file are the app's
     current display units, converted to canonical km/litres here.
     options: { lines:[file line per record], vehicles:[{id,name}] to honour
     a vehicle column instead of silently filing under the active vehicle,
     existing:[current items of this kind] for duplicate detection }.
     Every rejected row is reported with its real file line number. */
  function importCsvRows(kind, records, vehicleId, settings, options) {
    const opts = options || {};
    const items = [], errors = [];
    /* Same ceiling as the collection cap and the CSV export, so a full
       GarageForge CSV export can always be imported back. */
    const MAX_ROWS = LIMITS[kind] || 20000;
    /* Invalid/duplicate rows must not eat cap slots (same rule as
       sanitizeState): scan until MAX_ROWS valid items are collected, and
       report any rows left unread past that point in one summary. Every
       skipped line keeps its own error, as the preview promises. */
    const dupKey = (x) => kind === "fuel"
      ? [x.vehicleId, x.date, Math.round(x.odometerKm * 10), Math.round(x.volumeL * 100)].join("|")
      : kind === "services"
        ? [x.vehicleId, x.date, x.title.toLowerCase(), x.cost].join("|")
        : [x.vehicleId, x.date, x.title.toLowerCase(), x.amount].join("|");
    const seenKeys = new Set((opts.existing || []).map(dupKey));
    let scanned = 0;
    for (let idx = 0; idx < records.length && items.length < MAX_ROWS; idx++) {
      scanned = idx + 1;
      const rec = records[idx];
      const line = (opts.lines && opts.lines[idx]) || idx + 2;
      const fail = (msg) => errors.push("Line " + line + ": " + msg);
      const date = rec.date || "";
      if (!isValidDate(date)) { fail("invalid date (use YYYY-MM-DD)."); continue; }
      let rowVehicleId = vehicleId;
      if (rec.vehicle && Array.isArray(opts.vehicles) && opts.vehicles.length) {
        /* Undo the export formula guard so a vehicle named "=Car" or
           "@Home" round-trips instead of failing to match itself. */
        const wanted = csvUnguard(rec.vehicle.trim()).toLowerCase();
        const matches = opts.vehicles.filter((v) => v.name.trim().toLowerCase() === wanted);
        if (!matches.length) { fail('vehicle "' + rec.vehicle.slice(0, 40) + '" does not match any vehicle in GarageForge.'); continue; }
        if (matches.length > 1) { fail('vehicle "' + rec.vehicle.slice(0, 40) + '" matches ' + matches.length +
          " vehicles with that name; rename one vehicle first so rows are not filed under the wrong one."); continue; }
        rowVehicleId = matches[0].id;
      }
      const odoKm = (raw, label) => {
        if (raw === "" || raw === undefined) return null;
        const n = parseNumber(raw);
        if (n === null || n < 0) { fail("invalid " + label + "."); return undefined; }
        const km = distToKm(n, settings.distanceUnit);
        if (km > MAX_ODO_KM) { fail(label + " is implausibly large."); return undefined; }
        return km;
      };
      const moneyVal = (raw, label, required) => {
        if (raw === "" || raw === undefined) return required ? undefined : null;
        const n = parseNumber(raw);
        if (n === null || n < 0 || n > MAX_MONEY) { fail("invalid " + label + "."); return undefined; }
        return n;
      };
      let item = null;
      if (kind === "fuel") {
        const odo = odoKm(rec.odometer, "odometer");
        const volRaw = parseNumber(rec.volume);
        const total = moneyVal(rec.total_cost, "total_cost", false);
        if (odo === null || odo === undefined) { if (odo === null) fail("missing odometer."); continue; }
        if (volRaw === null || volRaw <= 0) { fail("invalid volume."); continue; }
        const volumeL = volToLitres(volRaw, settings.volumeUnit);
        if (volumeL > MAX_VOLUME_L) { fail("volume is implausibly large."); continue; }
        if (total === undefined) continue;
        let badBool = false;
        for (const col of ["full_tank", "missed_previous"])
          if (rec[col] !== undefined && !BOOL_WORDS.test(rec[col].trim())) {
            fail("invalid " + col + " (use yes/no)."); badBool = true; break;
          }
        if (badBool) continue;
        item = { id: uid(), vehicleId: rowVehicleId, date, odometerKm: odo,
          volumeL, totalCost: total,
          fullTank: parseBool(rec.full_tank), missedPrevious: parseBool(rec.missed_previous),
          station: text(csvUnguard(rec.station), 80), notes: text(csvUnguard(rec.notes), 500) };
      } else if (kind === "services") {
        if (!text(rec.title, 120).trim()) { fail("missing title."); continue; }
        if (rec.category && !SERVICE_CATEGORIES.includes(rec.category)) { fail('unknown category "' + rec.category.slice(0, 40) + '".'); continue; }
        const cost = moneyVal(rec.cost, "cost", false);
        const odo = odoKm(rec.odometer, "odometer");
        const nextOdo = odoKm(rec.next_odometer, "next_odometer");
        if (cost === undefined || odo === undefined || nextOdo === undefined) continue;
        if (rec.next_date && !isValidDate(rec.next_date)) { fail("invalid next_date (use YYYY-MM-DD)."); continue; }
        item = { id: uid(), vehicleId: rowVehicleId, date, title: text(csvUnguard(rec.title), 120).trim(),
          category: rec.category || "Other service",
          odometerKm: odo, cost: cost === null ? 0 : cost,
          provider: text(csvUnguard(rec.provider), 80), notes: text(csvUnguard(rec.notes), 1000),
          nextDate: rec.next_date || "", nextOdometerKm: nextOdo };
      } else {
        if (!text(rec.title, 120).trim()) { fail("missing title."); continue; }
        if (rec.category && !EXPENSE_CATEGORIES.includes(rec.category)) { fail('unknown category "' + rec.category.slice(0, 40) + '".'); continue; }
        const amount = moneyVal(rec.amount, "amount", true);
        const odo = odoKm(rec.odometer, "odometer");
        if (amount === undefined) { if (rec.amount === "" || rec.amount === undefined) fail("missing amount."); continue; }
        if (odo === undefined) continue;
        item = { id: uid(), vehicleId: rowVehicleId, date, title: text(csvUnguard(rec.title), 120).trim(),
          category: rec.category || "Other",
          amount, odometerKm: odo, notes: text(csvUnguard(rec.notes), 500) };
      }
      const key = dupKey(item);
      if (seenKeys.has(key)) { fail("duplicate of an existing or earlier row; skipped."); continue; }
      seenKeys.add(key);
      items.push(item);
    }
    if (scanned < records.length)
      errors.push("Only " + MAX_ROWS + " valid rows were read; " +
        (records.length - scanned) + " row(s) beyond that were not imported.");
    return { items, errors };
  }

  /* ---------- backup validation ----------
     A restore must never silently replace real data with an empty state
     sanitised out of an unrelated JSON file. Only a GarageForge backup
     (wrapped or raw state with the expected collections) is accepted, and
     the caller gets counts plus how many entries were invalid/dropped. */
  function stateCounts(st) {
    return { vehicles: st.vehicles.length, fuel: st.fuel.length, services: st.services.length,
      schedules: st.schedules.length, documents: st.documents.length, expenses: st.expenses.length };
  }
  function validateBackup(parsed) {
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return { ok: false, reason: "That file is not a GarageForge backup (expected a JSON object)." };
    if (parsed.app !== undefined && parsed.app !== "GarageForge")
      return { ok: false, reason: "That backup belongs to a different app (" + String(parsed.app).slice(0, 40) + ")." };
    const raw = parsed.state && typeof parsed.state === "object" ? parsed.state : parsed;
    if (!Array.isArray(raw.vehicles))
      return { ok: false, reason: "That file is not a GarageForge backup (no vehicles list found). Nothing was changed." };
    const collections = ["fuel", "services", "schedules", "documents", "expenses"];
    if (!collections.some((k) => Array.isArray(raw[k])) && !raw.settings)
      return { ok: false, reason: "That file does not look like a GarageForge backup. Nothing was changed." };
    const state = sanitizeState(raw);
    const counts = stateCounts(state);
    /* Honest import report: every entry sanitising cannot keep is counted
       per collection, a collection of the wrong type counts as unreadable
       instead of vanishing, and data GarageForge has no storage for
       (unknown collections such as photos, or photo/attachment fields on
       records) is reported as ignored -- never silently deleted. */
    const droppedByCollection = {};
    const unreadableCollections = [];
    for (const k of ["vehicles", ...collections]) {
      if (raw[k] !== undefined && !Array.isArray(raw[k])) {
        unreadableCollections.push(k);
        droppedByCollection[k] = 1;
      } else {
        droppedByCollection[k] =
          Math.max(0, (Array.isArray(raw[k]) ? raw[k].length : 0) - counts[k]);
      }
    }
    const knownKeys = new Set(["app", "exportedAt", "version", "settings",
      "vehicles", "pro", "welcomeDismissed", ...collections]);
    const ignoredCollections = [];
    for (const k of Object.keys(raw)) {
      if (knownKeys.has(k)) continue;
      const v = raw[k];
      const n = Array.isArray(v) ? v.length : (v === null || v === undefined ? 0 : 1);
      if (n > 0) ignoredCollections.push({ key: k.slice(0, 40), count: n });
    }
    const photoKeys = ["photo", "photos", "image", "images", "avatar",
      "attachment", "attachments"];
    let ignoredPhotoFields = 0;
    for (const k of ["vehicles", ...collections]) {
      if (!Array.isArray(raw[k])) continue;
      for (const rec of raw[k]) {
        if (!rec || typeof rec !== "object") continue;
        for (const pk of photoKeys) {
          const v = rec[pk];
          if (typeof v === "string" ? v.length > 0
              : Array.isArray(v) ? v.length > 0
              : v !== null && v !== undefined) ignoredPhotoFields++;
        }
      }
    }
    const dropped = Object.values(droppedByCollection).reduce((a, n) => a + n, 0);
    const storedChars = serializedChars(state);
    return { ok: true, state, counts, dropped, droppedByCollection,
      unreadableCollections, ignoredCollections, ignoredPhotoFields,
      storedChars, sizeWarning: storageSizeWarning(storedChars),
      exportedAt: isValidDate(parsed.exportedAt) ? parsed.exportedAt : "" };
  }

  /* ---------- Pro entitlement architecture ----------
     Format: GF-PRO-XXXX-XXXX-XXXX-CC where CC is a checksum of the payload.
     This validates key structure locally only. Before selling Pro, the owner
     must issue signed keys or verify against a payment provider server; the
     entitlement map below is the single place features check. */
  const ENTITLEMENTS = {
    free: ["vehicles.unlimited", "fuel.log", "service.history", "reminders", "documents", "stats.basic", "backup.json", "export.csv"],
    pro: ["stats.advanced", "reports.pdf", "sync.cloud", "receipts.attachments", "multi.driver"]
  };
  function licenseChecksum(payload) {
    let h = 0;
    for (const ch of payload) h = (h * 31 + ch.charCodeAt(0)) % 1296;
    return h.toString(36).toUpperCase().padStart(2, "0");
  }
  function validateLicenseKey(key) {
    const k = String(key || "").trim().toUpperCase();
    const m = /^GF-PRO-([A-Z0-9]{4})-([A-Z0-9]{4})-([A-Z0-9]{4})-([A-Z0-9]{2})$/.exec(k);
    if (!m) return { valid: false, reason: "Key format must be GF-PRO-XXXX-XXXX-XXXX-CC." };
    const payload = m[1] + m[2] + m[3];
    if (licenseChecksum(payload) !== m[4]) return { valid: false, reason: "Key checksum does not match. Check for typing errors." };
    return { valid: true, tier: "pro" };
  }
  function hasEntitlement(state, feature) {
    if (ENTITLEMENTS.free.includes(feature)) return true;
    const pro = state && state.pro && validateLicenseKey(state.pro.licenseKey).valid;
    return !!pro && ENTITLEMENTS.pro.includes(feature);
  }

  /* ---------- sample data (relative to today, clearly labelled) ---------- */
  function sampleState(today) {
    const v1 = "sample-vehicle-1", v2 = "sample-vehicle-2";
    const fuel = [];
    let odo = 48200;
    const fills = [[120, 38.2, 61.10, true], [96, 22.0, 35.20, false], [74, 19.5, 31.59, true], [51, 40.1, 66.17, true], [29, 39.4, 63.83, true], [8, 41.0, 65.19, true]];
    const gaps = [0, 310, 295, 588, 602, 615];
    fills.forEach(([daysAgo, vol, cost, full], i) => {
      odo += gaps[i];
      fuel.push({ id: "sample-fuel-" + i, vehicleId: v1, date: addDays(today, -daysAgo), odometerKm: odo, volumeL: vol, totalCost: cost, fullTank: full, missedPrevious: false, station: "Sample station", notes: "", sample: true });
    });
    return sanitizeState({
      version: 1, settings: defaultSettings(), welcomeDismissed: false,
      vehicles: [
        { id: v1, name: "Sample Hatchback", make: "Example Motors", model: "City 1.6", year: 2019, plate: "SAMPLE-1", fuelType: "Petrol", initialOdometerKm: 48200, currentOdometerKm: odo, tankCapacityL: 45, sample: true },
        { id: v2, name: "Sample Motorcycle", make: "Example Motors", model: "Trail 500", year: 2021, plate: "SAMPLE-2", fuelType: "Petrol", initialOdometerKm: 9100, currentOdometerKm: 12480, tankCapacityL: 17, sample: true }
      ],
      fuel,
      services: [
        { id: "sample-service-1", vehicleId: v1, date: addDays(today, -160), title: "Oil and filter change (sample)", category: "Oil and filters", odometerKm: 47800, cost: 89.50, provider: "Sample garage", notes: "", sample: true },
        { id: "sample-service-2", vehicleId: v1, date: addDays(today, -45), title: "Front brake pads (sample)", category: "Brakes", odometerKm: odo - 700, cost: 145.00, provider: "Sample garage", notes: "", sample: true }
      ],
      schedules: [
        { id: "sample-schedule-1", vehicleId: v1, title: "Oil and filter change", intervalMonths: 12, intervalKm: 10000, lastDate: addDays(today, -160), lastOdometerKm: 47800, leadDays: 30, leadKm: 500, enabled: true, sample: true },
        { id: "sample-schedule-2", vehicleId: v2, title: "Chain clean and lubricate", intervalMonths: 1, intervalKm: 800, lastDate: addDays(today, -34), lastOdometerKm: 11800, leadDays: 7, leadKm: 100, enabled: true, sample: true }
      ],
      documents: [
        { id: "sample-doc-1", vehicleId: v1, type: "Insurance", title: "Comprehensive insurance (sample)", provider: "Sample insurer", reference: "SAMPLE-POLICY", issueDate: addDays(today, -340), expiryDate: addDays(today, 25), cost: 420, leadDays: 30, sample: true },
        { id: "sample-doc-2", vehicleId: v1, type: "Inspection", title: "Annual inspection (sample)", provider: "", reference: "", issueDate: addDays(today, -370), expiryDate: addDays(today, -5), cost: 55, leadDays: 30, sample: true }
      ],
      expenses: [
        { id: "sample-expense-1", vehicleId: v1, date: addDays(today, -12), title: "City parking (sample)", category: "Parking", amount: 18.50, sample: true },
        { id: "sample-expense-2", vehicleId: v1, date: addDays(today, -40), title: "Motorway tolls (sample)", category: "Tolls", amount: 24.00, sample: true }
      ],
      pro: { licenseKey: "", activatedAt: "" }
    });
  }

  return {
    KM_PER_MILE, L_PER_GAL_US, L_PER_GAL_UK, CURRENCIES, DOC_TYPES, EXPENSE_CATEGORIES, SERVICE_CATEGORIES,
    uid, isValidDate, todayStr, addDays, addMonths, daysBetween,
    distToKm, kmToDist, volToLitres, litresToVol, distLabel, volLabel,
    convertConsumption, consumptionLabel, formatMoney, round2,
    sanitizeState, defaultSettings, fuelSegments, averageConsumption,
    scheduleStatus, documentStatus, collectReminders,
    vehicleStats, monthlySpend, categoryTotals, matchesQuery,
    csvEscape, toCsv, parseCsv, parseNumber, parseBool, importCsvRows, validateBackup, stateCounts,
    LIMITS, wouldExceedCap, IMPORT_FILE_MAX_BYTES,
    LARGE_STATE_WARN_CHARS, serializedChars, storageSizeWarning,
    MAX_MONEY, MAX_ODO_KM, MAX_VOLUME_L,
    ENTITLEMENTS, validateLicenseKey, licenseChecksum, hasEntitlement, sampleState
  };
});

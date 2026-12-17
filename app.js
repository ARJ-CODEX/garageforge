/* GarageForge app. Copyright (c) A.R.J. All rights reserved.
   Offline-first; all user text is rendered with textContent (never innerHTML). */
(function () {
  "use strict";
  const C = window.GarageCore;
  const KEY = "garageforge.v1";
  const $ = (sel, el) => (el || document).querySelector(sel);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const today = () => C.todayStr();

  /* ---------- motion (transform/opacity only; reduced-motion aware) ---------- */
  const reducedMotion = () =>
    typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  function animateEl(node, frames, options) {
    if (!node || reducedMotion() || typeof node.animate !== "function") return;
    try { node.animate(frames, Object.assign({ duration: 260, easing: "cubic-bezier(.22,.9,.28,1)" }, options || {})); }
    catch (e) { /* animation is decoration; never break the action */ }
  }
  let toastTimer = null;
  function toast(msg, kind, action) {
    const t = $("#toast");
    if (!t) return;
    t.textContent = "";
    t.append(el("span", "", msg));
    if (action) {
      const b = el("button", "toast-action", action.label); b.type = "button";
      b.addEventListener("click", () => { t.classList.remove("show"); action.onClick(); });
      t.append(b);
    }
    t.className = "show toast-" + (kind || "success") + (action ? " has-action" : "");
    if (kind === "error") {
      animateEl(t, [
        { transform: "translate(calc(-50% - 7px),0)" }, { transform: "translate(calc(-50% + 6px),0)" },
        { transform: "translate(calc(-50% - 4px),0)" }, { transform: "translate(-50%,0)" }
      ], { duration: 320 });
    } else if (kind !== "loading") {
      animateEl(t, [
        { transform: "translate(-50%,10px) scale(.94)" }, { transform: "translate(-50%,0) scale(1.02)", offset: .6 },
        { transform: "translate(-50%,0) scale(1)" }
      ], { duration: 300 });
    }
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), kind === "loading" ? 12000 : action ? 10000 : kind === "error" ? 7000 : 3400);
  }

  /* ---------- state ---------- */
  const PREV_KEY = KEY + ".prev";
  let state, storageOk = true, loadWarning = "";
  let preservedRaw = ""; // unreadable saved bytes, downloadable for recovery
  let lastKnownRaw = null; // exact stored bytes this tab last read or wrote
  let pendingExternalRaw; // newer data from another tab, held while a form is open
  let undoSnapshot = null; // {label, state} in memory; mirrored to PREV_KEY when storage allows
  function parseStored(raw) {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) ||
        !Array.isArray(parsed.vehicles)) throw new Error("bad shape");
    return C.sanitizeState(parsed);
  }
  function load() {
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { storageOk = false; }
    lastKnownRaw = raw;
    if (!raw) { state = C.sampleState(today()); if (storageOk) save(); return; }
    try {
      state = parseStored(raw);
    } catch (e) {
      /* Never silently overwrite unreadable data with samples: keep the raw
         bytes under a recovery key first, then warn visibly. */
      storageOk = false;
      preservedRaw = raw;
      loadWarning = "Your saved GarageForge data could not be read, so sample data is shown instead. " +
        "The unreadable data was preserved on this device; download the preserved copy before making changes.";
      try { localStorage.setItem(KEY + ".unreadable", raw); }
      catch (e2) { loadWarning += " It could not be preserved (storage unavailable)."; }
      state = C.sampleState(today());
    }
    try {
      const prev = localStorage.getItem(PREV_KEY);
      if (prev) { const p = JSON.parse(prev); if (p && p.state) undoSnapshot = { label: p.label || "last change", state: C.sanitizeState(p.state) }; }
    } catch (e) { /* undo mirror is best-effort */ }
  }
  /* Multi-tab safety: another tab's newer data must never be silently
     overwritten by this tab's stale copy. The storage event syncs this tab
     (deferred while a form is open), and save() re-checks as a backstop. */
  function applyExternal(raw) {
    pendingExternalRaw = undefined;
    if (raw === lastKnownRaw) return true;
    if (!raw) {
      state = C.sanitizeState({}); state.welcomeDismissed = true;
      lastKnownRaw = null; activeVehicleId = "";
    } else {
      try { state = parseStored(raw); }
      catch (e) {
        preservedRaw = raw; storageOk = false;
        try { localStorage.setItem(KEY + ".unreadable", raw); } catch (ignored) {}
        loadWarning = "Data saved by another tab could not be read and was " +
          "preserved unchanged. Download the preserved copy before editing.";
        render();
        return false;
      }
      lastKnownRaw = raw;
      if (!vehicleById(activeVehicleId))
        activeVehicleId = (state.vehicles.find((v) => !v.archived) ||
          state.vehicles[0] || {}).id || "";
    }
    storageOk = true;
    render();
    toast("GarageForge data was updated in another tab and has been reloaded here.");
    return true;
  }
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY || e.newValue === lastKnownRaw) return;
    if (typeof modalState !== "undefined" && modalState) {
      pendingExternalRaw = e.newValue;
      toast("GarageForge data changed in another tab. Finish or close this " +
        "form; the newer data will then be reloaded here.", "error");
      return;
    }
    applyExternal(e.newValue);
  });
  /* Returns true only when the data actually reached storage, so callers
     never announce success over a quota failure. */
  function save() {
    const serialized = JSON.stringify(state);
    let current;
    try { current = localStorage.getItem(KEY); }
    catch (e) { current = lastKnownRaw; }
    if (current !== lastKnownRaw && current !== serialized) {
      if (applyExternal(current))
        toast("Not saved: GarageForge data changed in another tab, so the " +
          "newer data was reloaded here. Please repeat your change.", "error");
      return false;
    }
    try {
      localStorage.setItem(KEY, serialized);
      lastKnownRaw = serialized;
      storageOk = true;
      return true;
    } catch (e) {
      /* The persisted undo mirror is expendable next to the main data:
         drop it and retry once before declaring the save failed. The
         in-memory undo snapshot still works for this session. */
      try {
        if (localStorage.getItem(PREV_KEY) !== null) {
          localStorage.removeItem(PREV_KEY);
          localStorage.setItem(KEY, serialized);
          lastKnownRaw = serialized;
          storageOk = true;
          return true;
        }
      } catch (e2) { /* fall through to the warning */ }
      storageOk = false;
      toast("Storage is full or unavailable — this change is NOT saved. Export a backup from Settings now.", "error");
      return false;
    }
  }
  /* Snapshot before destructive/import actions: one-step undo, in the toast
     and later from Settings. Mirroring to storage is best-effort (quota). */
  function snapshotBefore(label) {
    undoSnapshot = { label, state: JSON.parse(JSON.stringify(state)) };
    try {
      const serialized = JSON.stringify({ label, state: undoSnapshot.state });
      /* Mirroring a large state would double storage use and could itself
         push the main save over quota: keep big snapshots memory-only. */
      if (serialized.length < 1500000) localStorage.setItem(PREV_KEY, serialized);
      else localStorage.removeItem(PREV_KEY);
    } catch (e) { /* memory-only undo for this session */ }
  }
  function restoreUndo() {
    if (!undoSnapshot) { toast("Nothing to undo.", "error"); return; }
    const label = undoSnapshot.label;
    state = C.sanitizeState(undoSnapshot.state);
    activeVehicleId = (state.vehicles.find((v) => !v.archived) || state.vehicles[0] || {}).id || "";
    if (save()) {
      undoSnapshot = null;
      try { localStorage.removeItem(PREV_KEY); } catch (e) {}
      toast("Undone: " + label + ".");
    }
    /* On a failed save the undo snapshot is kept, so Undo in Settings can
       be retried after freeing space instead of being lost. */
    render();
  }
  const undoAction = () => ({ label: "Undo", onClick: restoreUndo });
  load();

  let view = "dashboard";
  let activeVehicleId = (state.vehicles.find((v) => !v.archived) || state.vehicles[0] || {}).id || "";
  let historyStack = [];
  const filters = { fuelQ: "", fuelVehicle: "active", serviceQ: "", serviceCat: "all", docQ: "", statsVehicle: "active", reminderFilter: "all" };

  const S = () => state.settings;
  const vehicleById = (id) => state.vehicles.find((v) => v.id === id);
  const activeVehicle = () => vehicleById(activeVehicleId) || state.vehicles[0] || null;
  const money = (n) => C.formatMoney(n, S().currency);
  const dist = (km, digits) => km === null || km === undefined ? "—" :
    C.kmToDist(km, S().distanceUnit).toLocaleString("en-US", { maximumFractionDigits: digits === undefined ? 0 : digits }) + " " + C.distLabel(S().distanceUnit);
  const vol = (l) => l === null || l === undefined ? "—" :
    C.litresToVol(l, S().volumeUnit).toLocaleString("en-US", { maximumFractionDigits: 2 }) + " " + C.volLabel(S().volumeUnit);
  const consumption = (l100) => {
    const v = C.convertConsumption(l100, S().consumptionMode);
    return v === null ? "—" : v.toFixed(2) + " " + C.consumptionLabel(S().consumptionMode);
  };
  const costPerDist = (perKm) => perKm === null || perKm === undefined ? "—" :
    money(perKm * (S().distanceUnit === "mi" ? C.KM_PER_MILE : 1)) + " / " + C.distLabel(S().distanceUnit);

  /* ---------- navigation ---------- */
  const NAV = [
    ["dashboard", "Dashboard"], ["vehicles", "Vehicles"], ["fuel", "Fuel"],
    ["service", "Service"], ["reminders", "Reminders"], ["documents", "Documents"],
    ["stats", "Statistics"], ["guide", "Guide"], ["settings", "Settings"]
  ];
  const TITLES = {
    dashboard: ["Dashboard", "Your garage at a glance"],
    vehicles: ["Vehicles", "Every vehicle you track"],
    fuel: ["Fuel log", "Fill-ups and consumption"],
    service: ["Service & expenses", "Repairs, maintenance and other costs"],
    reminders: ["Reminders", "Due and overdue maintenance and documents"],
    documents: ["Documents", "Insurance, registration, inspection and more"],
    stats: ["Statistics", "Costs, consumption and trends"],
    guide: ["Guide", "How to use GarageForge"],
    settings: ["Settings", "Units, currency, data and Pro"]
  };
  function dueCount() {
    return C.collectReminders(state, today()).filter((r) => r.state === "overdue" || r.state === "due").length;
  }
  function renderNav() {
    const nav = $("#navItems"); nav.textContent = "";
    const due = dueCount();
    for (const [id, label] of NAV) {
      const b = el("button", "nav-item" + (view === id ? " active" : ""));
      b.type = "button"; b.setAttribute("role", "listitem");
      if (view === id) b.setAttribute("aria-current", "page");
      b.append(el("span", "", label));
      if (id === "reminders" && due > 0) b.append(el("span", "nav-badge", String(due)));
      b.addEventListener("click", () => go(id));
      nav.append(b);
    }
    const picker = $("#vehiclePicker");
    picker.textContent = "";
    for (const v of state.vehicles) {
      const o = el("option", "", v.name + (v.archived ? " (archived)" : ""));
      o.value = v.id; picker.append(o);
    }
    if (!state.vehicles.length) { const o = el("option", "", "No vehicle yet"); o.value = ""; picker.append(o); }
    picker.value = activeVehicleId;
    $("#vehiclePickerWrap").hidden = !state.vehicles.length;
  }
  function go(next, push) {
    if (next === view) { render(); return; }
    if (push !== false) { historyStack.push(view); try { history.pushState({ view: next }, ""); } catch (e) {} }
    view = next; render();
    $("#view").focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }
  function goBack() {
    const prev = historyStack.pop();
    if (prev) { view = prev; render(); }
  }
  window.addEventListener("popstate", () => { goBack(); });

  /* ---------- modal framework (unsaved confirm only on data loss) ---------- */
  let modalState = null;
  function closeBackdrop(backdrop, instant) {
    if (!backdrop || backdrop.dataset.closing) return;
    backdrop.dataset.closing = "1";
    if (instant || reducedMotion()) { backdrop.remove(); return; }
    backdrop.classList.add("closing");
    backdrop.setAttribute("aria-hidden", "true");
    setTimeout(() => backdrop.remove(), 200);
  }
  function openModal(title, build) {
    closeModal(true);
    const backdrop = el("div", "modal-backdrop");
    const modal = el("div", "modal");
    modal.setAttribute("role", "dialog"); modal.setAttribute("aria-modal", "true"); modal.setAttribute("aria-label", title);
    const head = el("div", "modal-head");
    head.append(el("h2", "", title));
    const closeBtn = el("button", "icon-btn", "×"); closeBtn.type = "button"; closeBtn.setAttribute("aria-label", "Close");
    head.append(closeBtn);
    const body = el("div");
    modal.append(head, body);
    backdrop.append(modal);
    $("#modalRoot").append(backdrop);
    modalState = { backdrop, dirty: false, onClose: null, returnFocus: document.activeElement };
    const requestClose = () => {
      if (modalState && modalState.dirty) {
        confirmDialog("Discard unsaved changes?", "You have unsaved changes in this form. Close without saving?",
          "Discard changes", () => closeModal(), "Keep editing");
      } else closeModal();
    };
    closeBtn.addEventListener("click", requestClose);
    backdrop.addEventListener("mousedown", (e) => { if (e.target === backdrop) requestClose(); });
    modalState.requestClose = requestClose;
    build(body, {
      markDirty: () => { if (modalState) modalState.dirty = true; },
      close: () => closeModal()
    });
    const first = modal.querySelector("input,select,textarea,button:not([aria-label='Close'])");
    if (first) first.focus();
    return modal;
  }
  function closeModal(instant) {
    if (modalState) {
      if (pendingExternalRaw !== undefined) {
        const raw = pendingExternalRaw;
        setTimeout(() => applyExternal(raw), 0);
      }
      const done = modalState; modalState = null;
      closeBackdrop(done.backdrop, instant);
      if (!instant && done.returnFocus && done.returnFocus.isConnected &&
          typeof done.returnFocus.focus === "function") done.returnFocus.focus({ preventScroll: true });
    }
    if (!instant) renderNav();
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (modalState) modalState.requestClose();
      else if (historyStack.length) goBack();
    }
  });
  function confirmDialog(title, message, confirmLabel, onConfirm, cancelLabel) {
    const prev = modalState;
    const backdrop = el("div", "modal-backdrop");
    const modal = el("div", "modal modal-confirm");
    modal.setAttribute("role", "alertdialog"); modal.setAttribute("aria-modal", "true"); modal.setAttribute("aria-label", title);
    modal.append(el("h2", "", title), el("p", "", message));
    const actions = el("div", "modal-actions");
    const cancel = el("button", "btn", cancelLabel || "Cancel"); cancel.type = "button";
    const ok = el("button", "btn btn-red", confirmLabel); ok.type = "button";
    actions.append(cancel, ok); modal.append(actions); backdrop.append(modal);
    $("#modalRoot").append(backdrop);
    const returnFocus = document.activeElement;
    const cleanup = (restore) => {
      closeBackdrop(backdrop, false);
      if (restore && returnFocus && returnFocus.isConnected && typeof returnFocus.focus === "function")
        returnFocus.focus({ preventScroll: true });
    };
    cancel.addEventListener("click", () => cleanup(true));
    backdrop.addEventListener("mousedown", (e) => { if (e.target === backdrop) cleanup(true); });
    ok.addEventListener("click", () => { cleanup(false); if (prev && modalState === prev) closeModal(); onConfirm(); });
    cancel.focus();
  }

  /* ---------- form helpers ---------- */
  function field(labelText, input, hint, full) {
    const f = el("div", "field" + (full ? " full" : ""));
    const id = "f-" + Math.random().toString(36).slice(2, 8);
    input.id = id;
    const lab = el("label", "", labelText); lab.htmlFor = id;
    f.append(lab, input);
    if (hint) f.append(el("span", "hint", hint));
    return f;
  }
  function textInput(value, attrs) {
    const i = el("input"); i.type = "text"; i.value = value || "";
    Object.assign(i, attrs || {}); return i;
  }
  function numInput(value, step) {
    const i = el("input"); i.type = "number"; i.inputMode = "decimal";
    i.min = "0"; i.step = step || "any";
    if (value !== null && value !== undefined && value !== "") i.value = value;
    return i;
  }
  function dateInput(value) { const i = el("input"); i.type = "date"; i.value = value || ""; return i; }
  function selectInput(options, value) {
    const s = el("select");
    for (const [val, label] of options) { const o = el("option", "", label); o.value = val; s.append(o); }
    s.value = value; return s;
  }
  function checkField(labelText, checked) {
    const wrap = el("label", "check-field");
    const i = el("input"); i.type = "checkbox"; i.checked = !!checked;
    wrap.append(i, el("span", "", labelText));
    return { wrap, input: i };
  }
  function formShell(body, api, saveLabel, onSave) {
    const grid = el("div", "form-grid");
    const error = el("p", "field-error"); error.setAttribute("role", "alert");
    const actions = el("div", "modal-actions");
    const cancel = el("button", "btn", "Cancel"); cancel.type = "button";
    const saveBtn = el("button", "btn btn-gold", saveLabel); saveBtn.type = "button";
    actions.append(cancel, saveBtn);
    body.append(grid, error, actions);
    body.addEventListener("input", api.markDirty);
    body.addEventListener("change", api.markDirty);
    cancel.addEventListener("click", () => modalState && modalState.requestClose());
    saveBtn.addEventListener("click", () => {
      const problem = onSave();
      if (problem) {
        error.textContent = problem;
        error.classList.add("show");
        animateEl(error, [{ opacity: 0, transform: "translateY(-4px)" }, { opacity: 1, transform: "none" }]);
        animateEl(saveBtn, [
          { transform: "translateX(0)" }, { transform: "translateX(-5px)" },
          { transform: "translateX(4px)" }, { transform: "translateX(0)" }
        ], { duration: 280 });
        return;
      }
      saveBtn.classList.add("is-success");
      api.close(); save(); render();
    });
    return grid;
  }
  const numVal = (input) => C.parseNumber(input.value);
  function vehicleOptions() { return state.vehicles.filter((v) => !v.archived).map((v) => [v.id, v.name]); }
  function bumpOdometer(vehicleId, km) {
    const v = vehicleById(vehicleId);
    if (v && km !== null && km > v.currentOdometerKm) v.currentOdometerKm = km;
  }

  /* ---------- editors ---------- */
  function editVehicle(existing) {
    openModal(existing ? "Edit vehicle" : "Add vehicle", (body, api) => {
      const v = existing || {};
      const name = textInput(v.name, { maxLength: 80, placeholder: "e.g. Family hatchback" });
      const make = textInput(v.make, { maxLength: 60 });
      const model = textInput(v.model, { maxLength: 60 });
      const year = numInput(v.year, "1");
      const plate = textInput(v.plate, { maxLength: 24 });
      const fuelType = selectInput(["Petrol", "Diesel", "Electric", "Hybrid", "LPG", "Other"].map((x) => [x, x]), v.fuelType || "Petrol");
      const odo = numInput(existing ? round1(C.kmToDist(v.currentOdometerKm, S().distanceUnit)) : "", "any");
      const initial = numInput(existing ? round1(C.kmToDist(v.initialOdometerKm, S().distanceUnit)) : "", "any");
      const tank = numInput(v.tankCapacityL ? round2(C.litresToVol(v.tankCapacityL, S().volumeUnit)) : "", "any");
      const notes = textInput(v.notes, { maxLength: 1000 });
      const grid = formShell(body, api, existing ? "Save vehicle" : "Create vehicle", () => {
        if (!name.value.trim()) return "Give the vehicle a name.";
        const odoVal = odo.value === "" ? 0 : numVal(odo);
        const initVal = initial.value === "" ? odoVal : numVal(initial);
        if (odoVal === null || odoVal < 0) return "Current odometer must be a number of 0 or more.";
        if (initVal === null || initVal < 0) return "Starting odometer must be a number of 0 or more.";
        if (initVal > odoVal) return "Starting odometer cannot be higher than the current odometer.";
        const yearVal = year.value === "" ? null : numVal(year);
        if (yearVal !== null && (yearVal < 1900 || yearVal > 2100)) return "Year must be between 1900 and 2100.";
        const tankVal = tank.value === "" ? null : numVal(tank);
        if (tankVal !== null && tankVal <= 0) return "Tank capacity must be more than 0.";
        const data = {
          id: existing ? existing.id : C.uid(), name: name.value.trim(), make: make.value.trim(),
          model: model.value.trim(), year: yearVal, plate: plate.value.trim(), vin: v.vin || "",
          fuelType: fuelType.value,
          currentOdometerKm: C.distToKm(odoVal, S().distanceUnit),
          initialOdometerKm: C.distToKm(initVal, S().distanceUnit),
          tankCapacityL: tankVal === null ? null : C.volToLitres(tankVal, S().volumeUnit),
          purchaseDate: v.purchaseDate || "", purchasePrice: v.purchasePrice ?? null,
          notes: notes.value.trim(), archived: v.archived === true, sample: false
        };
        if (existing) Object.assign(existing, data);
        else { state.vehicles.push(data); activeVehicleId = data.id; state.welcomeDismissed = true; }
        toast(existing ? "Vehicle saved." : "Vehicle created. Add your first fuel fill-up next.");
        return null;
      });
      grid.append(
        field("Vehicle name *", name, "Only a name is required.", true),
        field("Make", make), field("Model", model),
        field("Year", year), field("Plate", plate),
        field("Fuel type", fuelType),
        field("Current odometer (" + C.distLabel(S().distanceUnit) + ")", odo),
        field("Odometer when tracking started (" + C.distLabel(S().distanceUnit) + ")", initial, "Used for cost per distance. Leave blank to use the current reading."),
        field("Tank capacity (" + C.volLabel(S().volumeUnit) + ")", tank),
        field("Notes", notes, "", true)
      );
    });
  }
  const round1 = (n) => Math.round(n * 10) / 10;
  const round2 = (n) => Math.round(n * 100) / 100;

  function needVehicle() {
    if (!state.vehicles.length) {
      confirmDialog("Add a vehicle first", "GarageForge needs a vehicle before it can store this entry.", "Add vehicle", () => editVehicle(null), "Not now");
      return true;
    }
    return false;
  }

  function editFuel(existing) {
    if (needVehicle()) return;
    openModal(existing ? "Edit fill-up" : "Add fill-up", (body, api) => {
      const f = existing || {};
      const vehicle = selectInput(vehicleOptions(), f.vehicleId || activeVehicleId);
      const date = dateInput(f.date || today());
      const av = activeVehicle();
      const odo = numInput(existing ? round1(C.kmToDist(f.odometerKm, S().distanceUnit))
        : av ? round1(C.kmToDist(av.currentOdometerKm, S().distanceUnit)) : "", "any");
      const volume = numInput(existing ? round2(C.litresToVol(f.volumeL, S().volumeUnit)) : "", "any");
      const price = numInput("", "any");
      const total = numInput(existing && f.totalCost !== null ? f.totalCost : "", "any");
      const full = checkField("Full tank (filled to first click)", existing ? f.fullTank : true);
      const missed = checkField("Missed a previous fill-up", f.missedPrevious);
      const station = textInput(f.station, { maxLength: 80 });
      const notes = textInput(f.notes, { maxLength: 500 });
      const syncTotal = () => {
        const v = numVal(volume), p = numVal(price);
        if (v !== null && p !== null && v > 0 && p >= 0) total.value = round2(v * p);
      };
      volume.addEventListener("input", syncTotal);
      price.addEventListener("input", syncTotal);
      const grid = formShell(body, api, existing ? "Save fill-up" : "Add fill-up", () => {
        if (!C.isValidDate(date.value)) return "Enter a valid date.";
        const odoVal = numVal(odo), volVal = numVal(volume);
        if (odoVal === null || odoVal < 0) return "Odometer must be a number of 0 or more.";
        if (volVal === null || volVal <= 0) return "Volume must be more than 0.";
        const totalVal = total.value === "" ? null : numVal(total);
        if (totalVal !== null && totalVal < 0) return "Total cost cannot be negative.";
        const data = {
          id: existing ? existing.id : C.uid(), vehicleId: vehicle.value, date: date.value,
          odometerKm: C.distToKm(odoVal, S().distanceUnit),
          volumeL: C.volToLitres(volVal, S().volumeUnit), totalCost: totalVal,
          fullTank: full.input.checked, missedPrevious: missed.input.checked,
          station: station.value.trim(), notes: notes.value.trim(), sample: false
        };
        if (existing) Object.assign(existing, data); else state.fuel.push(data);
        bumpOdometer(data.vehicleId, data.odometerKm);
        toast("Fill-up saved.");
        return null;
      });
      grid.append(
        field("Vehicle", vehicle), field("Date *", date),
        field("Odometer (" + C.distLabel(S().distanceUnit) + ") *", odo),
        field("Volume (" + C.volLabel(S().volumeUnit) + ") *", volume),
        field("Price per " + C.volLabel(S().volumeUnit) + " (" + S().currency + ")", price, "Optional: fills in the total for you."),
        field("Total cost (" + S().currency + ")", total),
        full.wrap, missed.wrap,
        field("Station", station), field("Notes", notes)
      );
    });
  }

  function editService(existing) {
    if (needVehicle()) return;
    openModal(existing ? "Edit service entry" : "Add service or repair", (body, api) => {
      const s = existing || {};
      const vehicle = selectInput(vehicleOptions(), s.vehicleId || activeVehicleId);
      const title = textInput(s.title, { maxLength: 120, placeholder: "e.g. Oil and filter change" });
      const category = selectInput(C.SERVICE_CATEGORIES.map((x) => [x, x]), s.category || "Oil and filters");
      const date = dateInput(s.date || today());
      const odo = numInput(s.odometerKm !== null && s.odometerKm !== undefined ? round1(C.kmToDist(s.odometerKm, S().distanceUnit)) : "", "any");
      const cost = numInput(s.cost ?? "", "any");
      const provider = textInput(s.provider, { maxLength: 80 });
      const nextDate = dateInput(s.nextDate || "");
      const nextOdo = numInput(s.nextOdometerKm ? round1(C.kmToDist(s.nextOdometerKm, S().distanceUnit)) : "", "any");
      const notes = textInput(s.notes, { maxLength: 1000 });
      const grid = formShell(body, api, existing ? "Save entry" : "Add entry", () => {
        if (!title.value.trim()) return "Give the entry a title.";
        if (!C.isValidDate(date.value)) return "Enter a valid date.";
        const costVal = cost.value === "" ? 0 : numVal(cost);
        if (costVal === null || costVal < 0) return "Cost cannot be negative.";
        const odoVal = odo.value === "" ? null : numVal(odo);
        if (odoVal !== null && odoVal < 0) return "Odometer cannot be negative.";
        if (nextDate.value && !C.isValidDate(nextDate.value)) return "Next-due date is not valid.";
        const nextOdoVal = nextOdo.value === "" ? null : numVal(nextOdo);
        if (nextOdoVal !== null && nextOdoVal < 0) return "Next-due odometer cannot be negative.";
        const data = {
          id: existing ? existing.id : C.uid(), vehicleId: vehicle.value, title: title.value.trim(),
          category: category.value, date: date.value,
          odometerKm: odoVal === null ? null : C.distToKm(odoVal, S().distanceUnit),
          cost: costVal, provider: provider.value.trim(),
          nextDate: nextDate.value,
          nextOdometerKm: nextOdoVal === null ? null : C.distToKm(nextOdoVal, S().distanceUnit),
          notes: notes.value.trim(), sample: false
        };
        if (existing) Object.assign(existing, data); else state.services.push(data);
        bumpOdometer(data.vehicleId, data.odometerKm);
        toast("Service entry saved.");
        return null;
      });
      grid.append(
        field("Title *", title, "", true), field("Vehicle", vehicle), field("Category", category),
        field("Date *", date), field("Odometer (" + C.distLabel(S().distanceUnit) + ")", odo),
        field("Cost (" + S().currency + ")", cost), field("Garage / provider", provider),
        field("Next due date (optional)", nextDate, "Adds a reminder."),
        field("Next due odometer (optional)", nextOdo),
        field("Notes", notes, "", true)
      );
    });
  }

  function editExpense(existing) {
    if (needVehicle()) return;
    openModal(existing ? "Edit expense" : "Add expense", (body, api) => {
      const e = existing || {};
      const vehicle = selectInput(vehicleOptions(), e.vehicleId || activeVehicleId);
      const title = textInput(e.title, { maxLength: 120, placeholder: "e.g. City parking" });
      const category = selectInput(C.EXPENSE_CATEGORIES.map((x) => [x, x]), e.category || "Parking");
      const date = dateInput(e.date || today());
      const amount = numInput(e.amount ?? "", "any");
      const notes = textInput(e.notes, { maxLength: 500 });
      const grid = formShell(body, api, existing ? "Save expense" : "Add expense", () => {
        if (!title.value.trim()) return "Give the expense a title.";
        if (!C.isValidDate(date.value)) return "Enter a valid date.";
        const amt = numVal(amount);
        if (amt === null || amt < 0) return "Amount must be 0 or more.";
        const data = { id: existing ? existing.id : C.uid(), vehicleId: vehicle.value,
          title: title.value.trim(), category: category.value, date: date.value,
          amount: amt, odometerKm: e.odometerKm ?? null, notes: notes.value.trim(), sample: false };
        if (existing) Object.assign(existing, data); else state.expenses.push(data);
        toast("Expense saved.");
        return null;
      });
      grid.append(field("Title *", title, "", true), field("Vehicle", vehicle), field("Category", category),
        field("Date *", date), field("Amount (" + S().currency + ") *", amount), field("Notes", notes, "", true));
    });
  }

  function editSchedule(existing) {
    if (needVehicle()) return;
    openModal(existing ? "Edit maintenance schedule" : "Add maintenance schedule", (body, api) => {
      const s = existing || {};
      const vehicle = selectInput(vehicleOptions(), s.vehicleId || activeVehicleId);
      const title = textInput(s.title, { maxLength: 120, placeholder: "e.g. Oil and filter change" });
      const months = numInput(s.intervalMonths || "", "1");
      const intervalDist = numInput(s.intervalKm ? round1(C.kmToDist(s.intervalKm, S().distanceUnit)) : "", "any");
      const lastDate = dateInput(s.lastDate || today());
      const av = activeVehicle();
      const lastOdo = numInput(s.lastOdometerKm !== null && s.lastOdometerKm !== undefined
        ? round1(C.kmToDist(s.lastOdometerKm, S().distanceUnit))
        : av ? round1(C.kmToDist(av.currentOdometerKm, S().distanceUnit)) : "", "any");
      const leadDays = numInput(s.leadDays ?? 14, "1");
      const leadDist = numInput(s.leadKm !== undefined ? round1(C.kmToDist(s.leadKm, S().distanceUnit)) : 500, "any");
      const enabled = checkField("Schedule enabled", s.enabled !== false);
      const grid = formShell(body, api, existing ? "Save schedule" : "Add schedule", () => {
        if (!title.value.trim()) return "Give the schedule a title.";
        const mVal = months.value === "" ? null : numVal(months);
        const dVal = intervalDist.value === "" ? null : numVal(intervalDist);
        if ((mVal === null || mVal <= 0) && (dVal === null || dVal <= 0) && !(existing && existing.intervalDays))
          return "Set an interval in months, in distance, or both.";
        if (mVal !== null && (mVal <= 0 || !Number.isInteger(mVal))) return "Months must be a whole number of 1 or more.";
        if (lastDate.value && !C.isValidDate(lastDate.value)) return "Last-done date is not valid.";
        const lastOdoVal = lastOdo.value === "" ? null : numVal(lastOdo);
        if (lastOdoVal !== null && lastOdoVal < 0) return "Last-done odometer cannot be negative.";
        const data = {
          id: existing ? existing.id : C.uid(), vehicleId: vehicle.value, title: title.value.trim(),
          intervalMonths: mVal || null,
          intervalDays: mVal ? null : (existing ? existing.intervalDays || null : null),
          intervalKm: dVal ? C.distToKm(dVal, S().distanceUnit) : null,
          lastDate: lastDate.value,
          lastOdometerKm: lastOdoVal === null ? null : C.distToKm(lastOdoVal, S().distanceUnit),
          leadDays: Math.max(0, numVal(leadDays) ?? 14),
          leadKm: C.distToKm(Math.max(0, numVal(leadDist) ?? 0), S().distanceUnit),
          notes: s.notes || "", enabled: enabled.input.checked, sample: false
        };
        if (existing) Object.assign(existing, data); else state.schedules.push(data);
        toast("Schedule saved.");
        return null;
      });
      grid.append(
        field("Title *", title, "", true), field("Vehicle", vehicle),
        field("Repeat every (months)", months,
          existing && existing.intervalDays && !existing.intervalMonths
            ? "Currently repeats every " + existing.intervalDays + " days. Enter months to switch to calendar months, or leave blank to keep days."
            : "Calendar months (31 Jan + 1 month = 28 Feb). Leave blank for distance-only."),
        field("Repeat every (" + C.distLabel(S().distanceUnit) + ")", intervalDist, "Leave blank for time-only. Whichever comes first wins."),
        field("Last done date", lastDate),
        field("Last done odometer (" + C.distLabel(S().distanceUnit) + ")", lastOdo),
        field("Warn this many days before", leadDays),
        field("Warn this distance before (" + C.distLabel(S().distanceUnit) + ")", leadDist),
        enabled.wrap
      );
    });
  }

  function editDocument(existing) {
    if (needVehicle()) return;
    openModal(existing ? "Edit document" : "Add document", (body, api) => {
      const d = existing || {};
      const vehicle = selectInput(vehicleOptions(), d.vehicleId || activeVehicleId);
      const type = selectInput(C.DOC_TYPES.map((x) => [x, x]), d.type || "Insurance");
      const title = textInput(d.title, { maxLength: 120, placeholder: "e.g. Comprehensive insurance" });
      const provider = textInput(d.provider, { maxLength: 80 });
      const reference = textInput(d.reference, { maxLength: 60 });
      const issue = dateInput(d.issueDate || "");
      const expiry = dateInput(d.expiryDate || "");
      const cost = numInput(d.cost ?? "", "any");
      const lead = numInput(d.leadDays ?? 30, "1");
      const notes = textInput(d.notes, { maxLength: 1000 });
      const grid = formShell(body, api, existing ? "Save document" : "Add document", () => {
        if (issue.value && !C.isValidDate(issue.value)) return "Issue date is not valid.";
        if (expiry.value && !C.isValidDate(expiry.value)) return "Expiry date is not valid.";
        if (issue.value && expiry.value && expiry.value < issue.value) return "Expiry date is before the issue date.";
        const costVal = cost.value === "" ? 0 : numVal(cost);
        if (costVal === null || costVal < 0) return "Cost cannot be negative.";
        const data = {
          id: existing ? existing.id : C.uid(), vehicleId: vehicle.value, type: type.value,
          title: title.value.trim() || type.value, provider: provider.value.trim(),
          reference: reference.value.trim(), issueDate: issue.value, expiryDate: expiry.value,
          cost: costVal, leadDays: Math.max(0, numVal(lead) ?? 30), notes: notes.value.trim(), sample: false
        };
        if (existing) Object.assign(existing, data); else state.documents.push(data);
        toast("Document saved.");
        return null;
      });
      grid.append(
        field("Vehicle", vehicle), field("Type", type),
        field("Title", title, "Defaults to the type.", true),
        field("Provider", provider), field("Policy / reference number", reference),
        field("Issue date", issue), field("Expiry date", expiry),
        field("Cost (" + S().currency + ")", cost),
        field("Warn this many days before expiry", lead),
        field("Notes", notes, "", true)
      );
    });
  }

  function deleteItem(collection, id, label) {
    confirmDialog("Delete " + label + "?", "You can undo this right after deleting, or later from Settings.",
      "Delete", () => {
        snapshotBefore("delete " + label);
        state[collection] = state[collection].filter((x) => x.id !== id);
        const ok = save(); render();
        if (ok) toast("Deleted.", "success", undoAction());
      });
  }

  /* ---------- shared view pieces ---------- */
  function emptyState(title, message, buttonLabel, onClick) {
    const box = el("div", "empty");
    box.append(el("h2", "", title), el("p", "", message));
    if (buttonLabel) {
      const b = el("button", "btn btn-gold", buttonLabel); b.type = "button";
      b.addEventListener("click", onClick); box.append(b);
    }
    return box;
  }
  function statCard(label, value, sub) {
    const card = el("div", "card");
    card.append(el("div", "stat-label", label), el("div", "stat-num", value));
    if (sub) card.append(el("div", "muted small", sub));
    return card;
  }
  function statusPill(stateName) {
    const labels = { overdue: "Overdue", due: "Due soon", ok: "OK", unknown: "No date set", disabled: "Off" };
    return el("span", "pill pill-" + stateName, labels[stateName] || stateName);
  }
  function reminderText(r) {
    const parts = [];
    if (r.daysLeft !== null && r.daysLeft !== undefined) {
      parts.push(r.daysLeft < 0 ? Math.abs(r.daysLeft) + " days overdue"
        : r.daysLeft === 0 ? "due today" : "in " + r.daysLeft + " days");
      if (r.dueDate) parts.push("(" + r.dueDate + ")");
    }
    if (r.kmLeft !== null && r.kmLeft !== undefined) {
      parts.push(r.kmLeft < 0 ? dist(Math.abs(r.kmLeft)) + " overdue" : dist(r.kmLeft) + " left");
    }
    return parts.join(" · ") || "Set a last-done date or odometer to calculate this reminder.";
  }
  function welcomePanel() {
    const box = el("div", "welcome");
    box.append(el("h2", "", "Welcome to GarageForge"));
    box.append(el("p", "", "Sample vehicles, fill-ups, services and documents are loaded so you can explore every screen. " +
      "Create your own vehicle, keep exploring the samples, or remove the samples and start empty. Everything works offline and stays on this device."));
    const row = el("div", "row");
    const create = el("button", "btn btn-gold", "Create my first vehicle"); create.type = "button";
    create.addEventListener("click", () => editVehicle(null));
    const keep = el("button", "btn", "Keep the sample data"); keep.type = "button";
    keep.addEventListener("click", () => { state.welcomeDismissed = true; save(); render(); });
    const remove = el("button", "btn btn-ghost", "Remove samples, start empty"); remove.type = "button";
    remove.addEventListener("click", () => {
      confirmDialog("Remove sample data?", "All sample vehicles and their entries will be deleted. Anything you created yourself is kept. You can undo this from Settings.",
        "Remove samples", () => {
          snapshotBefore("remove sample data");
          const sampleIds = new Set(state.vehicles.filter((v) => v.sample).map((v) => v.id));
          state.vehicles = state.vehicles.filter((v) => !v.sample);
          for (const key of ["fuel", "services", "schedules", "documents", "expenses"])
            state[key] = state[key].filter((x) => !x.sample && !sampleIds.has(x.vehicleId));
          state.welcomeDismissed = true;
          activeVehicleId = (state.vehicles[0] || {}).id || "";
          const ok = save(); render(); if (ok) toast("Sample data removed.", "success", undoAction());
        });
    });
    row.append(create, keep, remove);
    box.append(row);
    return box;
  }
  const hasSamples = () => state.vehicles.some((v) => v.sample);

  /* odometer dial (SVG, text via textContent) */
  function dialSvg(fraction, centerText, subText) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 220 140"); svg.setAttribute("width", "220"); svg.setAttribute("height", "140");
    svg.setAttribute("role", "img"); svg.setAttribute("aria-label", centerText + " " + subText);
    const arc = (r, color, width, frac) => {
      const p = document.createElementNS(NS, "path");
      const a0 = Math.PI, a1 = Math.PI + Math.PI * Math.max(0, Math.min(1, frac));
      const x0 = 110 + r * Math.cos(a0), y0 = 120 + r * Math.sin(a0);
      const x1 = 110 + r * Math.cos(a1), y1 = 120 + r * Math.sin(a1);
      p.setAttribute("d", `M ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1}`);
      p.setAttribute("fill", "none"); p.setAttribute("stroke", color);
      p.setAttribute("stroke-width", width); p.setAttribute("stroke-linecap", "round");
      return p;
    };
    svg.append(arc(92, "#2c2c3a", 16, 1));
    const valueArc = arc(92, fraction > 0.85 ? "#e01e26" : "#f5c542", 16, fraction);
    valueArc.setAttribute("class", "dial-arc");
    valueArc.style.setProperty("--len", String(Math.PI * 92 * Math.max(0, Math.min(1, fraction))));
    svg.append(valueArc);
    const t = document.createElementNS(NS, "text");
    t.setAttribute("x", "110"); t.setAttribute("y", "104"); t.setAttribute("text-anchor", "middle");
    t.setAttribute("fill", "#ffe08a"); t.setAttribute("font-size", "27"); t.setAttribute("font-weight", "800");
    t.textContent = centerText;
    const s = document.createElementNS(NS, "text");
    s.setAttribute("x", "110"); s.setAttribute("y", "128"); s.setAttribute("text-anchor", "middle");
    s.setAttribute("fill", "#b8ab8a"); s.setAttribute("font-size", "12");
    s.textContent = subText;
    svg.append(t, s);
    return svg;
  }

  /* ---------- views ---------- */
  function viewDashboard(root) {
    if (!state.welcomeDismissed && hasSamples()) root.append(welcomePanel());
    if (!state.vehicles.length) {
      root.append(emptyState("No vehicles yet", "Add your first vehicle to start tracking fuel, services, reminders and documents.",
        "Create your first vehicle", () => editVehicle(null)));
      return;
    }
    const v = activeVehicle();
    const stats = C.vehicleStats(state, v.id);
    const reminders = C.collectReminders(state, today()).filter((r) => r.vehicleId === v.id);
    const urgent = reminders.filter((r) => r.state === "overdue" || r.state === "due");

    const hero = el("div", "card");
    const heroRow = el("div", "dial-wrap");
    const tracked = Math.max(0, v.currentOdometerKm - v.initialOdometerKm);
    const dialFrac = stats.averageL100 ? Math.min(1, stats.averageL100 / 15) : 0;
    heroRow.append(dialSvg(dialFrac,
      stats.averageL100 ? C.convertConsumption(stats.averageL100, S().consumptionMode).toFixed(1) : "—",
      "avg " + C.consumptionLabel(S().consumptionMode)));
    const heroText = el("div");
    heroText.append(el("h2", "", v.name));
    const meta = [v.make, v.model, v.year].filter(Boolean).join(" ");
    if (meta) heroText.append(el("p", "muted", meta));
    if (v.plate) { const p = el("p"); p.append(el("span", "plate", v.plate)); heroText.append(p); }
    heroText.append(el("p", "", "Odometer " + dist(v.currentOdometerKm) + " · tracked " + dist(tracked)));
    const quick = el("div", "row");
    for (const [label, fn] of [["+ Fill-up", () => editFuel(null)], ["+ Service", () => editService(null)], ["+ Expense", () => editExpense(null)]]) {
      const b = el("button", "btn btn-small", label); b.type = "button";
      b.addEventListener("click", fn); quick.append(b);
    }
    heroText.append(quick);
    heroRow.append(heroText);
    hero.append(heroRow);
    root.append(hero);

    const grid = el("div", "grid");
    grid.style.marginTop = "16px";
    grid.append(
      statCard("Total cost", money(stats.totalCost), stats.fuelCount + " fill-ups · " + stats.serviceCount + " services"),
      statCard("Cost per distance", costPerDist(stats.costPerKmAll), "all costs over tracked distance"),
      statCard("Last consumption", consumption(stats.lastL100), stats.segments.length + " measured tank(s)"),
      statCard("Fuel cost", money(stats.fuelCost), vol(stats.totalVolumeL) + " total")
    );
    root.append(grid);

    root.append(el("h2", "section-title", urgent.length ? "Needs attention" : "Reminders"));
    if (!reminders.length) {
      root.append(emptyState("No reminders yet", "Add a maintenance schedule or a document with an expiry date and GarageForge will warn you before it is due.",
        "Add maintenance schedule", () => editSchedule(null)));
    } else {
      const list = el("div", "list");
      for (const r of reminders.slice(0, 5)) list.append(reminderItem(r));
      root.append(list);
      if (reminders.length > 5) {
        const b = el("button", "btn btn-ghost", "See all reminders"); b.type = "button";
        b.addEventListener("click", () => go("reminders")); root.append(b);
      }
    }
  }

  function reminderItem(r) {
    const item = el("div", "list-item");
    const grow = el("div", "grow");
    grow.append(el("h3", "", r.title));
    grow.append(el("div", "muted small", r.vehicleName + " · " + reminderText(r)));
    item.append(statusPill(r.state), grow);
    if (r.kind === "schedule") {
      const done = el("button", "btn btn-small btn-gold", "Mark done"); done.type = "button";
      done.addEventListener("click", () => {
        const sch = state.schedules.find((s) => s.id === r.id);
        const v = vehicleById(r.vehicleId);
        if (sch) { sch.lastDate = today(); if (v) sch.lastOdometerKm = v.currentOdometerKm; }
        const ok = save(); render(); if (ok) toast("Marked done. Interval restarted from today.");
      });
      item.append(done);
    }
    return item;
  }

  function viewVehicles(root) {
    if (!state.vehicles.length) {
      root.append(emptyState("No vehicles yet", "Add your first vehicle to start tracking fuel, services, reminders and documents.",
        "Create your first vehicle", () => editVehicle(null)));
      return;
    }
    const grid = el("div", "grid");
    for (const v of state.vehicles) {
      const stats = C.vehicleStats(state, v.id);
      const card = el("div", "card");
      const head = el("div", "spread");
      head.append(el("h3", "", v.name + (v.archived ? " (archived)" : "")));
      if (v.id === activeVehicleId) head.append(el("span", "pill pill-ok", "Active"));
      card.append(head);
      const meta = [v.make, v.model, v.year, v.fuelType].filter(Boolean).join(" · ");
      if (meta) card.append(el("p", "muted small", meta));
      if (v.plate) { const p = el("p"); p.append(el("span", "plate", v.plate)); card.append(p); }
      card.append(el("p", "", "Odometer " + dist(v.currentOdometerKm)));
      card.append(el("p", "muted small", "Avg " + consumption(stats.averageL100) + " · total " + money(stats.totalCost)));
      if (v.notes) card.append(el("p", "muted small", v.notes));
      const row = el("div", "row");
      const use = el("button", "btn btn-small", "Use this vehicle"); use.type = "button";
      use.addEventListener("click", () => { activeVehicleId = v.id; render(); toast(v.name + " is now active."); });
      const edit = el("button", "btn btn-small", "Edit"); edit.type = "button";
      edit.addEventListener("click", () => editVehicle(v));
      const arch = el("button", "btn btn-small btn-ghost", v.archived ? "Restore" : "Archive"); arch.type = "button";
      arch.addEventListener("click", () => { v.archived = !v.archived; const ok = save(); render(); if (ok) toast(v.archived ? "Vehicle archived." : "Vehicle restored."); });
      const del = el("button", "btn btn-small btn-ghost", "Delete"); del.type = "button";
      del.addEventListener("click", () => {
        confirmDialog("Delete " + v.name + "?", "The vehicle and all its fuel, service, schedule, document and expense entries will be deleted. You can undo this right after, or later from Settings.",
          "Delete vehicle", () => {
            snapshotBefore("delete vehicle " + v.name);
            state.vehicles = state.vehicles.filter((x) => x.id !== v.id);
            for (const key of ["fuel", "services", "schedules", "documents", "expenses"])
              state[key] = state[key].filter((x) => x.vehicleId !== v.id);
            if (activeVehicleId === v.id) activeVehicleId = (state.vehicles[0] || {}).id || "";
            const ok = save(); render(); if (ok) toast("Vehicle deleted.", "success", undoAction());
          });
      });
      row.append(use, edit, arch, del);
      card.append(row);
      grid.append(card);
    }
    root.append(grid);
  }

  function toolbarSearch(placeholder, value, onInput) {
    let frame = 0;
    const input = el("input"); input.type = "search"; input.placeholder = placeholder;
    input.value = value; input.setAttribute("aria-label", placeholder);
    input.addEventListener("input", () => {
      if (frame) return;
      frame = requestAnimationFrame(() => { frame = 0; onInput(input.value); });
    });
    return input;
  }

  function viewFuel(root) {
    if (!state.vehicles.length) {
      root.append(emptyState("No vehicles yet", "Add a vehicle first, then record fill-ups to measure consumption.",
        "Create your first vehicle", () => editVehicle(null)));
      return;
    }
    const bar = el("div", "toolbar");
    const search = toolbarSearch("Search station, notes, date…", filters.fuelQ, (q) => { filters.fuelQ = q; renderList(); });
    const vehicleSel = selectInput([["active", "Active vehicle"], ["all", "All vehicles"]], filters.fuelVehicle);
    vehicleSel.setAttribute("aria-label", "Vehicle filter");
    vehicleSel.addEventListener("change", () => { filters.fuelVehicle = vehicleSel.value; renderList(); });
    bar.append(search, vehicleSel);
    root.append(bar);
    const holder = el("div"); root.append(holder);

    function renderList() {
      holder.textContent = "";
      let entries = state.fuel.filter((f) => filters.fuelVehicle === "all" || f.vehicleId === activeVehicleId);
      entries = entries.filter((f) => C.matchesQuery(
        [f.station, f.notes, f.date, (vehicleById(f.vehicleId) || {}).name], filters.fuelQ));
      entries.sort((a, b) => b.date.localeCompare(a.date) || b.odometerKm - a.odometerKm);
      if (!state.fuel.length) {
        holder.append(emptyState("No fill-ups yet",
          "Record a full-tank fill-up, drive, then record the next full fill. GarageForge calculates real consumption from those two readings.",
          "Add first fill-up", () => editFuel(null)));
        return;
      }
      if (!entries.length) { holder.append(emptyState("No matching fill-ups", "Try a different search or vehicle filter.")); return; }
      // consumption per closing fill
      const segByTo = new Map();
      const scopeVehicles = filters.fuelVehicle === "all" ? state.vehicles
        : state.vehicles.filter((v) => v.id === activeVehicleId);
      for (const v of scopeVehicles)
        for (const seg of C.fuelSegments(state.fuel.filter((f) => f.vehicleId === v.id))) segByTo.set(seg.toId, seg);
      const wrap = el("div", "table-wrap");
      const table = el("table");
      const thead = el("thead"); const hr = el("tr");
      for (const h of ["Date", "Vehicle", "Odometer", "Volume", "Cost", "Price", "Consumption", ""]) hr.append(el("th", "", h));
      thead.append(hr); table.append(thead);
      const tbody = el("tbody");
      for (const f of entries.slice(0, 100)) {
        const tr = el("tr");
        const seg = segByTo.get(f.id);
        const price = f.totalCost !== null && f.volumeL > 0
          ? money(f.totalCost / C.litresToVol(f.volumeL, S().volumeUnit)) + "/" + C.volLabel(S().volumeUnit) : "—";
        tr.append(
          el("td", "", f.date),
          el("td", "", (vehicleById(f.vehicleId) || {}).name || ""),
          el("td", "", dist(f.odometerKm)),
          el("td", "", vol(f.volumeL) + (f.fullTank ? " · full" : " · partial") + (f.missedPrevious ? " · missed prev." : "")),
          el("td", "", f.totalCost === null ? "—" : money(f.totalCost)),
          el("td", "", price),
          el("td", "", seg ? consumption(seg.l100) : "—")
        );
        const actions = el("td");
        const edit = el("button", "btn btn-small", "Edit"); edit.type = "button";
        edit.addEventListener("click", () => editFuel(f));
        const del = el("button", "btn btn-small btn-ghost", "Delete"); del.type = "button";
        del.addEventListener("click", () => deleteItem("fuel", f.id, "fill-up"));
        actions.append(edit, del);
        tr.append(actions);
        tbody.append(tr);
        if (f.station || f.notes) {
          const tr2 = el("tr");
          const td = el("td", "muted small", [f.station, f.notes].filter(Boolean).join(" · "));
          td.colSpan = 8; tr2.append(td); tbody.append(tr2);
        }
      }
      table.append(tbody); wrap.append(table); holder.append(wrap);
      if (entries.length > 100) holder.append(el("p", "muted small", "Showing the latest 100 of " + entries.length + " fill-ups. Use search to narrow down."));
    }
    renderList();
  }

  function viewService(root) {
    if (!state.vehicles.length) {
      root.append(emptyState("No vehicles yet", "Add a vehicle first, then keep its service and repair history here.",
        "Create your first vehicle", () => editVehicle(null)));
      return;
    }
    const bar = el("div", "toolbar");
    const search = toolbarSearch("Search title, category, provider…", filters.serviceQ, (q) => { filters.serviceQ = q; renderList(); });
    const catSel = selectInput([["all", "All categories"], ...C.SERVICE_CATEGORIES.map((c) => [c, c])], filters.serviceCat);
    catSel.setAttribute("aria-label", "Category filter");
    catSel.addEventListener("change", () => { filters.serviceCat = catSel.value; renderList(); });
    const addExpenseBtn = el("button", "btn", "+ Expense"); addExpenseBtn.type = "button";
    addExpenseBtn.addEventListener("click", () => editExpense(null));
    const addScheduleBtn = el("button", "btn", "+ Schedule"); addScheduleBtn.type = "button";
    addScheduleBtn.addEventListener("click", () => editSchedule(null));
    bar.append(search, catSel, addExpenseBtn, addScheduleBtn);
    root.append(bar);
    const holder = el("div"); root.append(holder);

    function renderList() {
      holder.textContent = "";
      let services = state.services.filter((s) => s.vehicleId === activeVehicleId);
      if (filters.serviceCat !== "all") services = services.filter((s) => s.category === filters.serviceCat);
      services = services.filter((s) => C.matchesQuery([s.title, s.category, s.provider, s.notes, s.date], filters.serviceQ));
      services.sort((a, b) => b.date.localeCompare(a.date));
      holder.append(el("h2", "section-title", "Service and repair history"));
      if (!state.services.some((s) => s.vehicleId === activeVehicleId)) {
        holder.append(emptyState("No service entries yet", "Log oil changes, tyres, brakes and repairs to build a complete history with costs.",
          "Add first service entry", () => editService(null)));
      } else if (!services.length) {
        holder.append(emptyState("No matching entries", "Try a different search or category."));
      } else {
        const list = el("div", "list");
        for (const s of services.slice(0, 200)) {
          const item = el("div", "list-item");
          const grow = el("div", "grow");
          grow.append(el("h3", "", s.title));
          grow.append(el("div", "muted small",
            [s.date, s.category, s.odometerKm !== null ? dist(s.odometerKm) : "", s.provider].filter(Boolean).join(" · ")));
          if (s.notes) grow.append(el("div", "muted small", s.notes));
          item.append(grow, el("strong", "", money(s.cost)));
          const edit = el("button", "btn btn-small", "Edit"); edit.type = "button";
          edit.addEventListener("click", () => editService(s));
          const del = el("button", "btn btn-small btn-ghost", "Delete"); del.type = "button";
          del.addEventListener("click", () => deleteItem("services", s.id, "service entry"));
          item.append(edit, del);
          list.append(item);
        }
        holder.append(list);
      }
      const expenses = state.expenses.filter((e) => e.vehicleId === activeVehicleId)
        .filter((e) => C.matchesQuery([e.title, e.category, e.notes, e.date], filters.serviceQ))
        .sort((a, b) => b.date.localeCompare(a.date));
      holder.append(el("h2", "section-title", "Other expenses"));
      if (!expenses.length) {
        holder.append(emptyState("No other expenses", "Parking, tolls, washing, fines and accessories go here so total cost stays honest.",
          "Add expense", () => editExpense(null)));
      } else {
        const list = el("div", "list");
        for (const e of expenses.slice(0, 200)) {
          const item = el("div", "list-item");
          const grow = el("div", "grow");
          grow.append(el("h3", "", e.title));
          grow.append(el("div", "muted small", e.date + " · " + e.category));
          item.append(grow, el("strong", "", money(e.amount)));
          const edit = el("button", "btn btn-small", "Edit"); edit.type = "button";
          edit.addEventListener("click", () => editExpense(e));
          const del = el("button", "btn btn-small btn-ghost", "Delete"); del.type = "button";
          del.addEventListener("click", () => deleteItem("expenses", e.id, "expense"));
          item.append(edit, del);
          list.append(item);
        }
        holder.append(list);
      }
      const schedules = state.schedules.filter((s) => s.vehicleId === activeVehicleId);
      holder.append(el("h2", "section-title", "Maintenance schedules"));
      if (!schedules.length) {
        holder.append(emptyState("No schedules yet", "Create repeating maintenance by months, distance, or both — for example oil every 12 months or 10,000 km.",
          "Add schedule", () => editSchedule(null)));
      } else {
        const list = el("div", "list");
        for (const sch of schedules.slice(0, 200)) {
          const st = C.scheduleStatus(sch, activeVehicle(), today());
          const item = el("div", "list-item");
          const grow = el("div", "grow");
          grow.append(el("h3", "", sch.title));
          const every = [sch.intervalMonths ? "every " + sch.intervalMonths + (sch.intervalMonths === 1 ? " month" : " months")
              : sch.intervalDays ? "every " + sch.intervalDays + " days" : "",
            sch.intervalKm ? "every " + dist(sch.intervalKm) : ""].filter(Boolean).join(" or ");
          grow.append(el("div", "muted small", every + " · " + reminderText(st)));
          item.append(statusPill(st.state), grow);
          const edit = el("button", "btn btn-small", "Edit"); edit.type = "button";
          edit.addEventListener("click", () => editSchedule(sch));
          const del = el("button", "btn btn-small btn-ghost", "Delete"); del.type = "button";
          del.addEventListener("click", () => deleteItem("schedules", sch.id, "schedule"));
          item.append(edit, del);
          list.append(item);
        }
        holder.append(list);
        if (schedules.length > 200)
          holder.append(el("p", "muted small", "Showing the first 200 of " +
            schedules.length + " schedules for this vehicle."));
      }
    }
    renderList();
  }

  function viewReminders(root) {
    const bar = el("div", "toolbar");
    const filterSel = selectInput([["all", "All reminders"], ["urgent", "Overdue and due soon"], ["overdue", "Overdue only"]], filters.reminderFilter);
    filterSel.setAttribute("aria-label", "Reminder filter");
    filterSel.addEventListener("change", () => { filters.reminderFilter = filterSel.value; render(); });
    bar.append(filterSel);
    root.append(bar);
    let reminders = C.collectReminders(state, today());
    if (filters.reminderFilter === "urgent") reminders = reminders.filter((r) => r.state === "overdue" || r.state === "due");
    if (filters.reminderFilter === "overdue") reminders = reminders.filter((r) => r.state === "overdue");
    if (!reminders.length) {
      root.append(emptyState("Nothing needs attention",
        "No overdue or due-soon maintenance, documents or next-service items. Add a schedule or document and GarageForge will watch the dates and mileage for you.",
        "Add maintenance schedule", () => editSchedule(null)));
      return;
    }
    const list = el("div", "list");
    for (const r of reminders.slice(0, 200)) list.append(reminderItem(r));
    root.append(list);
    if (reminders.length > 200)
      root.append(el("p", "muted small", "Showing the 200 most urgent of " +
        reminders.length + " reminders. Use the filter above to narrow down."));
    root.append(el("p", "muted small", "Reminders are calculated from dates and the current odometer each time you open GarageForge. Update the odometer after long trips for accurate mileage warnings."));
  }

  function viewDocuments(root) {
    if (!state.vehicles.length) {
      root.append(emptyState("No vehicles yet", "Add a vehicle first, then track its insurance and documents.",
        "Create your first vehicle", () => editVehicle(null)));
      return;
    }
    const bar = el("div", "toolbar");
    const search = toolbarSearch("Search type, provider, reference…", filters.docQ, (q) => { filters.docQ = q; renderList(); });
    bar.append(search);
    root.append(bar);
    const holder = el("div"); root.append(holder);
    function renderList() {
      holder.textContent = "";
      const docs = state.documents
        .filter((d) => C.matchesQuery([d.title, d.type, d.provider, d.reference, (vehicleById(d.vehicleId) || {}).name], filters.docQ))
        .sort((a, b) => (a.expiryDate || "9999").localeCompare(b.expiryDate || "9999"));
      if (!state.documents.length) {
        holder.append(emptyState("No documents yet", "Track insurance, registration, inspection and warranty expiry so nothing lapses unnoticed.",
          "Add first document", () => editDocument(null)));
        return;
      }
      if (!docs.length) { holder.append(emptyState("No matching documents", "Try a different search.")); return; }
      const list = el("div", "list");
      for (const d of docs.slice(0, 200)) {
        const st = C.documentStatus(d, today());
        const item = el("div", "list-item");
        const grow = el("div", "grow");
        grow.append(el("h3", "", d.title));
        grow.append(el("div", "muted small", [
          d.type, (vehicleById(d.vehicleId) || {}).name, d.provider, d.reference,
          d.expiryDate ? "expires " + d.expiryDate : "no expiry date",
          st.daysLeft !== null ? (st.daysLeft < 0 ? Math.abs(st.daysLeft) + " days ago" : "in " + st.daysLeft + " days") : ""
        ].filter(Boolean).join(" · ")));
        item.append(statusPill(st.state), grow, el("strong", "", d.cost ? money(d.cost) : ""));
        const edit = el("button", "btn btn-small", "Edit"); edit.type = "button";
        edit.addEventListener("click", () => editDocument(d));
        const del = el("button", "btn btn-small btn-ghost", "Delete"); del.type = "button";
        del.addEventListener("click", () => deleteItem("documents", d.id, "document"));
        item.append(edit, del);
        list.append(item);
      }
      holder.append(list);
      if (docs.length > 200)
        holder.append(el("p", "muted small", "Showing the 200 soonest-expiring of " +
          docs.length + " documents. Use search to narrow down."));
    }
    renderList();
  }

  /* ---------- charts (inline SVG) ---------- */
  function barChart(months) {
    const NS = "http://www.w3.org/2000/svg";
    const W = 640, H = 240, base = 205, max = Math.max(1, ...months.map((m) => m.total));
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("width", "100%");
    svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "Monthly spending chart");
    const bw = W / months.length;
    months.forEach((m, i) => {
      let y = base;
      for (const [field, color] of [["fuel", "#f5c542"], ["service", "#e01e26"], ["other", "#8a6d2f"]]) {
        const h = (m[field] / max) * 165;
        if (h > 0) {
          const r = document.createElementNS(NS, "rect");
          r.setAttribute("x", i * bw + 6); r.setAttribute("y", y - h);
          r.setAttribute("width", Math.max(4, bw - 12)); r.setAttribute("height", h);
          r.setAttribute("rx", 3); r.setAttribute("fill", color);
          r.setAttribute("class", "chart-bar");
          r.style.animationDelay = Math.min(i, 11) * 35 + "ms";
          const title = document.createElementNS(NS, "title");
          title.textContent = m.month + " " + field + ": " + money(m[field]);
          r.append(title); svg.append(r); y -= h;
        }
      }
      const t = document.createElementNS(NS, "text");
      t.setAttribute("x", i * bw + bw / 2); t.setAttribute("y", base + 20);
      t.setAttribute("text-anchor", "middle"); t.setAttribute("fill", "#b8ab8a"); t.setAttribute("font-size", "12");
      t.textContent = m.month.slice(2);
      svg.append(t);
    });
    const axis = document.createElementNS(NS, "line");
    axis.setAttribute("x1", 0); axis.setAttribute("x2", W);
    axis.setAttribute("y1", base); axis.setAttribute("y2", base);
    axis.setAttribute("stroke", "#2c2c3a");
    svg.append(axis);
    return svg;
  }
  function lineChart(allSegments) {
    const NS = "http://www.w3.org/2000/svg";
    const W = 640, H = 220, pad = 34;
    /* Sample evenly for the drawing only; statistics use every segment.
       Drawing one circle per segment freezes with tens of thousands. */
    const segments = allSegments.length <= 200 ? allSegments
      : allSegments.filter((_, i) =>
          i % Math.ceil(allSegments.length / 200) === 0 ||
          i === allSegments.length - 1);
    const values = segments.map((s) => C.convertConsumption(s.l100, S().consumptionMode));
    let min = Infinity, max = -Infinity;
    for (const v of values) { if (v < min) min = v; if (v > max) max = v; }
    const span = max - min || 1;
    const x = (i) => pad + (i / Math.max(1, values.length - 1)) * (W - pad * 2);
    const y = (v) => 24 + (1 - (v - min) / span) * (H - 70);
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("width", "100%");
    svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "Consumption trend chart");
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", values.map((v, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1)).join(" "));
    path.setAttribute("fill", "none"); path.setAttribute("stroke", "#f5c542"); path.setAttribute("stroke-width", "3");
    path.setAttribute("stroke-linejoin", "round");
    path.setAttribute("pathLength", "1"); path.setAttribute("class", "chart-line");
    svg.append(path);
    values.forEach((v, i) => {
      const c = document.createElementNS(NS, "circle");
      c.setAttribute("cx", x(i)); c.setAttribute("cy", y(v)); c.setAttribute("r", 5);
      c.setAttribute("fill", "#e01e26"); c.setAttribute("stroke", "#f5c542"); c.setAttribute("stroke-width", "2");
      c.setAttribute("class", "chart-point");
      c.style.animationDelay = 250 + Math.min(i, 14) * 45 + "ms";
      const title = document.createElementNS(NS, "title");
      title.textContent = segments[i].toDate + ": " + v.toFixed(2) + " " + C.consumptionLabel(S().consumptionMode);
      c.append(title); svg.append(c);
    });
    const label = document.createElementNS(NS, "text");
    label.setAttribute("x", pad); label.setAttribute("y", H - 8);
    label.setAttribute("fill", "#b8ab8a"); label.setAttribute("font-size", "12");
    label.textContent = segments[0].toDate + " → " + segments[segments.length - 1].toDate +
      " · " + C.consumptionLabel(S().consumptionMode);
    svg.append(label);
    return svg;
  }

  function viewStats(root) {
    if (!state.vehicles.length) {
      root.append(emptyState("No statistics yet", "Add a vehicle and record fill-ups and costs; statistics appear here automatically.",
        "Create your first vehicle", () => editVehicle(null)));
      return;
    }
    const bar = el("div", "toolbar");
    const sel = selectInput([["active", "Active vehicle"], ["all", "All vehicles"]], filters.statsVehicle);
    sel.setAttribute("aria-label", "Statistics scope");
    sel.addEventListener("change", () => { filters.statsVehicle = sel.value; render(); });
    bar.append(sel);
    root.append(bar);
    const all = filters.statsVehicle === "all";
    const v = activeVehicle();
    const scopeIds = all ? state.vehicles.map((x) => x.id) : [v.id];
    let totalCost = 0, fuelCost = 0, serviceCost = 0, otherCost = 0, segments = [];
    let activeStats = null;
    for (const id of scopeIds) {
      const st = C.vehicleStats(state, id);
      if (!all) activeStats = st;
      totalCost += st.totalCost; fuelCost += st.fuelCost; serviceCost += st.serviceCost;
      otherCost += st.expenseCost + st.documentCost;
      segments = segments.concat(st.segments);
    }
    segments.sort((a, b) => a.toDate.localeCompare(b.toDate));
    const avg = C.averageConsumption(segments);
    const grid = el("div", "grid");
    grid.append(
      statCard("Total cost", money(totalCost), all ? "all vehicles" : v.name),
      statCard("Average consumption", consumption(avg), segments.length + " measured tank(s)"),
      statCard("Best tank", consumption(segments.length ?
        segments.reduce((a, x) => Math.min(a, x.l100), Infinity) : null), ""),
      statCard("Worst tank", consumption(segments.length ?
        segments.reduce((a, x) => Math.max(a, x.l100), -Infinity) : null), ""),
      statCard("Fuel", money(fuelCost), ""), statCard("Service", money(serviceCost), ""),
      statCard("Other", money(otherCost), "expenses and documents")
    );
    if (!all) {
      const st = activeStats;
      grid.append(statCard("Cost per distance", costPerDist(st.costPerKmAll), "over " + dist(st.trackedKm) + " tracked"));
      grid.append(statCard("Avg fuel price", st.avgPricePerLitre ? money(st.avgPricePerLitre / (S().volumeUnit === "L" ? 1 : C.litresToVol(1, S().volumeUnit))) + " / " + C.volLabel(S().volumeUnit) : "—", ""));
    }
    root.append(grid);

    const months = C.monthlySpend(state, all ? null : v.id, 12, today());
    const chartCard = el("div", "card");
    chartCard.style.marginTop = "16px";
    chartCard.append(el("h3", "", "Monthly spending (last 12 months)"));
    if (months.some((m) => m.total > 0)) {
      chartCard.append(barChart(months));
      const legend = el("div", "legend");
      for (const [label, color] of [["Fuel", "#f5c542"], ["Service", "#e01e26"], ["Other", "#8a6d2f"]]) {
        const span = el("span"); const i = el("i"); i.style.background = color;
        span.append(i, document.createTextNode(label)); legend.append(span);
      }
      chartCard.append(legend);
    } else chartCard.append(el("p", "muted", "No spending recorded in the last 12 months yet."));
    root.append(chartCard);

    const trendCard = el("div", "card");
    trendCard.style.marginTop = "16px";
    trendCard.append(el("h3", "", "Consumption trend"));
    if (segments.length >= 2) trendCard.append(lineChart(segments));
    else trendCard.append(el("p", "muted", "Record at least two full-tank fill-ups (three for a trend line) to see consumption over time. Partial fills between full tanks are included automatically."));
    root.append(trendCard);

    const cats = C.categoryTotals(state, all ? null : v.id);
    if (cats.length) {
      root.append(el("h2", "section-title", "Spending by category"));
      const list = el("div", "list");
      const maxCat = cats[0].total;
      for (const c of cats) {
        const item = el("div", "list-item");
        const grow = el("div", "grow");
        grow.append(el("h3", "", c.category));
        const prog = el("div", "progress");
        const fill = el("div");
        fill.style.setProperty("--p", String(Math.max(0, Math.min(1, c.total / maxCat))));
        prog.append(fill); grow.append(prog);
        item.append(grow, el("strong", "", money(c.total)));
        list.append(item);
      }
      root.append(list);
    }
  }

  function viewGuide(root) {
    const wrap = el("div", "guide");
    wrap.append(el("p", "muted", "GarageForge by A.R.J — installable for Android and Windows, fully offline, no account."));
    for (const section of window.GarageGuide || []) {
      wrap.append(el("h2", "", section.title));
      const ul = el("ul");
      for (const item of section.items) ul.append(el("li", "", item));
      wrap.append(ul);
    }
    root.append(wrap);
  }

  /* ---------- data export / import ---------- */
  function download(filename, content, type) {
    const blob = new Blob([content], { type: type || "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = el("a"); a.href = url; a.download = filename;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  function exportJson() {
    download("garageforge-backup-" + today() + ".json",
      JSON.stringify({ app: "GarageForge", exportedAt: today(), state }, null, 2), "application/json");
    toast("Backup exported. Keep the file somewhere safe.");
  }
  function exportCsv(kind) {
    const nameOf = (id) => (vehicleById(id) || {}).name || "";
    if (kind === "fuel") {
      download("garageforge-fuel.csv", C.toCsv(
        ["date", "vehicle", "odometer", "volume", "total_cost", "full_tank", "missed_previous", "station", "notes"],
        state.fuel.map((f) => [f.date, nameOf(f.vehicleId),
          round2(C.kmToDist(f.odometerKm, S().distanceUnit)),
          round2(C.litresToVol(f.volumeL, S().volumeUnit)),
          f.totalCost ?? "", f.fullTank ? "yes" : "no", f.missedPrevious ? "yes" : "no", f.station, f.notes])), "text/csv");
    } else if (kind === "services") {
      download("garageforge-services.csv", C.toCsv(
        ["date", "vehicle", "title", "category", "odometer", "cost", "provider", "next_date", "next_odometer", "notes"],
        state.services.map((s) => [s.date, nameOf(s.vehicleId), s.title, s.category,
          s.odometerKm === null ? "" : round2(C.kmToDist(s.odometerKm, S().distanceUnit)),
          s.cost, s.provider, s.nextDate,
          s.nextOdometerKm === null ? "" : round2(C.kmToDist(s.nextOdometerKm, S().distanceUnit)),
          s.notes])), "text/csv");
    } else {
      download("garageforge-expenses.csv", C.toCsv(
        ["date", "vehicle", "title", "category", "amount", "odometer", "notes"],
        state.expenses.map((e) => [e.date, nameOf(e.vehicleId), e.title, e.category, e.amount,
          e.odometerKm === null ? "" : round2(C.kmToDist(e.odometerKm, S().distanceUnit)), e.notes])), "text/csv");
    }
    toast("CSV exported in your current display units (" + C.distLabel(S().distanceUnit) + ", " + C.volLabel(S().volumeUnit) + ").");
  }
  function pickFile(accept, onText) {
    const input = el("input"); input.type = "file"; input.accept = accept;
    input.addEventListener("change", () => {
      const file = input.files && input.files[0];
      if (!file) return;
      if (file.size > 20 * 1024 * 1024) { toast("That file is larger than 20 MB and was not imported.", "error"); return; }
      toast("Reading " + file.name + "…", "loading");
      file.text().then((t) => {
        const toastEl = $("#toast");
        if (toastEl && toastEl.className.includes("toast-loading")) toastEl.classList.remove("show");
        onText(t);
      }).catch(() => toast("Could not read that file.", "error"));
    });
    input.click();
  }
  /* Preview dialog shared by JSON restore and CSV import: nothing is
     applied until the user sees counts, warnings and every rejected line. */
  function importPreview(title, lines, errors, confirmLabel, onConfirm) {
    openModal(title, (body, api) => {
      for (const line of lines) body.append(el("p", "", line));
      if (errors && errors.length) {
        body.append(el("h3", "", errors.length + " row(s) will be skipped"));
        const box = el("div", "import-errors");
        box.setAttribute("tabindex", "0");
        box.setAttribute("aria-label", "Import problems by line");
        for (const e of errors.slice(0, 200)) box.append(el("div", "", e));
        if (errors.length > 200) box.append(el("div", "", "…and " + (errors.length - 200) + " more."));
        body.append(box);
      }
      const actions = el("div", "modal-actions");
      const cancel = el("button", "btn", "Cancel"); cancel.type = "button";
      cancel.addEventListener("click", () => api.close());
      const ok = el("button", "btn btn-red", confirmLabel); ok.type = "button";
      ok.addEventListener("click", () => { api.close(); onConfirm(); });
      actions.append(cancel, ok);
      body.append(actions);
    });
  }
  const countsLine = (c) => c.vehicles + " vehicle(s), " + c.fuel + " fill-up(s), " + c.services +
    " service(s), " + c.schedules + " schedule(s), " + c.documents + " document(s), " + c.expenses + " expense(s)";

  function importJson() {
    pickFile(".json,application/json", (textIn) => {
      let parsed;
      try { parsed = JSON.parse(textIn); } catch (e) { toast("That file is not valid JSON. Nothing was changed.", "error"); return; }
      const check = C.validateBackup(parsed);
      if (!check.ok) { toast(check.reason, "error"); return; }
      const incoming = check.state;
      const lines = [
        "Backup contains: " + countsLine(check.counts) + (check.exportedAt ? " (exported " + check.exportedAt + ")" : "") + ".",
        "Current data: " + countsLine(C.stateCounts(state)) + ".",
        "Importing REPLACES everything currently in GarageForge, including settings (" +
          incoming.settings.currency + ", " + incoming.settings.distanceUnit + ", " +
          C.volLabel(incoming.settings.volumeUnit) + ").",
        "A backup of your current data will be downloaded first, and you can undo the restore afterwards."
      ];
      if (check.dropped) lines.push(check.dropped + " invalid entr" + (check.dropped === 1 ? "y" : "ies") +
        " in the file will be dropped (bad dates, unknown vehicles or out-of-range values).");
      if (!incoming.vehicles.length) lines.push("Warning: this backup contains no vehicles. Restoring it empties GarageForge.");
      importPreview("Restore this backup?", lines, [], "Replace my data", () => {
        snapshotBefore("restore JSON backup");
        download("garageforge-auto-backup-before-restore-" + today() + ".json",
          JSON.stringify({ app: "GarageForge", exportedAt: today(), state: undoSnapshot.state }, null, 2),
          "application/json");
        state = incoming;
        activeVehicleId = (state.vehicles.find((v) => !v.archived) || state.vehicles[0] || {}).id || "";
        const ok = save(); render();
        if (ok) toast("Backup restored. Previous data was downloaded as an auto-backup.", "success", undoAction());
      });
    });
  }
  const CSV_REQUIRED = {
    fuel: ["date", "odometer", "volume"],
    services: ["date", "title"],
    expenses: ["date", "title", "amount"]
  };
  function importCsv(kind) {
    if (needVehicle()) return;
    pickFile(".csv,text/csv", (textIn) => {
      const { headers, records, lines, errors: parseErrors } = C.parseCsv(textIn);
      if (!records.length) { toast("No data rows found in that CSV file. Nothing was changed.", "error"); return; }
      const missing = CSV_REQUIRED[kind].filter((h) => !headers.includes(h));
      if (missing.length) {
        importPreview("This CSV cannot be imported",
          ["Missing required column(s): " + missing.join(", ") + ".",
           "Found columns: " + (headers.filter(Boolean).join(", ") || "none") + ".",
           "Export a " + kind + " CSV from GarageForge to see the exact expected headers. Nothing was changed."],
          parseErrors, "Close", () => {});
        return;
      }
      const { items, errors } = C.importCsvRows(kind, records, activeVehicleId, S(),
        { lines, vehicles: state.vehicles, existing: state[kind] });
      const allErrors = parseErrors.concat(errors);
      const targets = [...new Set(items.map((i) => (vehicleById(i.vehicleId) || {}).name || "?"))];
      const previewLines = [
        items.length + " valid row(s) will be added" +
          (targets.length ? " to: " + targets.join(", ") : "") + ".",
        "Numbers are read in your current display units (" + C.distLabel(S().distanceUnit) +
          ", " + C.volLabel(S().volumeUnit) + ") with YYYY-MM-DD dates. Rows naming a vehicle go to that vehicle; rows without one go to the active vehicle (" +
          activeVehicle().name + ").",
        "Duplicates of existing rows are skipped. You can undo the whole import afterwards."
      ];
      if (!items.length) previewLines.push("No valid rows: nothing will be imported.");
      importPreview("Import " + kind + " CSV?", previewLines, allErrors,
        items.length ? "Import " + items.length + " row(s)" : "Close", () => {
          if (!items.length) return;
          snapshotBefore("import " + kind + " CSV");
          state[kind].push(...items);
          for (const item of items) if (item.odometerKm) bumpOdometer(item.vehicleId, item.odometerKm);
          const ok = save(); render();
          if (ok) toast("Imported " + items.length + " row(s)" +
            (allErrors.length ? "; skipped " + allErrors.length + " (see preview)." : "."),
            "success", undoAction());
        });
    });
  }

  function viewSettings(root) {
    const grid = el("div", "grid-2");

    const units = el("div", "card");
    units.append(el("h3", "", "Units and currency"));
    const form = el("div", "form-grid");
    const currency = selectInput(Object.keys(C.CURRENCIES).map((c) => [c, c + " (" + C.CURRENCIES[c].trim() + ")"]), S().currency);
    const distanceUnit = selectInput([["km", "Kilometres (km)"], ["mi", "Miles (mi)"]], S().distanceUnit);
    const volumeUnit = selectInput([["L", "Litres (L)"], ["galUS", "Gallons (US)"], ["galUK", "Gallons (UK)"]], S().volumeUnit);
    const consumptionMode = selectInput([["L100", "L/100 km"], ["kmL", "km/L"], ["mpgUS", "mpg (US)"], ["mpgUK", "mpg (UK)"]], S().consumptionMode);
    const theme = selectInput([["dark", "Glossy black"], ["light", "Warm dark gold"]], S().theme);
    form.append(
      field("Currency", currency, "One currency for all amounts. Changing it changes the symbol only; amounts are not converted."),
      field("Distance", distanceUnit),
      field("Fuel volume", volumeUnit, "US and UK gallons are different sizes."),
      field("Consumption display", consumptionMode),
      field("Theme", theme)
    );
    units.append(form);
    const apply = el("button", "btn btn-gold", "Apply settings"); apply.type = "button";
    apply.style.marginTop = "14px";
    apply.addEventListener("click", () => {
      const applySettings = () => {
        state.settings = { currency: currency.value, distanceUnit: distanceUnit.value,
          volumeUnit: volumeUnit.value, consumptionMode: consumptionMode.value, theme: theme.value };
        const ok = save(); render();
        if (ok) toast("Settings saved.");
      };
      if (currency.value !== S().currency) {
        confirmDialog("Change currency symbol only?",
          "Amounts are NOT converted: 100 " + S().currency + " will become 100 " + currency.value +
          ". Only do this if your amounts were already recorded in " + currency.value +
          ", or export a backup first.",
          "Relabel amounts", applySettings, "Keep " + S().currency);
      } else applySettings();
    });
    units.append(apply);
    grid.append(units);

    const data = el("div", "card");
    data.append(el("h3", "", "Your data"));
    data.append(el("p", "muted small", state.vehicles.length + " vehicle(s) · " + state.fuel.length + " fill-ups · " +
      state.services.length + " services · " + state.documents.length + " documents. Stored only on this device" +
      (storageOk ? "." : " — warning: local storage is unavailable in this session, export a backup now.")));
    const dataRow = el("div", "row");
    for (const [label, fn] of [
      ["Export JSON backup", exportJson],
      ["Import JSON backup", importJson],
      ["Export fuel CSV", () => exportCsv("fuel")],
      ["Export services CSV", () => exportCsv("services")],
      ["Export expenses CSV", () => exportCsv("expenses")],
      ["Import fuel CSV", () => importCsv("fuel")],
      ["Import services CSV", () => importCsv("services")],
      ["Import expenses CSV", () => importCsv("expenses")]
    ]) {
      const b = el("button", "btn btn-small", label); b.type = "button";
      b.addEventListener("click", fn); dataRow.append(b);
    }
    data.append(dataRow);
    data.append(el("p", "muted small", "CSV import previews valid rows and every skipped line before applying, " +
      "expects the same headers as the export, dates as YYYY-MM-DD, and numbers in your current display units. " +
      "JSON restore validates the backup, downloads an auto-backup of current data first, and can be undone."));
    const danger = el("button", "btn btn-red btn-small", "Delete all data"); danger.type = "button";
    danger.addEventListener("click", () => {
      confirmDialog("Delete all GarageForge data?", "Every vehicle and entry on this device will be deleted. You can undo this right after, or later from Settings; an exported backup is still the safest copy.",
        "Delete everything", () => {
          snapshotBefore("delete all data");
          const settings = state.settings;
          state = C.sanitizeState({ settings });
          state.welcomeDismissed = true;
          activeVehicleId = "";
          const ok = save(); render();
          if (ok) toast("All data deleted.", "success", undoAction());
        });
    });
    data.append(danger);
    if (undoSnapshot) {
      const undoBtn = el("button", "btn btn-small", "Undo: " + undoSnapshot.label); undoBtn.type = "button";
      undoBtn.style.marginLeft = "10px";
      undoBtn.addEventListener("click", restoreUndo);
      data.append(undoBtn);
    }
    grid.append(data);

    const pro = el("div", "card");
    pro.append(el("h3", "", "GarageForge Pro"));
    const isPro = C.hasEntitlement(state, "stats.advanced");
    pro.append(el("p", "", isPro ? "Pro is active on this device. Thank you for supporting A.R.J."
      : "The free version is complete within generous safety limits (up to 200 vehicles and 100,000 fuel, service, or expense records): fuel and service history, reminders, documents, statistics and backup — no ads, no account."));
    const proList = el("ul");
    for (const item of ["Advanced reports and printable service history (planned)",
      "Receipt and document attachments (planned)",
      "Optional encrypted sync between Android and Windows (planned)",
      "Priority support from A.R.J (planned)"])
      proList.append(el("li", "", item));
    pro.append(proList);
    pro.append(el("p", "muted small", "Payment and sponsor options will be announced by A.R.J at github.com/ARJ-CODEX. " +
      "GarageForge never asks for card details inside the app. If you already received a licence key, enter it below."));
    const keyInput = textInput(state.pro.licenseKey, { maxLength: 64, placeholder: "GF-PRO-XXXX-XXXX-XXXX-CC" });
    keyInput.setAttribute("aria-label", "Pro licence key");
    const keyRow = el("div", "row");
    const activate = el("button", "btn btn-gold btn-small", "Activate Pro"); activate.type = "button";
    activate.addEventListener("click", () => {
      const result = C.validateLicenseKey(keyInput.value);
      if (!result.valid) { toast(result.reason, "error"); return; }
      state.pro = { licenseKey: keyInput.value.trim().toUpperCase(), activatedAt: today() };
      const ok = save(); render(); if (ok) toast("Pro activated on this device.");
    });
    keyRow.append(keyInput, activate);
    pro.append(keyRow);
    grid.append(pro);

    const about = el("div", "card");
    about.append(el("h3", "", "About"));
    about.append(el("p", "", "GarageForge 1.0.4 — a FORGE application by A.R.J for Android and Windows."));
    const linkP = el("p");
    const a = el("a", "", "github.com/ARJ-CODEX");
    a.href = "https://github.com/ARJ-CODEX"; a.target = "_blank"; a.rel = "noopener noreferrer";
    linkP.append(a);
    about.append(linkP);
    about.append(el("p", "muted small", "Proprietary A.R.J License. Works offline. No account, no tracking."));
    grid.append(about);

    root.append(grid);
  }

  /* ---------- render / init ---------- */
  const ADD_ACTIONS = {
    dashboard: ["+ Fill-up", () => editFuel(null)],
    vehicles: ["+ Vehicle", () => editVehicle(null)],
    fuel: ["+ Fill-up", () => editFuel(null)],
    service: ["+ Service", () => editService(null)],
    reminders: ["+ Schedule", () => editSchedule(null)],
    documents: ["+ Document", () => editDocument(null)],
    stats: null, guide: null, settings: null
  };
  let lastTitle = "", lastAddLabel = null, lastBackHidden = true;
  function render() {
    document.body.classList.toggle("light", S().theme === "light");
    if (!vehicleById(activeVehicleId)) activeVehicleId = (state.vehicles[0] || {}).id || "";
    renderNav();
    const [title, subtitle] = TITLES[view];
    const titleEl = $("#viewTitle"), subtitleEl = $("#viewSubtitle");
    titleEl.textContent = title;
    subtitleEl.textContent = subtitle;
    if (title !== lastTitle) {
      animateEl(titleEl, [{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }]);
      animateEl(subtitleEl, [{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }],
        { delay: 40 });
      lastTitle = title;
    }
    const backBtn = $("#backBtn");
    backBtn.hidden = historyStack.length === 0;
    if (!backBtn.hidden && lastBackHidden)
      animateEl(backBtn, [{ opacity: 0, transform: "translateX(10px)" }, { opacity: 1, transform: "none" }]);
    lastBackHidden = backBtn.hidden;
    const add = ADD_ACTIONS[view];
    const addBtn = $("#addBtn");
    addBtn.hidden = !add;
    if (add) {
      if (add[0] !== lastAddLabel)
        animateEl(addBtn, [{ opacity: 0, transform: "scale(.9)" }, { opacity: 1, transform: "scale(1)" }]);
      addBtn.textContent = add[0];
      addBtn.onclick = add[1];
    }
    lastAddLabel = add ? add[0] : null;
    const root = $("#view");
    root.textContent = "";
    const panel = el("div", "view-panel");
    if (loadWarning || !storageOk) {
      const warn = el("div", "storage-warning");
      warn.setAttribute("role", "alert");
      warn.append(el("strong", "", "Storage warning. "));
      warn.append(el("span", "", loadWarning ||
        "Local storage is full or unavailable, so changes may not be saved. Export a JSON backup now."));
      const exp = el("button", "btn btn-small btn-gold",
        preservedRaw ? "Download preserved copy" : "Export backup");
      exp.type = "button";
      exp.addEventListener("click", preservedRaw
        ? () => download("garageforge-preserved-unreadable-data.json",
            preservedRaw, "application/json")
        : exportJson);
      warn.append(exp);
      panel.append(warn);
    }
    root.append(panel);
    ({ dashboard: viewDashboard, vehicles: viewVehicles, fuel: viewFuel, service: viewService,
       reminders: viewReminders, documents: viewDocuments, stats: viewStats,
       guide: viewGuide, settings: viewSettings })[view](panel);
  }
  $("#backBtn").addEventListener("click", () => { try { history.back(); } catch (e) { goBack(); } });
  $("#vehiclePicker").addEventListener("change", (e) => { activeVehicleId = e.target.value; render(); });

  /* Android hardware back via Capacitor when present */
  if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
    window.Capacitor.Plugins.App.addListener("backButton", () => {
      if (modalState) modalState.requestClose();
      else if (historyStack.length) goBack();
      else if (window.__arjRequestExit) window.__arjRequestExit(); else window.Capacitor.Plugins.App.exitApp();
    });
  }
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  render();

/* ---- Back law (2026-12-17) by A.R.J ----
   Internal Back is immediate unless unsaved data or a running operation
   would be lost. Back on the root screen (Android) and closing the desktop
   window ask Stay/Exit first. The Android shell calls __arjBack(); the
   desktop shell calls __arjRequestExit() and closes only if it resolves
   true. */
(function () {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  var NAME = "GarageForge", RED_DOMINANT = false;
  var open = false, settle = null, backdropEl = null, lastFocus = null;
  function settingsDirty() {
    if (view !== "settings") return false;
    var s = document.querySelectorAll("#view .form-grid select");
    if (s.length < 5) return false;
    return s[0].value !== S().currency || s[1].value !== S().distanceUnit ||
      s[2].value !== S().volumeUnit || s[3].value !== S().consumptionMode || s[4].value !== S().theme;
  }
  function leaveView() { if (historyStack.length) { try { history.back(); return; } catch (e) {} } view = "dashboard"; render(); }
  function warning() { try { return (settingsDirty() ? "Your settings changes have not been applied and will be lost if you exit." : null) || null; } catch (e) { return null; } }
  function flush() { try {  } catch (e) { /* best effort before exit */ } }
  function closeDialog(result) {
    if (!open) return;
    open = false;
    if (backdropEl) { backdropEl.remove(); backdropEl = null; }
    if (lastFocus && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
    var s = settle; settle = null;
    if (s) s(result);
  }
  function exitNow() {
    flush();
    closeDialog(true);
    try {
      if (window.ArjNative && window.ArjNative.exitApp) { window.ArjNative.exitApp(); return; }
      var cap = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
      if (cap && cap.exitApp) { cap.exitApp(); return; }
    } catch (e) { /* desktop shell closes via the resolved promise */ }
  }
  function showDialog(title, body, stayLabel, exitLabel, onExit) {
    if (open) return Promise.resolve(false);
    open = true;
    lastFocus = document.activeElement;
    return new Promise(function (resolve) {
      settle = resolve;
      var gold = "#f5c542", red = "#e8102e";
      backdropEl = document.createElement("div");
      backdropEl.setAttribute("role", "alertdialog");
      backdropEl.setAttribute("aria-modal", "true");
      backdropEl.setAttribute("aria-label", title);
      backdropEl.style.cssText = "position:fixed;inset:0;z-index:2147483000;display:flex;" +
        "align-items:center;justify-content:center;padding:20px;box-sizing:border-box;" +
        "background:rgba(0,0,0,.66);backdrop-filter:blur(3px)";
      var panel = document.createElement("div");
      panel.style.cssText = "max-width:420px;width:100%;box-sizing:border-box;border-radius:18px;" +
        "padding:24px;color:#fff;font:inherit;border:1px solid " + gold + ";" +
        "box-shadow:0 24px 60px rgba(0,0,0,.65),inset 0 1px 0 rgba(255,255,255,.25);" +
        "background:" + (RED_DOMINANT
          ? "linear-gradient(150deg,#5c0a12 0%,#a30d20 34%,#160507 72%,#0b0b0f 100%)"
          : "linear-gradient(150deg,#26262e 0%,#0b0b0f 55%,#1a0508 100%)");
      var h = document.createElement("h2");
      h.textContent = title;
      h.style.cssText = "margin:0 0 10px;font-size:1.35rem;line-height:1.25;color:" + gold;
      var p = document.createElement("p");
      p.textContent = body;
      p.style.cssText = "margin:0 0 20px;line-height:1.55;font-size:1rem";
      var row = document.createElement("div");
      row.style.cssText = "display:flex;gap:12px;flex-wrap:wrap;justify-content:flex-end";
      function button(label, primary) {
        var b = document.createElement("button");
        b.type = "button"; b.textContent = label;
        b.style.cssText = "min-height:48px;padding:12px 26px;border-radius:999px;cursor:pointer;" +
          "font:inherit;font-weight:700;font-size:1rem;" +
          (primary
            ? "border:1px solid " + gold + ";color:#fff;background:linear-gradient(180deg,#ff3350," + red + " 55%,#8f0a1d);box-shadow:0 8px 22px rgba(232,16,46,.45),inset 0 1px 0 rgba(255,255,255,.5)"
            : "border:1px solid " + gold + ";color:" + gold + ";background:linear-gradient(180deg,#2c2c34,#0b0b0f);box-shadow:inset 0 1px 0 rgba(255,255,255,.25)");
        return b;
      }
      var stay = button(stayLabel, false), exit = button(exitLabel, true);
      stay.addEventListener("click", function () { closeDialog(false); });
      exit.addEventListener("click", function () { onExit(); });
      backdropEl.addEventListener("mousedown", function (e) { if (e.target === backdropEl) closeDialog(false); });
      backdropEl.addEventListener("keydown", function (e) {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeDialog(false); }
        if (e.key === "Tab") {
          e.preventDefault();
          (document.activeElement === stay ? exit : stay).focus();
        }
      });
      row.appendChild(stay); row.appendChild(exit);
      panel.appendChild(h); panel.appendChild(p); panel.appendChild(row);
      backdropEl.appendChild(panel);
      document.body.appendChild(backdropEl);
      stay.focus();
    });
  }
  function showExit() {
    var w = warning();
    return showDialog("Exit " + NAME + "?",
      w ? w + " Exit anyway, or stay?" : "You are on the main screen. Exit " + NAME + ", or stay?",
      "Stay", "Exit", exitNow);
  }
  function showDiscard(onDiscard) {
    return showDialog("Discard unsaved changes?",
      "These settings have not been saved. Discard them, or keep editing?",
      "Keep editing", "Discard changes", function () { closeDialog(true); onDiscard(); });
  }
  window.__arjRequestExit = function () { return showExit(); };
  window.__arjBack = function () {
    if (open) { closeDialog(false); return true; }
    if (document.querySelector(".arj-guide-backdrop")) { try { history.back(); } catch (e) {} return true; }
    if (modalState) { modalState.requestClose(); return true; }
    if (settingsDirty()) { showDiscard(leaveView); return true; }
    if (view !== "dashboard") { leaveView(); return true; }
    showExit();
    return true;
  };
})();

})();

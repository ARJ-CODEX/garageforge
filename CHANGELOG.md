# Changelog

Official downloads: https://github.com/ARJ-CODEX/garageforge/releases

All notable changes to GarageForge. Author: A.R.J.

## [1.0.4] - 2026-12-17

- Back law: Back on the main screen and closing the desktop window now ask Stay or Exit first, with a clear warning when unsaved work or a running operation would be lost. Internal Back stays immediate unless a form has unsaved changes.

## 1.0.3 — 2026-12-16

- Completeness audit: free-version copy now states the real safety limits instead of claiming unlimited records, planned Pro support is labeled planned, and the unused local-notifications plugin was removed from the Android shell.

- Added a prominent Download section near the top of the README and guide with the current release version, honest platform availability, official GitHub Releases link, install steps, checksum guidance, signing status, and changelog link.

- Added an opt-in contributor-credit policy for verified bug reporters, with consent, privacy, and anti-spam safeguards.
- Re-review hardening: multi-tab edits can no longer silently overwrite
  newer data (the other tab's data is reloaded and the conflict is
  explained); unreadable saved data can be downloaded as a preserved
  copy; a quota-failed save drops the persisted undo mirror and retries
  once, and Undo is kept for retry instead of being discarded. Reminder,
  document and schedule lists are capped for rendering with an honest
  note, the consumption chart samples very long histories, and best/worst
  tank statistics no longer spread tens of thousands of segments.

## 1.0.2 — 2026-12-16

- Restore/import safety: JSON restore validates that the file is a real
  GarageForge backup (unrelated JSON can no longer wipe data), previews
  current vs backup counts and dropped invalid entries, downloads an
  auto-backup first, and can be undone. CSV import previews valid rows,
  target vehicles and every skipped line with its real file line number;
  duplicates are skipped, a vehicle column is honoured, semicolon/tab
  files and decimal commas are accepted, and out-of-range or unknown
  category/boolean values are rejected per line.
- Delete undo: deleting an entry, vehicle, samples or all data, and every
  import/restore, can be undone from the message afterwards or Settings.
- Storage honesty: quota/unavailable storage now shows a persistent
  warning banner and an error message; success is never announced for a
  change that did not reach storage. Unreadable saved data is preserved
  under a recovery key instead of being silently overwritten by samples.
- Dates: "today" is the local calendar day (not UTC), and maintenance
  intervals in months are true calendar months (31 Jan + 1 month =
  28 Feb); legacy day-based intervals keep their exact due dates.
- Calculations: a tank segment containing a fill with unknown cost no
  longer presents a partial sum as cost-per-distance, and average fuel
  price divides only by the volume of fills whose cost is known.
- Currency changes ask for confirmation that amounts are relabelled, not
  converted. CSV export now includes service next-odometer and expense
  odometer so round-trips lose nothing.
- Packaging: Windows build stages its own `desktop/www` copy (the
  packaged app previously pointed outside itself); Android launcher icons
  are copied at the correct size per density with a glossy-black adaptive
  background; the service worker revalidates in the background and a
  missing optional icon no longer aborts offline install.
- Overflow/readability: long unbroken names wrap, small-screen grids and
  list rows cannot overflow, mobile nav text and small touch targets are
  larger.
- Testing: core + stress suites (40 vehicles/40k fill-ups, 20k-row CSV,
  hostile imports, quota, heavy Chromium session) plus the full Chromium
  desktop/mobile workflow checks.

## 1.0.1 — 2026-12-16

- Motion audit and polish: every click, menu, panel, screen transition,
  dialog (open and close), list, table row, card, chart, odometer dial,
  progress bar, empty state, loading skeleton and success/error/loading
  message is now animated, using transform/opacity only (SVG charts use
  stroke-dashoffset) so animation never triggers layout.
- View entrances replay on every navigation; titles, Back and Add buttons
  animate on change; search input is coalesced to one render per frame.
- Reduced motion now also removes animation/transition delays and loops
  and disables hover/active travel, in CSS and in script-driven animation.
- Fixed a latent crash if storage failed during the very first save.
- Testing: 21 automated tests (including motion-law checks that forbid
  layout-property transitions) and 69 Chromium checks across desktop and
  mobile, with render-time and frame-pacing measurement.

## 1.0.0 — 2026-12-16

- Initial release for Android (Capacitor) and Windows (Electron installer
  and portable), fully offline.
- Multiple vehicles, odometer tracking, archiving.
- Fuel logs with full-tank consumption, partial-fill aggregation,
  missed-fill handling, price and cost-per-distance calculations.
- Service/repair history, other expenses, maintenance schedules by date
  and/or mileage, insurance/document expiry tracking.
- Reminders with overdue/due-soon states and menu badge.
- Statistics with monthly spending chart, consumption trend and category
  totals; search and filters.
- JSON backup/restore and CSV export/import with validation and per-line
  error reporting.
- Units (km/mi, L/gal US/gal UK, four consumption displays) and ten
  currencies; canonical km/litre storage.
- Pro entitlement and licence-key architecture; free version complete.
- Distinct garage-arch icon in all formats with framing proof.
- Heavy testing: 17 core tests (run 3x) and 46 Chromium workflow checks
  across desktop and mobile viewports.

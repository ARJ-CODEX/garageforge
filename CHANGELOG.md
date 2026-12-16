# Changelog

All notable changes to GarageForge. Author: A.R.J.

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

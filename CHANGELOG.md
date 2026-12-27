# Changelog

Official downloads: https://github.com/ARJ-CODEX/garageforge/releases

All notable changes to GarageForge. Author: A.R.J.

## [1.0.8] - 2026-12-27

- Free feature upgrade: opt-in on-device notifications for due-soon and
  overdue maintenance, documents and next-service items, using each
  schedule/document lead time and a configurable next-service lead;
  receipt/document attachments on fill-ups, services, expenses and
  documents (up to 3 per record, 400 KB each, bounded total, included in
  JSON backups); trip log with business/personal/commute/other types,
  monthly mileage report and reimbursement estimate, with CSV
  export/import; forecast of the next predicted service and monthly/year
  cost with stated basis; printable vehicle report (print/save as PDF, or
  export a self-contained HTML report). No Pro checkout is configured in
  this release, and no payment is taken in the app; to support A.R.J, use
  the coffee (donate) icon in the app or the official donate page:
  https://arj-donate.pages.dev. The free version is complete.

## [1.0.7] - 2026-12-27

- Removed the "By A.R.J" text from the app interface; the A.R.J link icons and © A.R.J remain. No Pro checkout is configured in this release, and no payment is taken in the app; to support A.R.J, use the coffee (donate) icon in the app or the official donate page: https://arj-donate.pages.dev. The free version is complete.

## [1.0.6] - 2026-12-26

- Added the A.R.J link icons (GitHub, apps home, and coffee donate) in the app. No Pro checkout is configured in this release, and no payment is taken in the app; to support A.R.J, use the coffee (donate) icon in the app or the official donate page: https://arj-donate.pages.dev. The free version is complete.

## [1.0.5] - 2026-12-22

- Save race: a double tap or keyboard repeat on Save, a confirm, or an
  import preview can no longer run the action twice and duplicate a
  record or import; closing dialogs ignore further activation, and a
  save reads its bytes back so newer data from another tab is never
  claimed as saved over. Validation and storage-full failures still
  leave the form open for correction and retry.
- Import honesty for large backups: the restore preview now breaks
  dropped entries down per collection, names lists that could not be
  read at all, and reports data GarageForge has no storage for (for
  example photo collections or photo/attachment fields in a backup)
  instead of silently discarding it. A backup or CSV import whose
  stored size may exceed the device storage limit warns in the preview
  before you confirm; if it does not fit, the import stops with your
  current data unchanged and no records are deleted to make room. Only
  one import file is read at a time, so concurrent large files cannot
  spike memory or replace each other's preview.
- Edit retry after a storage-full failure now really saves: editors
  re-resolve the record being edited instead of writing to a detached
  copy left by the rollback, which previously reported success while
  losing the edit. Archive, mark-done and welcome choices also roll
  back when their save fails, and a failed undo mirror no longer leaves
  a stale snapshot to resurrect after reload.
- Multi-tab and Back safety: data from another tab now waits while a
  confirm dialog is open (a delete confirmation can no longer wipe
  newer unseen data), Back/Escape cancels an open confirm instead of
  stacking the exit dialog, the Capacitor Back button follows the same
  Back law as the manual shell, and browser Back cannot change screens
  under a dialog or discard unapplied settings. A confirm that cannot
  be shown because another dialog is open now says so instead of
  silently dropping the action (including a restore).
- Corrupt-data recovery: saved entries that cannot be read are counted
  and the original data is preserved with a download warning instead of
  being dropped silently on the next save; unreadable data from another
  tab no longer blocks every later save after its preserved copy is
  downloaded.
- CSV round-trip and caps: vehicles whose names start with `=`, `@`,
  `-` or `+` now match themselves on re-import, invalid or duplicate
  rows no longer eat the 100,000-row import slots, unread rows past the
  cap are counted in the preview, and
  an import that would pass a record limit says so in the preview
  instead of offering an Import button that then refuses.
- Vehicle form now includes the VIN and purchase date/price fields the
  guide describes; schedule/document warn values and negative distance
  intervals are rejected with an explanation instead of being silently
  clamped. Android export cache copies are kept for a day so a share
  recipient can still read them, and large web downloads get longer
  before their temporary URL is revoked.

- Export/import ceilings now match: CSV import accepts 100,000 rows (the
  export ceiling, previously truncated at 20,000), JSON backups are
  exported compactly and imports accept up to 64 MB, so GarageForge can
  restore its own largest backup. Sanitising cleans and de-duplicates
  before applying record caps, so invalid entries no longer eat cap slots
  and drop valid records.
- Honest export completion on desktop/web: the save-file picker confirms
  the write and cancelling exports nothing; where a browser cannot
  confirm a blob download, the app says the download started and a JSON
  restore asks you to confirm the auto-backup saved before replacing
  data. A restore also stops if another tab changed data during the
  auto-backup export.
- Storage-full and multi-tab safety: form saves, deletes, imports and
  restores roll back on a quota failure instead of diverging from stored
  data, success is only announced after a confirmed save, an undo
  snapshot never overwrites newer data from another tab, undo asks first
  when interim edits would be discarded, and unreadable data that could
  not be copied to the recovery key is never overwritten before you
  download the preserved copy.
- Forms reject out-of-range values that sanitising would have dropped or
  clamped on reload, and entries belonging to an archived vehicle keep
  that vehicle when edited instead of being orphaned. CSV rows naming a
  vehicle shared by two vehicles are reported instead of filed under the
  first match, and the spreadsheet formula guard round-trips cleanly.
- Packaging/CI: `locale-en.js` is now staged into the Android and Windows
  builds and the offline cache (it was loaded by `index.html` but missing
  from both packages), the Android CI build stamps versionName/versionCode
  from `mobile/package.json`, no longer masks an unsigned release build
  with `|| true`, and tag builds run the unit tests first.

- Android export: backup and CSV exports now write through Capacitor
  Filesystem and open the system share sheet (`files:[uri]`), because the
  Android WebView ignores blob download links and previously saved nothing
  while reporting success. Success is only reported after the file is
  handed off; cancelling or failing exports nothing, removes the temporary
  cache copy, and stops a JSON restore before it replaces any data when its
  auto-backup export is cancelled. Web and desktop downloads are unchanged.
- Dialogs: every modal and confirm now traps keyboard focus, makes the
  background inert, and locks page scroll; Escape cancels the top confirm
  instead of stacking another discard dialog, and confirm dialogs never
  stack. Undo from Settings asks first, because it also discards changes
  made since the snapshot.
- Record limits (200 vehicles; 100,000 fuel/service/expense records; 5,000
  schedules/documents) are now enforced when adding or importing, instead
  of records past the limit vanishing silently on the next launch.
- Reproducible builds: `package-lock.json` committed for the root, mobile
  and desktop packages, CI installs with `npm ci`, and `.gitignore` covers
  signing material and secrets without hiding lockfiles.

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

# GarageForge

Vehicle, fuel, service, reminder and document tracker for Android and
Windows. Part of the FORGE family. Works fully offline: no
account, no ads, no tracking. Your data stays on your device.

Repository: https://github.com/ARJ-CODEX/garageforge
Owner: A.R.J (github.com/ARJ-CODEX)

![GarageForge dashboard](docs/screenshot-desktop.png)

<!-- download-status:start -->
## Download

**Current version:** 1.0.8 (2026-12-27)

**Official downloads:** [GitHub Releases](https://github.com/ARJ-CODEX/garageforge/releases) (tag `v1.0.8`)

Version 1.0.8 is a native Android release. Download `GarageForge-1.0.8-android.apk` from the official GitHub Releases page above; it is signed with the A.R.J Android release key. There is no Web/PWA release. The Windows installer and portable executable are built from the included Electron project (`desktop/`, workflow `.github/workflows/windows.yml`); the 1.0.8 official download named above is the Android APK.

### Verify before installing

- Download only from the official GitHub Releases page above.
- Verify the SHA-256 checksum of every downloaded asset against `SHA256SUMS` published with this release before installing or running it; checksum verification does not replace code signing.
- No Pro checkout is configured in this release, and no payment is taken in the app. To support A.R.J, use the coffee (donate) icon in the app or the official donate page: https://arj-donate.pages.dev. The free version is complete.
- See [CHANGELOG.md](CHANGELOG.md) for version history and update notes. Back up or export your data before updating when the app provides an export option.
<!-- download-status:end -->

## Back button and exiting

Back inside GarageForge works immediately: it closes the open panel, sheet, or view and returns to the previous screen. Back on the main (root) screen does not exit silently; it asks **Stay** or **Exit** first. If unsaved changes or a running operation would be lost, the prompt says so clearly, and unsaved edits ask **Discard** or **Keep editing** instead of being lost silently.

## Features

- **Multiple vehicles** with plate, fuel type, tank capacity, odometer
  tracking and archiving.
- **Fuel logs** with full-tank to full-tank consumption (partial fills are
  aggregated; missed fill-ups break the chain safely), price per unit, cost
  per distance, and display in L/100 km, km/L, mpg (US) or mpg (UK).
- **Service and repair history** with categories, costs, providers and
  optional next-due date/odometer.
- **Maintenance schedules** repeating by calendar months, distance, or both —
  whichever comes first — with lead-time and lead-distance warnings.
- **Insurance and documents** (registration, inspection, warranty, licence,
  road tax) with expiry warnings.
- **Expenses** for parking, tolls, washing, fines and more.
- **Reminders** screen: overdue first, then due soon, with a menu badge.
  Opt-in on-device **notifications** fire when maintenance or a document
  enters its lead time (per-schedule/document lead days and lead distance;
  configurable lead for next-service items) and while overdue (at most once
  a day per item), where the platform grants notification permission;
  otherwise the badge and list remain the warning. Nothing is sent to a
  server.
- **Receipt and document attachments** on fill-ups, services, expenses and
  documents: up to 3 files per record, 400 KB each (JPEG/PNG/WebP/PDF),
  bounded total storage, view/save/share, included in JSON backups.
- **Trip log** with business/personal/commute/other types, odometer or
  distance entry, monthly mileage report, business share and a
  reimbursement estimate at your own rate per kilometre; CSV export/import.
- **Forecast**: next predicted service (distance-due dates projected from
  your driving rate, with confidence and basis), estimated next-service
  cost, forecast monthly cost from complete months and projected year cost.
- **Printable vehicle report**: print or save as PDF from Statistics or
  Vehicles, or export a self-contained HTML report.
- **Statistics**: total cost, cost per distance, average/best/worst
  consumption, 12-month spending chart, consumption trend, category totals.
- **Search and filters** on fuel, service and document lists.
- **Backup and portability**: full JSON backup/restore (including trips
  and attachments) plus CSV export and import for fuel, services, expenses
  and trips (CSV import accepts the same
  100,000-row ceiling the export can produce, and JSON backups up to
  64 MB). Imports preview valid rows and every skipped line before
  applying; duplicates are skipped; restore only accepts a real
  GarageForge backup, exports an auto-backup first (cancelling that export
  stops the restore; where a browser cannot confirm the download, you are
  asked to confirm it saved), and deletes/imports/restores can be undone.
  Storage failures warn visibly, roll the change back, and are never
  reported as saved.
- **Units and currency**: km or miles, litres or US/UK gallons, ten
  currencies. Stored data is always kilometres and litres internally;
  changing currency changes the symbol only (amounts are not converted).
- **Polished motion everywhere**: animated menus, screen transitions,
  dialogs (open and close), lists, tables, charts, dial, progress bars,
  loading skeleton, and success/error/loading messages — transform/opacity
  only, so it stays smooth, and fully respecting reduced-motion settings.
- **GarageForge Pro** architecture (entitlements + licence-key activation)
  with a genuinely complete free version. No Pro checkout is configured and
  the app never asks for card details. To support A.R.J, use the coffee
  (donate) icon in the app or the official donate page:
  https://arj-donate.pages.dev.

## Install

- **Android**: build the APK with the included Capacitor project and GitHub
  Actions workflow (`.github/workflows/android.yml`), or install the APK from
  a release. Android launcher icons are in `android/res/`.
- **Windows**: build the NSIS installer and portable executable with the
  included Electron project and workflow (`.github/workflows/windows.yml`).
- The same code also installs as an offline web app where supported
  (`manifest.webmanifest` + service worker), but GarageForge is presented and
  distributed as an installable Android/Windows application.
- GarageForge is proprietary A.R.J software, so it is distributed directly
  (APK/installer from releases) rather than through F-Droid, whose catalogue
  requires a free/open-source licence.

## Development

```sh
node --test "tests/*.test.mjs"   # core logic tests
node tests/browser-check.mjs     # Chromium desktop/mobile workflow checks
python3 scripts/make-icons.py    # regenerate all icon formats + framing proof
cd mobile && npm ci && npm run stage && npx cap add android && npx cap sync android
cd desktop && npm ci && npm run dist   # stages desktop/www first
```

See `GUIDE.md` for the full user guide, `docs/RESEARCH.md` for competitor
and standards research, and `docs/LESSONS_LEARNED.md` for decisions and
lessons. The in-app Guide screen contains the same user guidance.

## Icon

Flat 2D mark: glossy-black frame (transparent outside, fully inside the
circular launcher mask), gold garage arch with door slats, red car with gold
headlights. No white anywhere. Master: `icon.svg`; framing proof:
`docs/icon-framing-proof.png`.

## Bug reports and contributor credit

A person who submits a valid bug report that A.R.J verifies may opt in to public credit as a development contributor. With explicit consent, the contributor's chosen display name and GitHub profile may be listed in `CONTRIBUTORS.md` and linked from the README or guide.

Credit is never added without both verification and consent. Reporters may remain anonymous or use a pseudonym. Do not include passwords, API keys, private files, personal data, or unredacted security details in a public report. Duplicate, spam, self-promotional, abusive, or unverifiable reports are not eligible for credit.

Contributor credit is recognition only. It does not transfer ownership, copyright, licensing rights, payment rights, or project decision authority. A.R.J remains the owner of this app. A credited contributor may request correction or removal of their public credit. See `CONTRIBUTING.md` for the reporting and opt-in process.

## License

Proprietary A.R.J License. See `LICENSE`. Copyright (c) A.R.J.

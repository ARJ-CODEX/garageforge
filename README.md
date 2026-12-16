# GarageForge

Vehicle, fuel, service, reminder and document tracker for Android and
Windows, by A.R.J. Part of the FORGE family. Works fully offline: no
account, no ads, no tracking. Your data stays on your device.

Repository: https://github.com/ARJ-CODEX/garageforge
Owner: A.R.J (github.com/ARJ-CODEX)

![GarageForge dashboard](docs/screenshot-desktop.png)

<!-- download-status:start -->
## Download

**Current version:** 1.0.2 (development version on `main`)

**Official downloads:** [GitHub Releases](https://github.com/ARJ-CODEX/garageforge/releases)

No GitHub Release has been published for this app yet, so there is no official installer to download from that page today. The link is kept here so the first official release is easy to find.

| Platform | Availability | Install |
| --- | --- | --- |
| Android | APK build configured; not published as a GitHub Release | When published, download the official APK, open it, and allow installation from that source if Android asks. |
| Windows | NSIS installer and portable builds configured; not published as a GitHub Release | When published, run the installer or portable executable from the official release. |
| Linux | No dedicated Linux package | No Linux installer is currently offered; do not use unofficial packages claiming to be this app. |

### Verify before installing

- Download only from the official GitHub Releases page above.
- When release assets are published, verify the SHA-256 checksum if a checksum file is provided with that release. No checksum is claimed here for an unpublished or older asset.
- Android release signing and Windows code signing require owner signing material. Until a release explicitly states otherwise, treat Android builds as debug-signed or unsigned and Windows builds as unsigned; operating-system warnings may appear.
- See [CHANGELOG.md](CHANGELOG.md) for version history and update notes. Back up or export your data before updating when the app provides an export option.
<!-- download-status:end -->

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
- **Statistics**: total cost, cost per distance, average/best/worst
  consumption, 12-month spending chart, consumption trend, category totals.
- **Search and filters** on fuel, service and document lists.
- **Backup and portability**: full JSON backup/restore plus CSV export and
  import for fuel, services and expenses. Imports preview valid rows and
  every skipped line before applying; duplicates are skipped; restore only
  accepts a real GarageForge backup, downloads an auto-backup first, and
  deletes/imports/restores can be undone. Storage failures warn visibly and
  are never reported as saved.
- **Units and currency**: km or miles, litres or US/UK gallons, ten
  currencies. Stored data is always kilometres and litres internally;
  changing currency changes the symbol only (amounts are not converted).
- **Polished motion everywhere**: animated menus, screen transitions,
  dialogs (open and close), lists, tables, charts, dial, progress bars,
  loading skeleton, and success/error/loading messages — transform/opacity
  only, so it stays smooth, and fully respecting reduced-motion settings.
- **GarageForge Pro** architecture (entitlements + licence-key activation)
  with a genuinely complete free version. Payment options are announced by
  A.R.J; the app never asks for card details.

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
cd mobile && npm install && npm run stage && npx cap add android && npx cap sync android
cd desktop && npm install && npm run dist   # stages desktop/www first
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

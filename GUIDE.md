# GarageForge user guide

GarageForge — vehicle, fuel, service, reminder and document tracker
for Android and Windows. Works fully offline; no account. The same guide is
available inside the app under Guide.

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

## Getting started

- On first run, sample data is shown so every screen makes sense. Keep it,
  remove it, or create your own vehicle from the welcome panel.
- Use the vehicle picker at the top to choose the active vehicle. Statistics
  can also show all vehicles together.

## Vehicles and odometer

- Only a name is required. Make, model, year, plate, VIN, fuel type, tank
  size, purchase date/price and notes are optional.
- Keep the current odometer up to date: mileage reminders and
  cost-per-distance depend on it. Fuel/service entries with a higher
  odometer update it automatically.
- Archive vehicles you no longer use instead of deleting their history.

## Fuel logs and consumption

- Record date, odometer, volume and total cost for every fill-up. Tick
  Full tank when you fill to the first click of the pump nozzle.
- Consumption uses the full-tank to full-tank method: the opening full fill
  is the baseline; all fuel added up to the next full fill is the fuel used.
  Partial fills between full tanks are summed automatically.
- If you forgot a fill-up, tick Missed a previous fill-up on the next entry;
  it starts a new baseline instead of producing a wrong figure.
- Display L/100 km, km/L, mpg (US) or mpg (UK) in Settings. US and UK
  gallons differ — choose the one your pumps use.

## Service, expenses and schedules

- Log oil, tyres, brakes, repairs and inspections with date, odometer, cost
  and provider. A next-due date/odometer adds a reminder.
- Parking, tolls, washing, fines and accessories go under Other expenses.
- Schedules repeat by calendar months (31 Jan + 1 month = 28 Feb),
  distance, or both — whichever comes first — with lead warnings.
  Mark done restarts the interval. Dates use your local calendar day.

## Insurance and documents

- Track insurance, registration, inspection, warranty, driving licence and
  road tax with provider, reference, issue/expiry dates and cost. Expiry
  warnings use each document's lead time (30 days by default).

## Notifications

- Reminders → Notifications: enable on-device notifications for due-soon
  (lead time reached) and overdue maintenance, documents and next-service
  items. Schedules and documents use their own lead days/lead distance;
  next-service items use the lead you set in that panel.
- A due-soon item notifies once when it enters its lead window; an overdue
  item notifies at most once a day. Notifications are checked when the app
  opens and periodically while it runs; GarageForge has no server and sends
  nothing anywhere.
- Where the platform does not grant notification permission (or does not
  offer it to the app), the Reminders badge and list are the warning.

## Attachments

- Fill-ups, service entries, expenses and documents can carry up to 3
  receipt/document attachments each, 400 KB per file, JPEG/PNG/WebP/PDF,
  with a bounded total so device storage stays usable.
- View an attachment from its record's edit form, or save/share the file.
  Attachments are stored only on this device and are included in JSON
  backups; a restore preview reports any attachment that is invalid or
  past the limits instead of dropping it silently.

## Trip log and mileage report

- Trips: log business, personal, commute or other trips with date,
  from/to, start/end odometer or distance, and trip cost.
- The mileage report totals business versus personal distance by period
  (all time, year, month, last 12 months), shows monthly mileage, and
  estimates reimbursement as business distance × your rate per kilometre.
  Check the rate your employer or tax rules allow; GarageForge only does
  the arithmetic.
- Trips export/import as CSV like the other records.

## Forecast and vehicle report

- Dashboard and Statistics show a forecast: the next predicted service
  (distance-due dates projected from your driving rate, with its basis and
  confidence), an estimated next-service cost from past services, forecast
  monthly cost averaged over complete months, and projected year cost.
  Estimates need history; with too little data GarageForge says so instead
  of inventing figures.
- Statistics or Vehicles → Print / save PDF report prints a vehicle report
  (summary, forecast, reminders, mileage, service history, documents,
  trips); Export report (HTML) saves the same report as a self-contained
  file you can open, print or save as PDF anywhere.

## Statistics, search and filters

- Total cost, cost per distance, average/best/worst consumption, monthly
  spending, consumption trend and category totals.
- Search boxes match every word typed; filter by vehicle/category.

## Backup, import and export

- Settings → Your data: JSON backup/restore (including trips and
  attachments); CSV export/import for fuel, services, expenses and trips. CSV uses your display units and YYYY-MM-DD dates,
  with the same headers as the export (comma, semicolon or tab separated).
- Every import shows a preview first: how many rows are valid, which
  vehicle they go to, and every skipped line with its line number.
  Duplicate rows are skipped. A vehicle column naming one of your vehicles
  files rows under that vehicle.
- On Android, exports open the system share sheet so you choose where the
  file goes; success is only reported after the file is handed off, and
  cancelling the share sheet exports nothing. On desktop/web a save-file
  picker is used where available (cancelling exports nothing); where the
  browser cannot confirm a download, GarageForge says the download
  started instead of claiming it exported.
- CSV import accepts up to 100,000 valid rows and JSON backup files up
  to 64 MB.
- JSON restore only accepts a real GarageForge backup, shows current vs
  backup counts, exports an auto-backup of your current data first (if that
  export is cancelled, the restore stops and nothing changes; if the
  browser cannot confirm the auto-backup download, you are asked to check
  it saved before anything is replaced), and can be undone. Deletes and imports can also be undone from the message
  shown afterwards or from Settings.
- If storage is full or unavailable, GarageForge warns you visibly,
  rolls the change back, and never claims it was saved. Export a backup
  immediately.
- Keep backups safe: uninstalling can delete local data.

## Units and currency

- Distance km/mi, volume L/gal (US)/gal (UK). Stored data is always
  kilometres and litres; units change display and entry only.
- One currency for all amounts. Changing currency changes the symbol only;
  amounts are not converted. GarageForge asks you to confirm this first.

## Navigation

- Menu, Back button, device Back and Escape all work. Forms ask before
  closing only when unsaved changes would be lost.

## Motion and accessibility

- Menus, screens, dialogs, charts and messages animate smoothly so every
  tap gives clear feedback. Success messages show a green tick, problems
  show a red warning, and file imports show a loading indicator.
- If your device is set to reduce motion, GarageForge respects it:
  animations and delays are removed and screens change instantly.
- Every control works by touch, mouse and keyboard, with a visible gold
  focus ring.

## GarageForge Pro

- The free version is complete with no ads and no account, including
  notifications, attachments, trip log, forecast and printable reports.
  Pro (optional sync, multi-driver) is planned and no Pro checkout is
  configured. Enter a licence key in Settings → Pro if you received one.
  The app never asks for card details. To support A.R.J, use the coffee
  (donate) icon in the menu or at the bottom of the app, which opens the
  official donate page: https://arj-donate.pages.dev. Only trust donation
  details on that official page.

## Troubleshooting

- No consumption figure: you need two full-tank fill-ups with no missed
  fill-up between them.
- Reminder looks wrong: check the current odometer and last-done values.
  Expiry and overdue states use your local calendar date.
- Data missing after reinstall: restore your JSON backup.

## Privacy

- No account, no tracking, no network use. Imported files are validated and
  text is always shown as plain text, never as code.

Copyright (c) A.R.J. Proprietary A.R.J License.

## Bug reports and contributor credit

A person who submits a valid bug report that A.R.J verifies may opt in to public credit as a development contributor. With explicit consent, the contributor's chosen display name and GitHub profile may be listed in `CONTRIBUTORS.md` and linked from the README or guide.

Credit is never added without both verification and consent. Reporters may remain anonymous or use a pseudonym. Do not include passwords, API keys, private files, personal data, or unredacted security details in a public report. Duplicate, spam, self-promotional, abusive, or unverifiable reports are not eligible for credit.

Contributor credit is recognition only. It does not transfer ownership, copyright, licensing rights, payment rights, or project decision authority. A.R.J remains the owner of this app. A credited contributor may request correction or removal of their public credit. See `CONTRIBUTING.md` for the reporting and opt-in process.

## Back button and exiting

Back inside the app returns to the previous screen or closes the open dialog immediately. If a form has unsaved changes, or an operation is running, Back first asks whether to discard or keep editing. On the main (root) screen, the Android Back button and closing the desktop window ask Stay or Exit before the app closes, with a clear warning when unsaved work or a running operation would be lost.

/* GarageForge in-app guide. Copyright (c) A.R.J. */
(function () {
  "use strict";
  window.GarageGuide = [
    { title: "Back button and exiting", items: ["Back inside the app returns to the previous screen or closes the open dialog immediately. If a form has unsaved changes, or an operation is running, Back first asks whether to discard or keep editing. On the main (root) screen, the Android Back button and closing the desktop window ask Stay or Exit before the app closes, with a clear warning when unsaved work or a running operation would be lost."] },
    { title: "Download", items: ["Current version: 1.0.8 (2026-12-27)", "Official downloads: GitHub Releases: https://github.com/ARJ-CODEX/garageforge/releases (tag v1.0.8)", "Version 1.0.8 is a native Android release. Download GarageForge-1.0.8-android.apk from the official GitHub Releases page above; it is signed with the A.R.J Android release key. There is no Web/PWA release. The Windows installer and portable executable are built from the included Electron project; the 1.0.8 official download named here is the Android APK.", "Verify before installing", "Download only from the official GitHub Releases page above. Verify the SHA-256 checksum of every downloaded asset against SHA256SUMS published with this release before installing; checksum verification does not replace code signing. No Pro checkout is configured in this release, and no payment is taken in the app. To support A.R.J, use the coffee (donate) icon in the app or the official donate page: https://arj-donate.pages.dev. The free version is complete. See CHANGELOG.md for version history and update notes. Back up or export your data before updating when the app provides an export option."] },
    { title: "Getting started", items: [
      "GarageForge works fully offline. Your vehicles, fuel logs, services, documents and expenses are stored only on this device.",
      "On first run, sample data is shown so every screen makes sense. Keep it, remove it, or create your own vehicle from the welcome panel.",
      "Use the vehicle picker at the top to choose the active vehicle. Most screens follow that choice; Statistics can also show all vehicles together."
    ]},
    { title: "Vehicles and odometer", items: [
      "Add each car, motorcycle or other vehicle with a name. Make, model, year, plate, VIN, tank size and purchase details are optional.",
      "Keep the current odometer up to date: mileage reminders and cost-per-distance figures depend on it. Logging fuel or a service with a higher odometer updates it automatically.",
      "Archive a vehicle you no longer use instead of deleting it, so its history stays available."
    ]},
    { title: "Fuel logs and consumption", items: [
      "Record every fill-up: date, odometer, volume and total cost. Tick Full tank when you fill to the first click of the pump nozzle.",
      "Consumption uses the full-tank to full-tank method: the opening full fill is the baseline, and all fuel added up to the next full fill is the fuel used over that distance. Partial fills between full tanks are added together automatically.",
      "If you forgot to record a fill-up, tick Missed a previous fill-up on the next entry. That entry starts a new baseline instead of producing a wrong figure.",
      "Averages divide total fuel by total distance (never an average of averages). You can display L/100 km, km/L, mpg (US) or mpg (UK) in Settings; US and UK gallons differ, so choose the one your pumps use."
    ]},
    { title: "Service and repair history", items: [
      "Log oil changes, tyres, brakes, repairs and inspections with date, odometer, cost and provider.",
      "Add a next-due date or odometer on a service entry and it also appears in Reminders."
    ]},
    { title: "Maintenance schedules and reminders", items: [
      "A schedule repeats by calendar months (31 Jan + 1 month = 28 Feb), by distance, or both — whichever comes first. Set when it was last done and how early you want the warning (lead time / lead distance).",
      "Reminders shows overdue items first in red, then due-soon items, then everything else. Mark a schedule done to restart its interval from today and the current odometer.",
      "Reminders are calculated inside the app. Enable notifications in Reminders to be notified on this device when an item enters its lead time and while it is overdue, where the platform grants permission; otherwise check the Reminders badge and list."
    ]},
    { title: "Insurance and documents", items: [
      "Track insurance, registration, inspection, warranty, driving licence and road tax with provider, reference number, issue and expiry dates and cost.",
      "Expiry warnings use the lead time you set per document (30 days by default)."
    ]},
    { title: "Notifications", items: [
      "Reminders → Notifications: opt in to on-device notifications for due-soon (lead time reached) and overdue maintenance, documents and next-service items. Schedules and documents use their own lead days/lead distance; next-service items use the lead set in that panel.",
      "A due-soon item notifies once when it enters its lead window; an overdue item at most once a day. Checked on open and periodically while the app runs. Nothing is sent to a server.",
      "Where notification permission is not granted or not offered, the Reminders badge and list are the warning."
    ]},
    { title: "Attachments", items: [
      "Fill-ups, services, expenses and documents can carry up to 3 receipt/document attachments each, 400 KB per file (JPEG, PNG, WebP or PDF), with a bounded total.",
      "View or save/share an attachment from the record's edit form. Attachments stay on this device and are included in JSON backups; restore previews report invalid or over-limit attachments."
    ]},
    { title: "Trip log and mileage report", items: [
      "Log business, personal, commute or other trips with from/to, start/end odometer or distance, and trip cost.",
      "The mileage report totals business versus personal distance by period, shows monthly mileage, and estimates reimbursement as business distance times your rate per kilometre. Check the rate your rules allow.",
      "Trips export and import as CSV."
    ]},
    { title: "Forecast and vehicle report", items: [
      "Dashboard and Statistics forecast the next service (distance-due dates projected from your driving rate, with basis and confidence), estimated next-service cost, monthly cost from complete months, and projected year cost. With too little history, GarageForge says so.",
      "Print / save PDF report (Statistics or Vehicles) prints a vehicle report; Export report (HTML) saves a self-contained report file to open, print or save as PDF anywhere."
    ]},
    { title: "Expenses and statistics", items: [
      "Record parking, tolls, washing, accessories, fines and other costs under Expenses (in the Service screen).",
      "Statistics shows total cost, cost per distance, average/best/worst consumption, monthly spending and spending by category.",
      "All money uses the single currency chosen in Settings. Changing the currency changes the symbol only — amounts are not converted, and GarageForge asks you to confirm before relabelling."
    ]},
    { title: "Search and filters", items: [
      "Fuel, Service and Documents screens have search boxes. Every word you type must match, so 'brake 2026' narrows results quickly.",
      "Filter by vehicle or category. Lists are shown newest first."
    ]},
    { title: "Backup, import and export", items: [
      "Settings → Your data: export a full JSON backup (including trips and attachments), or CSV files for fuel, services, expenses and trips. Keep backups somewhere safe; uninstalling the app can delete local data.",
      "Every import shows a preview first: valid rows, target vehicle, and every skipped line with its line number. Duplicate rows are skipped, and a vehicle column naming one of your vehicles files rows under that vehicle.",
      "On Android, exports open the system share sheet so you choose where the file goes; success is only reported after the file is handed off, and cancelling exports nothing. On desktop/web a save-file picker is used where available and cancelling exports nothing; where the browser cannot confirm a download, GarageForge says the download started instead of claiming it exported. CSV import accepts up to 100,000 valid rows and JSON backup files up to 64 MB.",
      "JSON restore only accepts a real GarageForge backup, exports an auto-backup of your current data first (cancelling that export stops the restore; where the browser cannot confirm the auto-backup download, you are asked to check it saved before anything is replaced), and can be undone. Deletes and imports can be undone from the message afterwards or from Settings; undoing from Settings asks first because it also discards changes made since.",
      "CSV files use your current display units (km or miles, litres or gallons) and YYYY-MM-DD dates; comma, semicolon and tab separators are accepted. The export headers show the exact format expected on import.",
      "If storage is full or unavailable, GarageForge warns you visibly, rolls the change back, and never claims it was saved. Export a backup immediately."
    ]},
    { title: "Navigation and keyboard", items: [
      "Use the menu, the Back button, your device Back button, or the Escape key to leave a screen or dialog.",
      "GarageForge only asks before closing a form when you have unsaved changes that would be lost."
    ]},
    { title: "Motion and accessibility", items: [
      "Menus, screens, dialogs, charts and messages animate smoothly so every tap gives clear feedback. Success messages show a green tick, problems show a red warning, and file imports show a loading indicator.",
      "If your device is set to reduce motion, GarageForge respects it: animations and delays are removed and screens change instantly.",
      "Every control works by touch, mouse and keyboard, with a visible gold focus ring."
    ]},
    { title: "GarageForge Pro", items: [
      "The free version is complete for vehicle, fuel, service, reminder, document, statistics and backup use, with no ads and no account.",
      "Notifications, attachments, trip log, forecast and printable reports are free. Pro is planned to add optional sync and multi-driver sharing. If you received a licence key, enter it in Settings → Pro. No Pro checkout is configured and the app never asks for card details. To support A.R.J, use the coffee (donate) icon in Settings (About) on phone, or in the side menu on desktop, which opens the official donate page: https://arj-donate.pages.dev. Only trust donation details on that official page."
    ]},
    { title: "Troubleshooting", items: [
      "No consumption figure yet: you need two full-tank fill-ups for the same vehicle with no missed fill-up between them.",
      "A reminder looks wrong: check the vehicle's current odometer and the schedule's last-done date and odometer.",
      "Numbers look converted wrongly: check distance and volume units in Settings. Stored data is always kilometres and litres internally; units only change display and entry.",
      "Data missing after reinstall: restore your JSON backup from Settings → Your data."
    ]},
    { title: "Privacy and safety", items: [
      "No account, no tracking, no network use. Exports are files you choose to save or share.",
      "Imported files are validated before use and text is always shown as plain text, never as code."
    ]},
    { title: "Bug reports and contributor credit", items: ["A person who submits a valid bug report that A.R.J verifies may opt in to public credit as a development contributor. With explicit consent, the chosen display name and GitHub profile may be listed in CONTRIBUTORS.md and linked from the README or guide.", "Credit is never added without both verification and consent. Reporters may remain anonymous or use a pseudonym. Do not include passwords, API keys, private files, personal data, or unredacted security details in a public report. Duplicate, spam, self-promotional, abusive, or unverifiable reports are not eligible for credit.", "Contributor credit is recognition only. It does not transfer ownership, copyright, licensing rights, payment rights, or project decision authority. A.R.J remains the owner of this app. A credited contributor may request correction or removal of their public credit. See CONTRIBUTING.md for the reporting and opt-in process."] }
  ];
})();

/* GarageForge in-app guide. Copyright (c) A.R.J. */
(function () {
  "use strict";
  window.GarageGuide = [
    { title: "Download", items: ["Current version: 1.0.2 (development version on main)", "Official downloads: GitHub Releases: https://github.com/ARJ-CODEX/garageforge/releases", "No GitHub Release has been published for this app yet, so there is no official installer to download from that page today. The link is kept here so the first official release is easy to find.", "Platform availability and install steps:", "| Android — APK build configured; not published as a GitHub Release — When published, download the official APK, open it, and allow installation from that source if Android asks. — | Windows — NSIS installer and portable builds configured; not published as a GitHub Release — When published, run the installer or portable executable from the official release. — | Linux — No dedicated Linux package — No Linux installer is currently offered; do not use unofficial packages claiming to be this app. |", "Verify before installing", "- Download only from the official GitHub Releases page above. - When release assets are published, verify the SHA-256 checksum if a checksum file is provided with that release. No checksum is claimed here for an unpublished or older asset. - Android release signing and Windows code signing require owner signing material. Until a release explicitly states otherwise, treat Android builds as debug-signed or unsigned and Windows builds as unsigned; operating-system warnings may appear. - See CHANGELOG.md: CHANGELOG.md for version history and update notes. Back up or export your data before updating when the app provides an export option."] },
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
      "Reminders are calculated inside the app. Check the app regularly; GarageForge does not run background services."
    ]},
    { title: "Insurance and documents", items: [
      "Track insurance, registration, inspection, warranty, driving licence and road tax with provider, reference number, issue and expiry dates and cost.",
      "Expiry warnings use the lead time you set per document (30 days by default)."
    ]},
    { title: "Expenses and statistics", items: [
      "Record parking, tolls, washing, accessories, fines and other costs under Expenses (in the Service screen).",
      "Statistics shows total cost, cost per distance, average/best/worst consumption, monthly spending and spending by category.",
      "All money uses the single currency chosen in Settings. Changing the currency changes the symbol only — amounts are not converted, and GarageForge asks you to confirm before relabelling."
    ]},
    { title: "Search and filters", items: [
      "Fuel, Service and Documents screens have search boxes. Every word you type must match, so 'brake 2026' narrows results quickly.",
      "Filter by vehicle or category, and sort by date, odometer or cost where offered."
    ]},
    { title: "Backup, import and export", items: [
      "Settings → Your data: export a full JSON backup, or CSV files for fuel, services and expenses. Keep backups somewhere safe; uninstalling the app can delete local data.",
      "Every import shows a preview first: valid rows, target vehicle, and every skipped line with its line number. Duplicate rows are skipped, and a vehicle column naming one of your vehicles files rows under that vehicle.",
      "JSON restore only accepts a real GarageForge backup, downloads an auto-backup of your current data first, and can be undone. Deletes and imports can be undone from the message afterwards or from Settings.",
      "CSV files use your current display units (km or miles, litres or gallons) and YYYY-MM-DD dates; comma, semicolon and tab separators are accepted. The export headers show the exact format expected on import.",
      "If storage is full or unavailable, GarageForge warns you visibly and never claims a change was saved. Export a backup immediately."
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
      "Pro is planned to add advanced reports, attachments and optional sync. If you received a licence key, enter it in Settings → Pro. Payment options will be announced by A.R.J; the app never asks for card details."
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

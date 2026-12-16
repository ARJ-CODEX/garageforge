# GarageForge research notes

Author: A.R.J. Research performed before implementation (December 2026).

## Market patterns reviewed

Comparable vehicle trackers were reviewed before implementation. Patterns
worth matching or beating, without copying any product:

- Free fuel logging with no account and no ads, consumption in mpg or
  L/100 km, charts, and free CSV import/export plus backup are the baseline
  users expect; paywalling export or reminders is resented.
- Combining fuel, expenses and date/mileage reminders in one place is
  valued; small free-tier vehicle limits are not.
- Deep fill-up and part-level service records matter, and unit handling
  (US vs UK gallons, km vs miles) must be explicit.
- Offline, privacy-first design with no network permission, full-tank
  consumption, cost per distance, and inspection/insurance/oil reminders
  is a genuine selling point.

GarageForge response: unlimited vehicles, fuel + service + schedules +
documents + expenses, date-and-mileage reminders, statistics and charts, and
free JSON/CSV backup and import — all offline, no account, no ads.

## Fuel consumption method

The full-tank (brim-to-brim) method is the accepted manual standard
(official fuel-economy guidance works the same way): fill to the first pump click,
record the odometer, drive, fill to the first click again; fuel added equals
fuel used. `L/100 km = litres / km x 100`; `mpg = miles / gallons`.
Partial fills between two full tanks are summed; the opening full fill is
excluded. Averages must divide total fuel by total distance, not average the
per-tank figures. Exact constants: 1 mile = 1.609344 km,
1 US gallon = 3.785411784 L, 1 UK gallon = 4.54609 L, giving
L/100 km = 235.2146 / mpg (US) = 282.4809 / mpg (UK).

Sources:
- https://motostat.eu/en/blog/how-to-calculate-fuel-consumption/
- https://autozis.com/blog/how-to-calculate-fuel-economy
- https://cmsjhlabs.github.io/posts/fuel-consumption-formula-l-100km-mpg.html

## Platform and security standards applied

- Capacitor: `androidScheme: "https"`, explicit hostname, `cleartext: false`,
  empty `allowNavigation`, strict CSP meta tag, no remote content in the
  WebView, Android hardware-back handling, least-privilege permissions
  (none requested beyond defaults).
- Electron: sandbox, context isolation, `nodeIntegration: false`,
  `webSecurity: true`, navigation/window-open restrictions, single-instance
  lock, one narrow validated IPC channel, timer cleanup on quit so no zombie
  processes remain.
- Web: CSP `default-src 'self'`, all user text rendered with `textContent`
  (no HTML injection), imported/stored data sanitised before use, CSV
  formula-injection neutralised on export, reduced-motion support, visible
  focus, 44px touch targets, offline service worker.

Sources:
- https://agentrules.org/rules/capacitor-7-bridge-integrity-origin-attestation
- https://www.emadibrahim.com/electron-guide/security
- https://claudify.tech/blog/claude-code-mobile-desktop-apps

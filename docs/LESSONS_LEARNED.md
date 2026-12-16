# Lessons learned — GarageForge

Author: A.R.J.

## Decisions

- **Canonical storage in km and litres.** Display/input units convert at the
  edges only, so switching km/miles or litres/gallons can never corrupt
  history. Currency is a single app-wide setting; changing it relabels
  amounts without converting, and the UI says so plainly.
- **Full-tank segments, not per-fill ratios.** Consumption is computed only
  between full tanks, aggregating partial fills and excluding the opening
  fill. A "missed previous fill" flag breaks the chain instead of producing
  a plausible but wrong number. Averages are total/total.
- **Reminders computed, not scheduled.** No background services, workers or
  timers run when the app is closed (no zombie processes). Due states are
  derived from dates and current odometer on every render; the guide tells
  users to keep the odometer current.
- **Sample data with an explicit welcome choice** (create / keep / remove)
  makes every screen understandable on first run without trapping the user
  in demo data.
- **Icon frame inside the inscribed circle.** The whole squircle frame fits
  within the circular launcher mask, so no mask crops the artwork; verified
  in the framing proof at 96/64/48/32 px.

## Motion law (added 1.0.1, applies to every FORGE app)

- **Animate transform/opacity only** (SVG charts may use
  stroke-dashoffset). Never transition width/height/top/left/margin/padding:
  the old category progress bar animated `width` and relayouted every frame;
  it is now a full-width bar with `transform: scaleX(var(--p))`.
- **Entrance animations must use `animation-fill-mode: backwards`, not
  `both`/`forwards`.** A forwards fill keeps overriding the element's
  transform after the entrance, silently killing hover/active transforms.
  Backwards still applies the first keyframe during stagger delays.
- **A persistent container's CSS animation does not replay** when only its
  children change. Recreate a `.view-panel` wrapper on every render so the
  screen transition always plays, without a forced-reflow class toggle.
- **Reduced motion must zero delays and iteration counts too**, not just
  durations — otherwise staggered content stays invisible for the delay.
  Script-driven animation (Web Animations API, modal exit timers) must
  check `matchMedia("(prefers-reduced-motion: reduce)")` as well.
- **Hover lifts belong inside `@media (hover:hover) and (pointer:fine)`**
  so touch devices never get sticky hover states; press feedback
  (`:active` scale) works everywhere.
- **Measure performance honestly on shared CPUs.** Absolute frame gaps
  there measure the scheduler (idle baseline swung 16.7–180 ms median
  between runs; load average up to 11 on 4 cores). Use minimum-of-N render
  times (GarageForge views: 3–14 ms) and an A/B frame probe — animated vs
  animation-disabled navigation — to prove the motion layer adds no cost
  beyond the base repaint. Log every attempt.
- Toasts are typed (success tick / error shake / loading spinner) and
  modal/confirm exits animate with `pointer-events:none` plus focus
  restore, so closing never blocks the next action.

## Bugs found by testing

- Mobile vehicle picker was squeezed to one letter by the title and Add
  button; fixed by giving the picker its own full-width row on phones.
- Programmatic focus on the view container drew a gold outline around the
  whole screen in screenshots; the container now suppresses its own outline
  (interactive elements keep visible focus).
- A unit test wrongly assumed fuel was the largest sample category
  (insurance cost is larger); the test now asserts sorted order instead.

## Reusable for later FORGE apps

- Pure `core.js` domain logic with sanitisation of all stored/imported data,
  rendered exclusively via `textContent`, strict CSP, CSV formula-injection
  guard, and hostile-data browser checks.
- Unsaved-changes confirmation only when a form is actually dirty;
  Back/Close/Escape everywhere.
- Chromium CDP workflow script pattern (desktop + mobile, overflow, console
  errors, screenshots) without extra dependencies.
- Motion-law static tests (no layout transitions, compositor-only keyframes,
  reduced-motion coverage) plus CDP animation-name, render-time and A/B
  frame-pacing checks.
- A first-save storage failure could crash startup: `toast()` referenced a
  `let` timer declared after `load()` ran (temporal dead zone). Helpers
  used during initialisation must be declared before it.

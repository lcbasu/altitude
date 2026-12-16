# How AI and IntelliJ IDEA built Altitude

Altitude went from an empty folder to a deployed, tested, booth-ready game in one working session. An AI coding agent wrote the code inside an IntelliJ IDEA Ultimate project; IntelliJ's inspections and three layers of automated tests decided what was allowed to ship. This is what that loop looked like, with the real numbers.

## The setup

| Piece | Role |
|---|---|
| IntelliJ IDEA Ultimate 2026.2 | The project: web module, run configurations (dev server, Vitest, Playwright, build), inspection profile. All committed in `.idea/`. |
| IntelliJ inspections, headless | `scripts/inspect.sh` runs the committed profile over the whole repo and writes JSON. The agent read the JSON and fixed findings. |
| AI coding agent | Wrote the game, tests, CI, deploy and the demo film pipeline; ran everything from the project. |
| Vitest, Playwright, GitHub Actions | The gate: unit tests on pure logic, a bot that plays the real game, a 25-session soak. |

## 1. Design for an agent: pure logic first

The first decision was architectural: every drill, the scoring, the leaderboard and the whole booth loop are pure TypeScript with no DOM (`src/core`, `src/drills`). The session is a state machine driven by a clock, so a fake clock can play an entire booth day in milliseconds.

That is what let the agent move fast without guessing: 36 unit tests run in under a second, and every rule change gets an answer immediately.

## 2. Tests caught design bugs, not just typos

- **A spam-click exploit in Read.** The first tuning let a player who clicks everything (threats and teammates) score 674 of 1000. A unit test that compares a disciplined bot with a trigger-happy bot failed. The friendly-fire penalty went from 1.5 to 2.5 and the teammate share from 32% to 35%; clicking everything now scores near zero.
- **Rank timing.** A leaderboard test assumed a run's rank includes runs saved after it. The test was wrong, not the code: rank is fixed at save time. The test now checks both.
- **A frame budget that depends on the machine.** The soak test's 34 ms frame budget failed on GitHub's GPU-less runner (p95 34.8 ms) while heap and listeners stayed flat. The budget is now 25 ms on real hardware and 50 ms on CI, and the reason is written next to the assertion.

## 3. A bot that plays the real game

The end-to-end suite does not poke internals. A Playwright bot reads target positions and plays through real mouse input: flicks, tracks, reads and times the clutch ring. On its first run it passed the full loop (start, four drills, results, initials, live second screen, clean reset) and reached Cloud Nine at 9,748 m. The same bot drives the soak test: 25 back-to-back sessions in one page with heap, DOM node and listener counts sampled through the Chrome DevTools Protocol.

## 4. Screenshots as review

After every visual change the agent captured every screen and reviewed it. That review found three things tests could not:

- Clouds were too opaque, so white targets sat on white clouds. Cloud opacity dropped and the in-drill sky deepens as you climb.
- A zero-score run was labelled "All-Rounder" (a flat profile of zeros). It is now **Cadet**: "Every legend starts on the runway. One more flight?"
- "Higher than 0% of today's pilots" read as a put-down. It now says "Every climb counts. Go again and beat it!"

## 5. IntelliJ inspections as the second reviewer

Running IntelliJ's inspections headless was its own small debugging story:

1. The first run stalled on a 2 GB heap.
2. The second ran long because it shared the desktop IDE's config (plugins, other repos).
3. The real cause: in an `.iml` stored inside `.idea/`, `$MODULE_DIR$` already points at the project root, so `$MODULE_DIR$/..` had made the whole parent folder the content root. With that fixed and an isolated config, a full inspection takes 14 seconds.

Then the findings:

| | First run | After fixes |
|---|---|---|
| Error-level problems | 8 | 0 |
| Findings outside the house doc template | ~100 | 44, each reviewed |
| Vulnerable libraries | 1 (vitest 3.2.7) | 0 (`npm audit`: 0) |

What IntelliJ found that the compiler and tests did not:

- A `$("id")` helper that IntelliJ, reasonably, read as a jQuery selector, flagging inline CSS in template strings. Renamed to `byId`, and widths now set through the DOM instead of inline `style` strings.
- Font URLs the IDE could not resolve (they relied on Vite's public folder). Fonts moved next to the CSS and are now fingerprinted and cached by the service worker.
- `vitest` 3.2.7 with known advisories. Upgraded to 4.1.12.
- Fields that should be `readonly`, an assignment that was never read, a missing generic font fallback, an unquoted shell variable.

The 44 that remain are reviewed: CSS classes used only inside TypeScript template strings, GitHub Actions inputs the offline schema does not know, and film files generated at build time.

## 6. What the human did

Lokesh chose the hackathon and set the bar (booth-ready, offline, tested, honest numbers). Everything account-bound (sworn eligibility statements on Devpost) stays with him.

## Numbers

| | |
|---|---|
| Unit tests | 36 (Vitest, under 1 s) |
| End-to-end tests | 7 (Playwright bot, real mouse input) |
| Soak | 25 sessions back to back; heap flat (2.36 → 2.49 MB on CI), event listeners 32 → 32 |
| Bundle | about 14 kB gzipped JavaScript, no runtime dependencies |
| IntelliJ inspection run | 14 s, 0 errors |

## Inspiration

A booth line moves fast. Fans have about a minute, and most booth games are either a coin-flip or a long tutorial. We wanted that minute to answer a question every gamer has: *how good am I, really?* And we wanted the answer to feel like Cloud9: a climb through the clouds, with **Cloud Nine** at the very top.

## What it does

**Altitude is the 60-second pro combine.** Four 15-second drills, each a real competitive skill:

| Drill | Skill | What you do |
|---|---|---|
| **Flick** | Reaction + precision | Click each target as fast as you can |
| **Track** | Smooth tracking | Keep your crosshair on an orb that keeps speeding up |
| **Read** | Decisions under pressure | Hit red diamonds, never your blue teammates |
| **Clutch** | Timing under pressure | Click the instant a closing ring meets the core |

Your score is **altitude**. The results screen counts you up through seven cloud layers (Runway → Stratus → Cumulus → Altocumulus → Cirrus → Jet Stream → **Cloud Nine**), shows the evidence for every drill (hits, reaction time, accuracy, timing error) and names your playstyle: Entry, Tracker, Playmaker, Closer or All-Rounder. Pick three letters with the mouse and you're on the board.

**Built for a real booth:**
- **Live second screen, no Wi-Fi.** `board.html` on a second monitor shows today's top 10 and a live "Now flying" gauge for the current run, and updates the instant a run is saved (BroadcastChannel + localStorage).
- **Offline first.** A service worker caches both screens on first load.
- **Fair leaderboard.** Every drill is seeded by the date and event name, so every fan that day faces exactly the same course.
- **Resets itself.** Walk away and it auto-saves as `???` after 30 s and returns to attract mode. Hiding the tab mid-run voids the run instead of saving a distorted score.
- **Operator panel** (Ctrl+Shift+O, or hold the top-left corner on a touch screen): event name, sound, reduced motion, open the board window, CSV export, two-step daily reset.
- **Mouse only**, keyboard and touch also work. Threats and teammates differ by shape, not only color. All art is drawn in code, all sound is synthesized: no third-party assets.

## How we built it

TypeScript + Vite, canvas rendering, WebAudio, no runtime dependencies (about 14 kB gzipped). The game logic (drills, scoring, leaderboard, the booth loop as a clock-driven state machine) is pure TypeScript with no DOM, so all of it is unit-tested.

### JetBrains tools and what each did

| Tool | What it did |
|---|---|
| **IntelliJ IDEA Ultimate 2026.2** | The project itself. The committed `.idea/` holds the web module, run configurations (Dev server, Unit tests (Vitest), E2E + soak (Playwright), Production build), the inspection profile and Node.js core library mapping. |
| **IntelliJ code inspections (headless, `inspect.sh`)** | Our second reviewer. `scripts/inspect.sh` runs the committed profile over the whole repo. First run: 8 errors plus a vulnerable test library (vitest 3.2.7). All fixed; now 0 errors, and a full run takes 14 s. |
| **IntelliJ formatter (headless, `format.sh`)** | Command-line formatting pass on the README. |

An AI coding agent wrote the code inside this IntelliJ project; IntelliJ's inspections and the test suites gated every change. The full story is in [AI_SHOWCASE.md](https://github.com/lcbasu/altitude/blob/main/AI_SHOWCASE.md).

## Methodology: how it solves the Category 3 brief

| Brief | How Altitude meets it | Evidence |
|---|---|---|
| Fast, under 3 minutes | 4 × 15 s drills; about 75 s from first click to the leaderboard | Session state machine tests |
| Intuitive, no tutorial | Mouse only; one hint line per drill; attract screen shows all four drills | Playwright plays it with mouse input only |
| Booth-ready: resets cleanly, stays responsive | Idle auto-save + reset; soak test plays **25 sessions back to back** in one page | Heap 2.59 → 2.74 MB, event listeners 32 → 32, frame p95 17.5 ms |
| Useful gamer skill | Reaction, tracking, decision-making and timing, each scored 0–1000 with visible evidence | Results card |
| Local live leaderboard, offline | Second-monitor board, BroadcastChannel + localStorage, service worker | E2E test: board updates live; offline reload passes on production |

**Tests:** 36 unit tests (Vitest), 7 end-to-end tests where a Playwright bot plays the real game through real mouse input (full loop, walk-away auto-save, keyboard, operator panel, tab-hide void, offline, 25-run soak), on GitHub Actions. The same e2e suite passes against the live Cloudflare Pages deployment.

## Challenges we ran into

- **Making scores honest.** An early Read tuning let a player who clicks everything score 674/1000. A unit test comparing a disciplined bot with a trigger-happy one caught it; now clicking everything scores near zero.
- **Headless IntelliJ.** Our first inspection runs crawled. The cause: in an `.iml` stored inside `.idea/`, `$MODULE_DIR$` already is the project root, so `$MODULE_DIR$/..` had made the parent folder the content root. Fixed, with an isolated config, runs take 14 s.
- **Readability.** Screenshot reviews showed white targets on white clouds; cloud opacity dropped and the sky deepens as you climb.

## Accomplishments that we're proud of

A complete, polished loop that a fan can finish in a minute, a second screen that works with the network cable pulled, and a soak test that proves it holds up all day.

## What we learned

Designing logic to be pure and clock-driven made an AI agent dramatically more effective: every rule change gets a test answer in under a second. And IntelliJ's inspections catch a different class of problems (resolution, readonly-ness, vulnerable libraries) than the compiler and tests do.

## What's next for Altitude

Event-day themes (custom tiers and colors per event), a QR code on the results card so fans can save their player card, and a GRID-powered "pro comparison" drill that sets today's course from real match moments.

**Play:** https://altitude-combine.pages.dev · **Board:** https://altitude-combine.pages.dev/board.html · **Code (MIT):** https://github.com/lcbasu/altitude

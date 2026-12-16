# Altitude

**The 60-second pro combine.** A booth-ready esports mini-game: four 15-second drills that test real competitive skills, one score measured in meters of altitude, and a live leaderboard for a second monitor that works with the Wi-Fi off. Climb through seven cloud layers. The top one is **Cloud Nine**.

Play it: **https://altitude-combine.pages.dev** · Leaderboard screen: **https://altitude-combine.pages.dev/board.html** · Demo video (1:49): **https://youtu.be/Z6l7RWIHgu0**

Built for the Cloud9 x JetBrains "Sky's The Limit" Hackathon 2026, Category 3 (Event Mini Game), with IntelliJ IDEA Ultimate.

## The loop

| Step | What the fan sees | Time |
|---|---|---|
| Attract | Wordmark, the four drills, today's top 3. "Click anywhere to take off." | until a click |
| 1 · Flick | Targets pop one at a time. Click fast. Reaction time + precision. | 15 s |
| 2 · Track | Keep the cursor on a drifting orb that speeds up. Smooth tracking. | 15 s |
| 3 · Read | Click red diamonds, never blue circles. Decisions under pressure. | 15 s |
| 4 · Clutch | Click the instant a closing ring meets the core. Timing under pressure. | 15 s |
| Results | Altitude climbs from 0, tier lands, per-drill evidence, playstyle. Pick initials (mouse or keyboard). | ≤ 30 s, auto-saves |
| Saved | Your rank today and the top 10. Next click starts the next pilot. | 8 s, auto-resets |

A full run is about 75 seconds from first click to leaderboard. Mouse only; keyboard and touch also work.

## Why it suits a booth

- **Same course for everyone today.** Every drill is seeded by date and event name, so the leaderboard is fair: each fan of the day faces the same target sequence.
- **Live second screen, no network.** `board.html` on a second monitor updates the instant a run is saved (BroadcastChannel), with localStorage and a 5-second refresh as backstops.
- **Offline first.** A service worker caches every file on first load. Pull the network cable and both screens keep running.
- **Resets itself.** A player who walks away is auto-saved as `???` after 30 s and the game returns to attract. Hiding the tab mid-run voids the run rather than saving a distorted score.
- **Built for a long day.** A soak test plays 25 sessions back to back in one page and fails if the heap, DOM or listener count grows, or if frame time p95 exceeds 34 ms.
- **Operator panel.** Ctrl+Shift+O (or hold the top-left corner for 3 s on a touch screen): event name, sound, reduced motion, open the leaderboard window, export CSV, two-step reset of today's board.
- **Original and license-clean.** All art is drawn in code, all sound is synthesized with WebAudio, fonts are SIL OFL. No game assets, names or sounds from any publisher.
- **Color-blind safe.** Threats and teammates differ in shape (diamond vs ringed circle), not only color.

## Scoring

Each drill scores 0 to 1000 from what the player actually did (shown on the results card as evidence, e.g. "18 hits · 312 ms avg"). Altitude = total / 4000 x 10,000 m.

| Tier | From |
|---|---|
| Runway | 0 m |
| Stratus | 2,000 m |
| Cumulus | 3,500 m |
| Altocumulus | 5,000 m |
| Cirrus | 6,500 m |
| Jet Stream | 8,000 m |
| Cloud Nine | 9,200 m |

Playstyle comes from the strongest drill: Entry (flick), Tracker (track), Playmaker (read), Closer (clutch), All-Rounder (flat profile), Cadet (a first flight under 250 in every drill).

## Run it

```bash
npm ci
npm run dev        # http://localhost:5173, leaderboard at /board.html
npm test           # unit tests (Vitest)
npm run e2e        # Playwright: full loop, offline, operator, soak
npm run build      # static site in dist/
```

Booth setup: open the game full screen on the play monitor, press Ctrl+Shift+O, click "Open leaderboard window" and drag it to the second monitor (or open `/board.html` there). Load once with network so the service worker caches everything; after that no network is needed.

## Built with JetBrains

See [AI_SHOWCASE.md](AI_SHOWCASE.md) for how the build went. In short:

- **IntelliJ IDEA Ultimate 2026.2** is the project's IDE: the committed `.idea/` holds the web module, run configurations for the dev server, Vitest, Playwright and the production build, and the inspection profile.
- **IntelliJ code inspections, headless** (`scripts/inspect.sh`) run the committed profile over the whole codebase; findings were fixed before release.
- An AI coding agent wrote code inside this IntelliJ project; the IDE's inspections and the test suites were the gate on every change.

## Layout

```
src/core/      pure logic: seeded RNG, scoring, leaderboard store, session state machine
src/drills/    the four drills (pure, unit-tested; no DOM)
src/render/    canvas sky, entities, particles, HUD
src/board/     second-monitor leaderboard
tests/unit/    Vitest
tests/e2e/     Playwright bot that plays through real mouse input, plus the soak test
```

## License

MIT. Fonts: Inter and Hedvig Letters Serif, SIL Open Font License 1.1.

# Roll Benchmark Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: activate it by name and follow its Execute flow and Critical Rules. If the skill cannot be activated, STOP and tell the user.

---

**Spec:** `.specs/features/roll-benchmark/spec.md`
**Status:** Approved
**Approved**: 2026-11-27 - user: "Aprovo, com pausas"
**Build**: `npm run build; npm run lint`
**Run unit**: `node --test --test-reporter=spec src/bench/*.test.ts`

## Test Coverage Matrix

Guidelines found: none in the repo - strong defaults applied; style from `src/utils/*.test.ts`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Benchmark rules (`src/bench/*.ts`) | unit | 1:1 with the ACs, all edge cases | `src/bench/*.test.ts` | `npm test` |
| React page, app wiring, config, runner script | none | build gate and walk | - | build gate |

## Gate Check Commands

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | Tasks with unit tests | `npm test` |
| Build | Page, config and script tasks | `npm run build && npm run lint && npm test` |

---

## Execution Plan

### Phase 1: Rules

```
T1 → T2 → T3
```

### Phase 2: Page and runner

```
T4 → T5 → T6 → T7 → T8
```

Eight tasks, one batch, executed inline on branch `feat/roll-benchmark`.

---

## Task Breakdown

### T1: Scenarios and bench rolls

**What**: the 28 scenarios, the mixed split, and an `ActiveRoll` builder that uses `spawn` directly, past the app's cap.
**Where**: `src/bench/scenarios.ts`
**Depends on**: None
**Reuses**: `src/utils/dice.ts` (`spawn`, `parse`, `uid`)
**Requirement**: BEN-01
**Done when**: C1-C4 tests pass (`scenarios.test.ts`).
**Tests**: unit
**Gate**: quick
**Commit**: `feat(bench): define benchmark scenarios`
**Status**: ✅ Complete

### T2: Metrics, verdict and report

**What**: frame statistics, median across rolls, pass/fail, fallback-read count, report metadata, Markdown table and software-renderer detection.
**Where**: `src/bench/stats.ts`
**Depends on**: T1
**Requirement**: BEN-01, BEN-02
**Done when**: C7, C8, C9, C10, C14, C18 tests pass (`stats.test.ts`).
**Tests**: unit
**Gate**: quick
**Commit**: `feat(bench): add frame metrics and report`
**Status**: ✅ Complete

### T3: Run protocol

**What**: warm-up plus 3 recorded rolls, 20 s timeout, repeat of a roll during which the page was hidden; the roll itself is injected.
**Where**: `src/bench/protocol.ts`
**Depends on**: T2
**Requirement**: BEN-01
**Done when**: C6, C11, C12 tests pass (`protocol.test.ts`).
**Tests**: unit
**Gate**: quick
**Commit**: `feat(bench): add run protocol`
**Status**: ✅ Complete

### T4: Entry points in the app

**What**: `play(activeRoll)` in `useRoll` and optional `children` inside the `DiceScene` canvas. No behaviour change in the app.
**Where**: `src/hooks/useRoll.tsx`, `src/components/DiceScene.tsx`
**Depends on**: None
**Requirement**: BEN-01
**Done when**: build gate passes and a normal roll still works in the browser.
**Tests**: none
**Gate**: build
**Commit**: `feat(bench): let a prebuilt roll play on the scene`
**Status**: ✅ Complete

### T5: Benchmark page

**What**: page with start button, progress, canvas probe (frame times, draw calls, triangles, with shadow pass counted), results table and selectable JSON; keeps the screen awake when the browser allows.
**Where**: `src/bench/main.tsx`
**Depends on**: T4
**Reuses**: `DiceScene`, `RollProvider`, `sound`
**Requirement**: BEN-01, BEN-02
**Done when**: build gate passes. The walk happens after T6.
**Tests**: none
**Gate**: build
**Commit**: `feat(bench): add benchmark page`
**Status**: ✅ Complete

### T6: Bench build mode

**What**: `--mode bench` builds only `bench.html` into `dist-bench` without PWA, injects the git commit, plus `bench:phone` script; `dist-bench` ignored by git.
**Where**: `vite.config.ts`, `bench.html`, `package.json`, `.gitignore`
**Depends on**: T5
**Requirement**: BEN-02
**Done when**: C13 passes; walk of the page with 10 d6 shows a results row.
**Tests**: none
**Gate**: build
**Commit**: `build(bench): add bench build mode`
**Status**: ✅ Complete

### T7: Desktop runner

**What**: `npm run bench`: builds, serves, drives a visible Chrome over CDP with Node's built-in `WebSocket` (no new dependency), 360x800 DPR 2, throttling 4x then 6x, writes JSON and Markdown. Flags `--only=<scenario ids>` and `--disable-gpu`.
**Where**: `scripts/bench.mjs`
**Depends on**: T6
**Requirement**: BEN-02
**Done when**: C19 passes; `npm run bench -- --only=d6-10` writes both files.
**Tests**: none
**Gate**: build
**Commit**: `feat(bench): add desktop runner`
**Status**: ✅ Complete

### T8: Desktop baseline

**What**: run the 28 scenarios at 4x and 6x (about 30 min, the Chrome window must stay visible) and save the results.
**Where**: `.specs/features/roll-benchmark/results/`
**Depends on**: T7
**Requirement**: BEN-02
**Done when**: results cover 28 scenarios for both throttles.
**Tests**: none
**Gate**: build
**Commit**: `docs(bench): record desktop baseline`

---

## Checks

**C1** - 28 scenarios: 10, 25, 50, 100 for d4, d6, d8, d10, d12, d20 and mixed (BEN-01, P1 measure AC 1)
Proof: run unit | ✔ BEN-01.1 has 28 scenarios

**C2** - A mixed scenario splits evenly, remainder in d4→d20 order (BEN-01, AC 2)
Proof: run unit | ✔ BEN-01.2 splits mixed dice evenly

**C3** - A 100-dice scenario spawns 100 bodies (BEN-01, AC 3)
Proof: run unit | ✔ BEN-01.3 spawns more than 30 dice

**C4** - The app parser rejects 41 dice and accepts 40 (BEN-01, AC 4)
Proof: run unit | ✔ BEN-01.4 app keeps its own dice cap

**C5** - The page plays rolls through the app's scene, dice and settle rules (BEN-01, AC 5)
Proof: walk - benchmark page rolls on the app's DiceScene and ends when every die is read

**C6** - 1 warm-up discarded, 3 rolls recorded (BEN-01, AC 6)
Proof: run unit | ✔ BEN-01.6 discards the warm-up and records 3 rolls

**C7** - A roll reports p50, p95, worst, average fps, % above 33.4 ms, duration, draw calls, triangles (BEN-01, AC 7)
Proof: run unit | ✔ BEN-01.7 summarizes the frames of a roll

**C8** - Dice read at 10 s or later after launch count as fallback reads (BEN-01, AC 8)
Proof: run unit | ✔ BEN-01.8 counts fallback reads

**C9** - A scenario reports the median of each metric over 3 rolls (BEN-01, AC 9)
Proof: run unit | ✔ BEN-01.9 takes the median of 3 rolls

**C10** - Median p95 of 33.4 passes, 33.5 fails (BEN-01, AC 10)
Proof: run unit | ✔ BEN-01.10 fails above 33.4 ms

**C11** - A roll unfinished at 20 s is timed out, the scenario fails and the next one runs (BEN-01, AC 11)
Proof: run unit | ✔ BEN-01.11 fails a timed out scenario and continues

**C12** - A roll during which the page was hidden is discarded and repeated (BEN-01, AC 12)
Proof: run unit | ✔ BEN-01.12 repeats a roll hidden midway

**C13** - The normal build has no benchmark page or code (BEN-02, AC 7)
Proof: `npm run build && test ! -e dist/bench.html && ! grep -rq __bench dist`

**C14** - The software renderers SwiftShader and llvmpipe are detected, Intel and Adreno are not (BEN-02, AC 2)
Proof: run unit | ✔ BEN-02.2 detects a software renderer

**C15** - `npm run bench` runs 4x then 6x and writes JSON and Markdown (BEN-02, AC 1)
Proof: walk - run the command and open the two files

**C16** - `npm run bench:phone` serves the page on the local network (BEN-02, AC 3)
Proof: walk - open the printed network URL

**C17** - Start button runs the scenarios with progress, ending in a table and selectable JSON (BEN-02, AC 4 and 5)
Proof: walk - start on the page, watch progress, read the table and JSON

**C18** - Results carry date, commit, user agent, renderer, viewport, DPR, theme and throttle (BEN-02, AC 6)
Proof: run unit | ✔ BEN-02.6 report carries its environment

**C19** - With a software renderer the runner exits non-zero and writes nothing (BEN-02, AC 2)
Proof: `! node scripts/bench.mjs --disable-gpu --only=d6-10`

---

## Handoff

**Settled mid-build:** pace - user: "Aprovo, com pausas": stop after each task, show diff and test output, commit only after the ok.
**Dispatched:** none
**Walked:**
- C5, C17 (2026-11-27): d6-10 in the built-in browser, 360x800: the dice rolled on the app's scene, the roll ended, then the table and the JSON appeared. The user also ran the 28 scenarios on a phone and pasted the JSON.
- C16 (2026-11-27): `npm run bench:phone` served `bench.html` (HTTP 200) and the user ran it from the phone. Its port changed to 4180 after that; the new port was not walked on the phone.
- C15: **pending**. One full run executed 4x and 6x and wrote both files, but several scenarios had frames of about 1 s or more, so that baseline is not valid and is not committed. T8 stays incomplete.

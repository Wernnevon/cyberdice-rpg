// How a scenario is measured. The roll itself is injected: the bench page plays it on the scene.
import type { Scenario } from './scenarios.ts';
import { medianMetrics, summarize, verdict, type Sample, type ScenarioResult } from './stats.ts';

export const TIMEOUT_MS = 20_000;
const WARMUPS = 1; // compiles shaders and fills the texture caches
export const RUNS = 3;

export type Playing = {
  done: Promise<Sample>; // resolves when every die has a value
  wasHidden: () => boolean; // the page was hidden at some point since launch
  cancel: () => void; // stops measuring this roll
};

/** Resolves at launch, once the page is visible. `roll` 0 is the warm-up. */
export type Play = (scenario: Scenario, roll: number) => Promise<Playing>;

/** One valid roll, or null when it times out. Hidden rolls are played again. */
async function playRoll(scenario: Scenario, roll: number, play: Play): Promise<Sample | null> {
  for (;;) {
    const playing = await play(scenario, roll);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sample = await Promise.race([playing.done, new Promise<null>((r) => (timer = setTimeout(() => r(null), TIMEOUT_MS)))]);
    clearTimeout(timer);
    playing.cancel();
    if (!playing.wasHidden()) return sample;
  }
}

export async function runScenario(scenario: Scenario, play: Play): Promise<ScenarioResult> {
  const samples: Sample[] = [];
  for (let roll = 0; roll < WARMUPS + RUNS; roll++) {
    const sample = await playRoll(scenario, roll, play);
    if (!sample) return { id: scenario.id, status: 'fail', timedOut: true, metrics: null };
    if (roll >= WARMUPS) samples.push(sample);
  }
  const metrics = medianMetrics(samples.map(summarize));
  return { id: scenario.id, status: verdict(metrics.p95), timedOut: false, metrics };
}

export async function runAll(scenarios: Scenario[], play: Play, onResult: (result: ScenarioResult) => void = () => {}) {
  const results: ScenarioResult[] = [];
  for (const scenario of scenarios) {
    const result = await runScenario(scenario, play);
    results.push(result);
    onResult(result);
  }
  return results;
}

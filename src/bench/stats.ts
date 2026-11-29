// Frame metrics, pass/fail and the report. Pure: shared by the bench page and the desktop runner.

/** 30 fps (33.3 ms) plus vsync rounding. */
export const FRAME_LIMIT_MS = 33.4;
/** Same value as FALLBACK_MS in components/Die.tsx: a later read was forced. */
const FALLBACK_MS = 10_000;

export type RollMetrics = {
  p50: number;
  p95: number;
  worst: number;
  fps: number;
  slowPct: number;
  durationMs: number;
  drawCalls: number;
  triangles: number;
  fallbackReads: number;
};

export type Sample = {
  frames: number[]; // ms between frames, from launch to the last die read
  durationMs: number;
  drawCalls: number;
  triangles: number;
  readTimes: number[]; // ms after launch, one per die
};

export type ScenarioResult = { id: string; status: 'pass' | 'fail'; timedOut: boolean; metrics: RollMetrics | null };

export type Env = {
  date: string;
  commit: string;
  userAgent: string;
  renderer: string;
  viewport: { width: number; height: number };
  dpr: number;
  theme: string;
  cpuThrottle: string; // 'none' on the phone
};

export type Report = { env: Env; results: ScenarioResult[] };

/** Nearest rank: the smallest value with at least `p`% of the sorted list at or below it. */
const percentile = (sorted: number[], p: number) => sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)];

export const countFallbackReads = (readTimes: number[]) => readTimes.filter((t) => t >= FALLBACK_MS).length;

export function summarize({ frames, durationMs, drawCalls, triangles, readTimes }: Sample): RollMetrics {
  const sorted = [...frames].sort((a, b) => a - b);
  return {
    p50: percentile(sorted, 50),
    p95: percentile(sorted, 95),
    worst: sorted[sorted.length - 1],
    fps: (1000 * frames.length) / frames.reduce((s, f) => s + f, 0),
    slowPct: (100 * frames.filter((f) => f > FRAME_LIMIT_MS).length) / frames.length,
    durationMs,
    drawCalls,
    triangles,
    fallbackReads: countFallbackReads(readTimes),
  };
}

/** Median of each metric on its own, for an odd number of rolls. */
export function medianMetrics(runs: RollMetrics[]): RollMetrics {
  const keys = Object.keys(runs[0]) as (keyof RollMetrics)[];
  return Object.fromEntries(
    keys.map((k) => [k, runs.map((r) => r[k]).sort((a, b) => a - b)[Math.floor(runs.length / 2)]]),
  ) as RollMetrics;
}

export const verdict = (p95: number): ScenarioResult['status'] => (p95 <= FRAME_LIMIT_MS ? 'pass' : 'fail');

/** An empty name counts too: without it the GPU cannot be confirmed. */
export const isSoftwareRenderer = (renderer: string) => !renderer || /swiftshader|llvmpipe|softpipe|software/i.test(renderer);

const COLUMNS: [string, keyof RollMetrics, number][] = [
  ['p50 ms', 'p50', 1],
  ['p95 ms', 'p95', 1],
  ['worst ms', 'worst', 1],
  ['avg fps', 'fps', 1],
  ['% > 33.4 ms', 'slowPct', 1],
  ['duration ms', 'durationMs', 0],
  ['draw calls', 'drawCalls', 0],
  ['triangles', 'triangles', 0],
  ['fallback reads', 'fallbackReads', 0],
];

export const COLUMN_NAMES = ['scenario', 'result', ...COLUMNS.map(([name]) => name)];

/** Table cells of one scenario, shared by the page and the Markdown file. */
export const rowCells = ({ id, status, timedOut, metrics }: ScenarioResult) => [
  id,
  timedOut ? `${status} (timeout)` : status,
  ...COLUMNS.map(([, key, digits]) => (metrics ? String(Number(metrics[key].toFixed(digits))) : '-')),
];

export function markdownReport({ env, results }: Report) {
  const row = (cells: string[]) => `| ${cells.join(' | ')} |`;
  return [
    `# Roll benchmark (CPU throttle: ${env.cpuThrottle})`,
    '',
    `- Date: ${env.date}`,
    `- Commit: ${env.commit}`,
    `- User agent: ${env.userAgent}`,
    `- GPU renderer: ${env.renderer}`,
    `- Viewport: ${env.viewport.width}x${env.viewport.height}, DPR: ${env.dpr}`,
    `- Theme: ${env.theme}`,
    '',
    row(COLUMN_NAMES),
    row(COLUMN_NAMES.map(() => '---')),
    ...results.map((r) => row(rowCells(r))),
    '',
  ].join('\n');
}

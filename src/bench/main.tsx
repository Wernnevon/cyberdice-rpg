// Benchmark page: the app's own layout and scene, driven by the run protocol. Never part of the app build.
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useFrame } from '@react-three/fiber';
import '../styles/tokens.css';
import s from '../App.module.css';
import { sound } from '../audio/engine';
import { DiceScene } from '../components/DiceScene';
import { Result } from '../components/Result';
import { Tray } from '../components/Tray';
import { RollProvider, useRoll } from '../hooks/useRoll';
import { loadTheme, THEMES } from '../utils/themes';
import { themeStore } from '../utils/themeStore';
import { runAll, RUNS, type Playing } from './protocol';
import { buildBenchRoll, SCENARIOS, type Scenario } from './scenarios';
import { COLUMN_NAMES, rowCells, type Report, type Sample, type ScenarioResult } from './stats';

declare const __BENCH_COMMIT__: string; // set by the bench build

const PAUSE_MS = 500; // between rolls, outside the measurement

const params = new URLSearchParams(location.search);
// ?only=d6-10,d20-100 runs a subset
const only = params.get('only')?.split(',');
const scenarios = only ? SCENARIOS.filter((x) => only.includes(x.id)) : SCENARIOS;
// always applied, so a theme saved on this origin never leaks into the numbers, and never saved
const theme = THEMES.find((x) => x.id === params.get('theme'))?.id ?? loadTheme(undefined);
themeStore.apply(theme);
for (const { font } of THEMES) document.fonts?.load(`16px '${font}'`).catch(() => {});

/** Read by the desktop runner. */
const bench: { renderer: string; report: Report | null; error: string | null } = { renderer: '', report: null, error: null };
Object.assign(window, { __bench: bench });

type Recording = Sample & { rollId: string; start: number; hidden: boolean; seen: Map<string, number>; finish: (sample: Sample) => void };
let recording: Recording | null = null;

document.addEventListener('visibilitychange', () => {
  if (document.hidden && recording) recording.hidden = true;
});

const visible = () =>
  new Promise<void>((resolve) => {
    if (!document.hidden) return resolve();
    const check = () => {
      if (document.hidden) return;
      document.removeEventListener('visibilitychange', check);
      resolve();
    };
    document.addEventListener('visibilitychange', check);
  });

/** Frame times, plus draw calls and triangles of the whole frame (shadow pass included). */
function Probe() {
  const last = useRef(0);
  useFrame(({ gl }) => {
    if (!bench.renderer) {
      const context = gl.getContext();
      const info = context.getExtension('WEBGL_debug_renderer_info');
      bench.renderer = String(context.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER));
      gl.info.autoReset = false; // otherwise each render pass clears the counters
    }
    const now = performance.now();
    if (recording) {
      // the first frame is the one that spawns the dice
      recording.frames.push(now - Math.max(last.current, recording.start));
      // counters hold the previous frame's render
      recording.drawCalls = Math.max(recording.drawCalls, gl.info.render.calls);
      recording.triangles = Math.max(recording.triangles, gl.info.render.triangles);
    }
    last.current = now;
    gl.info.reset();
  });
  return null;
}

function Bench() {
  const { state, result, play } = useRoll();
  const [progress, setProgress] = useState('');
  const [results, setResults] = useState<ScenarioResult[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');
  const active = state.active;

  // a die counts as read when its value reaches the app state
  useEffect(() => {
    const r = recording;
    if (!r || !active || active.id !== r.rollId) return;
    const t = performance.now() - r.start;
    // a die can lose its value and be read again: keep the time of the value that counted
    for (const id of r.seen.keys()) if (active.values[id] === undefined) r.seen.delete(id);
    for (const id of Object.keys(active.values)) if (!r.seen.has(id)) r.seen.set(id, t);
    if (r.seen.size === active.dice.length && r.frames.length) {
      recording = null;
      const { frames, drawCalls, triangles } = r;
      const readTimes = [...r.seen.values()];
      r.finish({ frames, drawCalls, triangles, readTimes, durationMs: t });
    }
  }, [active]);

  const launch = async (scenario: Scenario, roll: number): Promise<Playing> => {
    await visible();
    const at = `Cenário ${scenarios.indexOf(scenario) + 1}/${scenarios.length}: ${scenario.id}`;
    setProgress(`${at}, ${roll ? `rodada ${roll}/${RUNS}` : 'aquecimento'}`);
    await new Promise((r) => setTimeout(r, PAUSE_MS));
    await visible();
    const next = buildBenchRoll(scenario);
    let finish: Recording['finish'] = () => {};
    const done = new Promise<Sample>((r) => (finish = r));
    const mine: Recording = {
      rollId: next.id, start: performance.now(), hidden: false, seen: new Map(), finish,
      frames: [], drawCalls: 0, triangles: 0, readTimes: [], durationMs: 0,
    };
    recording = mine;
    play(next);
    return { done, wasHidden: () => mine.hidden, cancel: () => { if (recording === mine) recording = null; } };
  };

  const start = async () => {
    sound.unlock(); // needs the tap
    navigator.wakeLock?.request('screen').catch(() => {});
    setError('');
    setResults([]);
    setReport(null);
    bench.report = null;
    try {
      const all = await runAll(scenarios, launch, (r) => setResults((list) => [...list, r]));
      const done: Report = {
        env: {
          date: new Date().toISOString(),
          commit: __BENCH_COMMIT__,
          userAgent: navigator.userAgent,
          renderer: bench.renderer,
          viewport: { width: innerWidth, height: innerHeight },
          dpr: devicePixelRatio,
          theme,
          cpuThrottle: params.get('throttle') ?? 'none',
        },
        results: all,
      };
      bench.report = done;
      setReport(done);
      setProgress('Terminado');
    } catch (e) {
      bench.error = String(e);
      setError(String(e));
    }
  };

  const noop = () => {};
  const rolling = !!active && !result;
  return (
    <div className={s.app}>
      <header className={s.header} style={{ gap: 8, paddingRight: 12 }}>
        <span data-progress style={{ fontSize: 13 }}>{error || progress || `${scenarios.length} cenários`}</span>
        {(!progress || report || error) && (
          <button data-start onClick={start} style={{ padding: '8px 16px', background: 'var(--red)', border: 0 }}>
            Iniciar
          </button>
        )}
      </header>
      <main className={s.table}>
        <div className={s.scene}>
          <DiceScene>
            <Probe />
          </DiceScene>
        </div>
        <Result roll={result} rolling={rolling} shaking={false} ready />
      </main>
      <Tray counts={{ 20: 1 }} mod={0} custom={null} notation="1d20" rolling={rolling} hasResult={!!result}
        onCounts={noop} onMod={noop} onClearCustom={noop} onFormula={noop} onRoll={noop} />
      {report && (
        <section style={{ position: 'absolute', inset: '64px 0 0', overflow: 'auto', padding: 12, background: 'var(--ink)', userSelect: 'text', zIndex: 10 }}>
          <table style={{ fontSize: 12, borderCollapse: 'collapse', whiteSpace: 'nowrap' }}>
            <thead>
              <tr>{COLUMN_NAMES.map((name) => <th key={name} style={{ padding: 4, textAlign: 'left' }}>{name}</th>)}</tr>
            </thead>
            <tbody>
              {results.map((r) => (
                <tr key={r.id} style={{ color: r.status === 'fail' ? 'var(--red-hot)' : undefined }}>
                  {rowCells(r).map((cell, i) => <td key={i} style={{ padding: 4 }}>{cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          <label style={{ display: 'block', marginTop: 12 }}>
            JSON (toque e selecione tudo para copiar)
            <textarea readOnly rows={12} value={JSON.stringify(report)} onFocus={(e) => e.target.select()}
              style={{ width: '100%', marginTop: 8, fontSize: 11, background: 'var(--panel)', userSelect: 'text' }} />
          </label>
        </section>
      )}
    </div>
  );
}

// no StrictMode: its double effects would distort the numbers
createRoot(document.getElementById('root')!).render(
  <RollProvider>
    <Bench />
  </RollProvider>,
);

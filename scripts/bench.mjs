// Desktop benchmark: builds the bench page and drives a visible Chrome over the DevTools protocol
// (Node's built-in WebSocket). Keep the window on screen: a hidden page does not render.
// Flags: --only=d6-10,d20-100  --disable-gpu (to check the software renderer guard)
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { build, preview } from 'vite';
import { isSoftwareRenderer, markdownReport } from '../src/bench/stats.ts';

const THROTTLES = [4, 6];
const VIEWPORT = { width: 360, height: 800, deviceScaleFactor: 2, mobile: true };
const OUT = fileURLToPath(new URL('../.specs/features/roll-benchmark/results/', import.meta.url));
const POLL_MS = 5000; // each poll costs the page a little, so not too often

const args = process.argv.slice(2);
const only = args.find((a) => a.startsWith('--only='))?.slice('--only='.length);

/** Starts Chrome on a throwaway profile and connects to its first tab. */
async function openChrome(profile) {
  const chrome = spawn(process.env.CHROME ?? 'google-chrome', [
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--window-size=500,950',
    ...(args.includes('--disable-gpu') ? ['--disable-gpu'] : []),
    'about:blank',
  ]);
  const port = await new Promise((resolve, reject) => {
    let log = '';
    chrome.on('error', reject);
    chrome.on('exit', () => reject(new Error(`Chrome exited:\n${log}`)));
    chrome.stderr.on('data', (chunk) => {
      log += chunk;
      const found = /DevTools listening on ws:\/\/[^:]+:(\d+)\//.exec(log);
      if (found) resolve(found[1]);
    });
  });
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const socket = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error('DevTools connection failed'));
  });

  let id = 0;
  const waiting = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    const call = waiting.get(message.id);
    if (!call) return;
    waiting.delete(message.id);
    if (message.error) call.reject(new Error(message.error.message));
    else call.resolve(message.result);
  };
  socket.onclose = () => waiting.forEach((call) => call.reject(new Error('Chrome closed')));
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      if (socket.readyState !== WebSocket.OPEN) return reject(new Error('Chrome closed'));
      waiting.set(++id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true, userGesture: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  return { chrome, send, evaluate };
}

// empty string when there is no WebGL at all
const RENDERER = `(() => {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return '';
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
})()`;

async function runThrottle({ send, evaluate }, base, rate) {
  await send('Emulation.setCPUThrottlingRate', { rate });
  const query = new URLSearchParams({ throttle: `${rate}x`, ...(only && { only }) });
  await send('Page.navigate', { url: `${base}bench.html?${query}` });
  const deadline = Date.now() + 60_000;
  while (!(await evaluate(`!!window.__bench?.renderer && !!document.querySelector('[data-start]')`))) {
    if (Date.now() > deadline) throw new Error('The benchmark page did not load in 60 s');
    await sleep(500);
  }
  await evaluate(`document.querySelector('[data-start]').click()`);

  let shown = '';
  for (;;) {
    await sleep(POLL_MS);
    const state = await evaluate(
      `({ report: window.__bench.report, error: window.__bench.error, progress: document.querySelector('[data-progress]').textContent })`,
    );
    if (state.error) throw new Error(state.error);
    if (state.report) return state.report;
    if (state.progress !== shown) console.log(`[${rate}x] ${(shown = state.progress)}`);
  }
}

process.env.HTTP = '1'; // localhost is a secure context without the self-signed certificate
await build({ mode: 'bench', logLevel: 'warn' });
const server = await preview({ mode: 'bench', preview: { port: 4174 } });
const profile = mkdtempSync(join(tmpdir(), 'dice-bench-'));
let browser;
try {
  browser = await openChrome(profile);
  const renderer = await browser.evaluate(RENDERER);
  if (isSoftwareRenderer(renderer)) {
    throw new Error(`Software renderer ("${renderer || 'no WebGL'}"): the numbers would be meaningless. Nothing written.`);
  }
  console.log(`GPU: ${renderer}\nKeep the Chrome window visible until the run ends.`);
  await browser.send('Emulation.setDeviceMetricsOverride', VIEWPORT);

  const reports = [];
  for (const rate of THROTTLES) reports.push(await runThrottle(browser, server.resolvedUrls.local[0], rate));

  // the GPU process can crash mid run, and Chrome carries on in software
  const lost = reports.find((r) => isSoftwareRenderer(r.env.renderer));
  if (lost) throw new Error(`Software renderer during the ${lost.env.cpuThrottle} run ("${lost.env.renderer}"). Nothing written.`);

  // written only once both runs are complete
  mkdirSync(OUT, { recursive: true });
  const name = `desktop-${reports[0].env.date.slice(0, 19).replaceAll(':', '')}-${reports[0].env.commit}`;
  writeFileSync(join(OUT, `${name}.json`), `${JSON.stringify(reports, null, 2)}\n`);
  writeFileSync(join(OUT, `${name}.md`), reports.map(markdownReport).join('\n'));
  console.log(`Wrote ${join(OUT, name)}.{json,md}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  if (browser) {
    // wait for Chrome to exit, or it may still be writing into the profile
    const exited = new Promise((r) => browser.chrome.once('exit', r));
    // Browser.close also ends the helper processes, which killing the main one leaves writing
    await browser.send('Browser.close').catch(() => browser.chrome.kill());
    await exited;
  }
  await server.close();
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch {
    // Chrome's helper processes can still be writing: a leftover temp profile must not fail the run
  }
}

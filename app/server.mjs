// Breath Garden — local Node bridge for the Presage SmartSpectra Node SDK.
//
// Honesty contract:
// - The only signal source implemented here is a recorded video file fed
//   through the SDK's documented useFile() path. Every payload is labelled
//   "LIVE — SmartSpectra (file)" so it can never be mistaken for a camera.
// - No simulated/fake vitals exist anywhere in this app. Before real SDK
//   metrics arrive, the UI shows placeholders ("--") and a waiting state.
// - The API key is read from the environment only, never sent to the browser,
//   never logged.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(root, 'app', 'public');
const port = Number(process.env.PORT || 8091);
const clipPath = path.resolve(root, process.env.CLIP_PATH || 'test-assets/mcd-rppg-1477-before.mp4');
const clipFps = Number(process.env.CLIP_FPS || 30);

// Minimal .env loader (no dependency). Real environment wins over .env.
try {
  for (const line of readFileSync(path.join(root, '.env'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch { /* no .env is fine */ }

const clients = new Set();
let sdk = null;
let running = false;
const pulseHistory = [];
const breathingHistory = [];
let lastState = {
  type: 'state',
  mode: 'file',
  label: 'LIVE — SmartSpectra (file)',
  status: 'waiting-for-consent',
  detail: 'No measurement has started. Consent is required first.',
  pulseBpm: null,
  breathingBpm: null,
  pulseWave: [],
  breathingWave: [],
  updatedAt: null,
};

function broadcast(payload) {
  lastState = { ...lastState, ...payload, updatedAt: new Date().toISOString() };
  const frame = `data: ${JSON.stringify(lastState)}\n\n`;
  for (const res of clients) res.write(frame);
}

function latestValue(samples) {
  if (!Array.isArray(samples) || samples.length === 0) return null;
  const last = samples[samples.length - 1];
  const value = typeof last === 'number' ? last : last?.value;
  return Number.isFinite(value) ? value : null;
}

function waveValues(samples, max = 120) {
  if (!Array.isArray(samples)) return [];
  return samples
    .map((s) => (typeof s === 'number' ? s : s?.value))
    .filter((v) => Number.isFinite(v))
    .slice(-max);
}

async function startMeasurement() {
  if (running) return { ok: true, alreadyRunning: true };
  if (!process.env.SMARTSPECTRA_API_KEY) {
    broadcast({ status: 'blocked-no-api-key', detail: 'SMARTSPECTRA_API_KEY is not set in the server environment. No signals are being generated.' });
    return { ok: false, error: 'SMARTSPECTRA_API_KEY is not set' };
  }
  if (!existsSync(clipPath)) {
    broadcast({ status: 'blocked-no-clip', detail: `Recorded clip not found at ${path.relative(root, clipPath)}. Run: npm run setup:clip` });
    return { ok: false, error: 'clip missing' };
  }

  let mod;
  try {
    mod = await import('@smartspectra/node-sdk');
  } catch (err) {
    broadcast({ status: 'blocked-sdk-missing', detail: 'SmartSpectra Node SDK is not installed. Run: npm install' });
    return { ok: false, error: String(err?.message || err) };
  }

  const { SmartSpectraSDK, ProcessingStatus, MetricType } = mod;
  const { decodeMetrics } = await import('@smartspectra/node-sdk/messages');
  sdk = new SmartSpectraSDK({
    apiKey: process.env.SMARTSPECTRA_API_KEY,
    enableTelemetry: false,
    // Rates only, no chest trace: CHEST_BREATHING triggers
    // validation code 7 (chest not visible) and starves pulse
    // on recorded clips. Waveforms below plot the history of
    // real rate readings instead of a chest/arterial trace.
    requestedMetrics: [
      MetricType.BREATHING_RATE,
      MetricType.PULSE_RATE,
    ],
  });

  sdk.on('metrics', (buf) => {
    try {
      const metrics = decodeMetrics(buf);
      const pulseBpm = latestValue(metrics.cardio?.pulseRate);
      const breathingBpm = latestValue(metrics.breathing?.rate);
      if (pulseBpm !== null) pulseHistory.push(pulseBpm);
      if (breathingBpm !== null) breathingHistory.push(breathingBpm);
      broadcast({
        status: 'measuring',
        detail: 'Real SmartSpectra metrics from recorded-file input.',
        ...(pulseBpm !== null ? { pulseBpm } : {}),
        ...(breathingBpm !== null ? { breathingBpm } : {}),
        // History of real rate readings (no chest/arterial trace requested).
        pulseWave: pulseHistory.slice(-120),
        breathingWave: breathingHistory.slice(-120),
      });
    } catch (err) {
      broadcast({ status: 'metrics-decode-error', detail: String(err?.message || err) });
    }
  });
  sdk.on('error', (code, message, retryable) => {
    running = false;
    broadcast({ status: 'sdk-error', detail: `SmartSpectra error ${code}: ${message} (retryable=${retryable})` });
  });
  sdk.on('processingStatus', (status) => {
    if (status === ProcessingStatus.kRunning) {
      broadcast({ status: 'measuring', detail: 'SDK pipeline running on recorded-file input; waiting for first readings.' });
    } else if (status === ProcessingStatus.kIdle && running) {
      running = false;
      broadcast({ status: 'finished', detail: 'Recorded clip finished (end of file). Values shown are the last real readings.' });
    } else if (status === ProcessingStatus.kError) {
      running = false;
      broadcast({ status: 'sdk-error', detail: 'SDK reported an error state.' });
    }
  });
  if (typeof sdk.on === 'function') {
    sdk.on('validationStatus', (code, _ts, hint) => {
      broadcast({ detail: `Validation status ${code}${hint ? `: ${hint}` : ''}` });
    });
  }

  // Documented headless path: recorded video through the same pipeline as a
  // live camera, played back at the clip's own frame rate.
  sdk.useFile(clipPath, { interframeDelayMs: Math.round(1000 / clipFps) });
  running = true;
  broadcast({ status: 'starting', detail: `Starting SmartSpectra on recorded file ${path.basename(clipPath)} at ${clipFps} fps.` });
  sdk.start();
  return { ok: true };
}

async function stopMeasurement() {
  if (sdk) {
    try { await sdk.destroy(); } catch { /* already settled */ }
    sdk = null;
  }
  running = false;
  broadcast({ status: 'stopped', detail: 'Measurement stopped by user. No new signals are being generated.' });
  return { ok: true };
}

const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript' };

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname === '/api/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        ok: true,
        mode: 'file',
        label: lastState.label,
        apiKeyConfigured: Boolean(process.env.SMARTSPECTRA_API_KEY),
        clipPresent: existsSync(clipPath),
        clip: path.relative(root, clipPath),
        running,
        status: lastState.status,
      }));
      return;
    }
    if (url.pathname === '/api/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
      res.write(`data: ${JSON.stringify(lastState)}\n\n`);
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    if (url.pathname === '/api/start' && req.method === 'POST') {
      let body = '';
      for await (const chunk of req) body += chunk;
      const parsed = body ? JSON.parse(body) : {};
      if (parsed.consent !== true) {
        res.writeHead(403, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'explicit consent required before measurement' }));
        return;
      }
      const result = await startMeasurement();
      res.writeHead(result.ok ? 200 : 503, { 'content-type': 'application/json' });
      res.end(JSON.stringify(result));
      return;
    }
    if (url.pathname === '/api/stop' && req.method === 'POST') {
      const result = await stopMeasurement();
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(result));
      return;
    }
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const filePath = path.join(publicDir, path.normalize(file));
    if (!filePath.startsWith(publicDir) || !(await stat(filePath).catch(() => null))?.isFile()) {
      res.writeHead(404); res.end('not found'); return;
    }
    res.writeHead(200, { 'content-type': mime[path.extname(filePath)] || 'application/octet-stream' });
    res.end(await readFile(filePath));
  } catch (err) {
    res.writeHead(500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: String(err?.message || err) }));
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Breath Garden: http://127.0.0.1:${port}`);
  console.log(`Mode: LIVE — SmartSpectra (file) | clip: ${path.relative(root, clipPath)} | apiKeyConfigured=${Boolean(process.env.SMARTSPECTRA_API_KEY)}`);
});

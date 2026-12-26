// Headless live-signal smoke test, following Presage's official Node.js
// "Headless Testing in CI" guide: feed a recorded video via useFile(), wait
// for end-of-file, and fail unless real pulse + breathing readings appeared.
//
// Requires: npm install, a local clip (npm run setup:clip), and
// SMARTSPECTRA_API_KEY in the environment. The key is never printed.
// Usage: npm run smoke:live -- [clipPath]
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const clipPath = path.resolve(root, process.argv[2] || process.env.CLIP_PATH || 'test-assets/mcd-rppg-1477-before.mp4');
const fps = Number(process.env.CLIP_FPS || 30);

if (!process.env.SMARTSPECTRA_API_KEY) {
  console.error('BLOCKED: SMARTSPECTRA_API_KEY is not set. No measurement attempted, no fake readings.');
  process.exit(2);
}
if (!existsSync(clipPath)) {
  console.error(`BLOCKED: clip not found at ${path.relative(root, clipPath)}. Run: npm run setup:clip`);
  process.exit(2);
}

const {
  SmartSpectraSDK,
  ProcessingStatus,
  breathingMetrics,
  cardioMetrics,
  decodeMetrics,
} = await import('@smartspectra/node-sdk');

const sdk = new SmartSpectraSDK({
  apiKey: process.env.SMARTSPECTRA_API_KEY,
  enableTelemetry: false,
  requestedMetrics: [...breathingMetrics, ...cardioMetrics],
});

let sawPulse = false;
let sawBreathing = false;
let lastPulse = null;
let lastBreathing = null;

sdk.on('metrics', (buf) => {
  const metrics = decodeMetrics(buf);
  const pulse = metrics.cardio?.pulseRate;
  const breathing = metrics.breathing?.rate;
  if (pulse?.length) { sawPulse = true; lastPulse = pulse[pulse.length - 1]?.value ?? pulse[pulse.length - 1]; }
  if (breathing?.length) { sawBreathing = true; lastBreathing = breathing[breathing.length - 1]?.value ?? breathing[breathing.length - 1]; }
  console.log(`metrics pulse=${lastPulse ?? '—'} breathing=${lastBreathing ?? '—'}`);
});
sdk.on('error', (code, message, retryable) => {
  console.error(`SmartSpectra error ${code}: ${message} (retryable=${retryable})`);
  process.exitCode = 1;
});

const settled = new Promise((resolve) => {
  let started = false;
  sdk.on('processingStatus', (status) => {
    if (status === ProcessingStatus.kRunning) started = true;
    if (started && (status === ProcessingStatus.kIdle || status === ProcessingStatus.kError)) resolve();
  });
});

console.log(`LIVE — SmartSpectra (file): ${path.relative(root, clipPath)} at ${fps} fps`);
sdk.useFile(clipPath, { interframeDelayMs: Math.round(1000 / fps) });
sdk.start();
await settled;
await sdk.destroy();

if (!sawPulse || !sawBreathing) {
  console.error('FAIL: no pulse/breathing readings were produced');
  process.exit(1);
}
console.log(`OK: real pulse (${lastPulse}) and breathing (${lastBreathing}) readings appeared`);

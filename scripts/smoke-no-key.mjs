// No-key smoke test: proves the scaffold boots, the consent gate holds, and
// no fake vitals are produced when SMARTSPECTRA_API_KEY is absent.
// It never contacts Presage and never invents readings.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = 18091;
const env = { ...process.env, PORT: String(port) };
delete env.SMARTSPECTRA_API_KEY;

const child = spawn(process.execPath, ['app/server.mjs'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
let out = '';
child.stdout.on('data', (d) => { out += d; });
child.stderr.on('data', (d) => { out += d; });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitHealth() {
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (res.ok) return res.json();
    } catch { /* not up yet */ }
    await sleep(100);
  }
  throw new Error(`server did not start. Output:\n${out}`);
}

try {
  const health = await waitHealth();
  console.log('health:', JSON.stringify(health));
  if (health.apiKeyConfigured) throw new Error('expected apiKeyConfigured=false in no-key smoke');
  if (health.label !== 'LIVE — SmartSpectra (file)') throw new Error('honest file label missing');

  const noConsent = await fetch(`http://127.0.0.1:${port}/api/start`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
  });
  console.log('start without consent HTTP', noConsent.status);
  if (noConsent.status !== 403) throw new Error('consent gate failed: start without consent was not refused');

  const withConsent = await fetch(`http://127.0.0.1:${port}/api/start`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ consent: true }),
  });
  const body = await withConsent.json();
  console.log('start with consent but no key HTTP', withConsent.status, JSON.stringify(body));
  if (withConsent.ok) throw new Error('measurement must not start without an API key');

  const page = await (await fetch(`http://127.0.0.1:${port}/`)).text();
  for (const needle of ['LIVE — SmartSpectra (file)', 'Consent &amp; data handling', 'id="pulseValue">--<', 'CC BY 4.0']) {
    if (!page.includes(needle)) throw new Error(`UI missing: ${needle}`);
  }
  console.log('OK: scaffold boots, consent gate holds, no-key start is blocked, UI shows placeholders (no fake vitals).');
} finally {
  child.kill('SIGTERM');
}

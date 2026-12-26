const $ = (id) => document.getElementById(id);
const consentCheck = $('consentCheck');
const startBtn = $('startBtn');
const stopBtn = $('stopBtn');
const statusEl = $('status');

consentCheck.addEventListener('change', () => { startBtn.disabled = !consentCheck.checked; });

startBtn.addEventListener('click', async () => {
  startBtn.disabled = true;
  statusEl.textContent = 'Starting SmartSpectra on recorded-file input…';
  const res = await fetch('/api/start', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ consent: true }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    statusEl.textContent = `Could not start: ${body.error || res.status}. No signals are being generated.`;
    startBtn.disabled = !consentCheck.checked;
  } else {
    stopBtn.disabled = false;
  }
});

stopBtn.addEventListener('click', async () => {
  await fetch('/api/stop', { method: 'POST' });
  stopBtn.disabled = true;
  startBtn.disabled = !consentCheck.checked;
});

function drawWave(canvas, values, color) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = '#d7e6dc';
  ctx.beginPath(); ctx.moveTo(0, height / 2); ctx.lineTo(width, height / 2); ctx.stroke();
  if (!values || values.length < 2) {
    ctx.fillStyle = '#5b7268';
    ctx.font = '15px system-ui';
    ctx.fillText('Waiting for real SmartSpectra waveform…', 16, height / 2 - 10);
    return;
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  values.forEach((v, i) => {
    const x = (i / (values.length - 1)) * (width - 24) + 12;
    const y = height - 14 - ((v - min) / span) * (height - 28);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

drawWave($('pulseCanvas'), [], '#e4572e');
drawWave($('breathingCanvas'), [], '#1d7a5f');

const events = new EventSource('/api/events');
events.onmessage = (event) => {
  const s = JSON.parse(event.data);
  $('modeBadge').textContent = s.label || 'LIVE — SmartSpectra (file)';
  statusEl.textContent = `${s.status}: ${s.detail || ''}`;
  if (Number.isFinite(s.pulseBpm)) $('pulseValue').textContent = s.pulseBpm.toFixed(1);
  if (Number.isFinite(s.breathingBpm)) {
    $('breathingValue').textContent = s.breathingBpm.toFixed(1);
    const secondsPerBreath = 60 / s.breathingBpm;
    const ring = $('ring');
    ring.style.setProperty('--breath-duration', `${secondsPerBreath.toFixed(2)}s`);
    ring.classList.add('breathing');
    $('gardenText').textContent = `Garden ring paced by the real measured breathing rate (${s.breathingBpm.toFixed(1)} breaths/min).`;
  }
  drawWave($('pulseCanvas'), s.pulseWave, '#e4572e');
  drawWave($('breathingCanvas'), s.breathingWave, '#1d7a5f');
  if (s.status === 'finished' || s.status === 'stopped' || s.status === 'sdk-error') {
    stopBtn.disabled = true;
    startBtn.disabled = !consentCheck.checked;
  }
};
events.onerror = () => { statusEl.textContent = 'Connection to local server lost. No new signals.'; };

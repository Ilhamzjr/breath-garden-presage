# DEV submission draft — DO NOT PUBLISH until real-signal run is verified

Status: DRAFT ONLY. Every bracketed value must be replaced with evidence from
an actual SmartSpectra run (terminal log + demo video). Do not invent numbers.
Template/tag: Presage SmartSpectra SDK Challenge Round Two, `#presagechallenge`.
Deadline: 28 Dec 2026 14:59 WIB (27 Dec 2026 23:59 PST).

---

title: Breath Garden — a calm garden paced by your real breathing (SmartSpectra)
published: false
tags: presagechallenge, javascript, wellbeing, health
<!-- Add repo URL + demo video URL after they exist. -->

*This is a submission for the Presage SmartSpectra SDK Challenge: Round Two*

## What I built

**Breath Garden** is a small wellbeing app that stays still until it has a
real signal. When Presage SmartSpectra measures a breathing rate, the garden
ring breathes at exactly that pace; pulse and breathing cards show the live
readings and waveforms. No reading, no motion, no invented numbers — the UI
shows `--` placeholders until real metrics arrive.

## Honest setup, up front

The machine I built this on has no webcam, and I do not appear on camera.
So the demo feeds an openly licensed recorded clip through SmartSpectra's
documented file-input path (`useFile()`), which Presage documents as playing
a recorded video through the same pipeline as a live camera. The UI badge
says **“LIVE — SmartSpectra (file)”** everywhere so it is never presented as
a live camera, and the demo video shows the interface and signal curves,
not a face.

The clip is from the **MCD-rPPG dataset (CC BY 4.0)** — Egorov et al.,
*Gaze into the Heart*, ACM MM 2025, DOI 10.1145/3746027.3758255 — fetched
locally by a setup script and never redistributed in the repo.

## How it uses SmartSpectra

The Node SDK (`@smartspectra/node-sdk` 3.5.0) runs in a small local server;
the browser is a thin client over Server-Sent Events and never sees the API
key.

```js
const sdk = new SmartSpectraSDK({
  apiKey: process.env.SMARTSPECTRA_API_KEY,
  enableTelemetry: false,
  requestedMetrics: [...breathingMetrics, ...cardioMetrics],
});
sdk.on('metrics', (buf) => broadcast(decodeMetrics(buf)));
sdk.useFile(clipPath, { interframeDelayMs: Math.round(1000 / fps) });
sdk.start();
```

## Consent & data handling

- A consent gate blocks measurement until the user explicitly agrees; the
  server also refuses to start without consent.
- No camera/microphone in this build; the recorded clip stays local and is
  gitignored.
- API key only in the server environment; telemetry disabled
  (`enableTelemetry: false`). The SDK still contacts Presage to validate the
  key and meter usage — there is no offline mode.
- Wellbeing demo only: no diagnosis, treatment, or covert monitoring.

## Demo

[DEMO VIDEO URL — screen recording of consent gate → start → real pulse and
breathing values + waveforms + garden ring pacing. No face/voice of builder.]

In the recorded run, SmartSpectra reported pulse **[REAL VALUE] bpm** and
breathing **[REAL VALUE] breaths/min** from the file input
(`npm run smoke:live` log attached in repo: [LOG PATH]).

## Repo & setup

[REPO URL]

```bash
npm install
npm run setup:clip
cp .env.example .env   # add free key from physiology.presagetech.com
npm start
npm run smoke:live     # fails unless real pulse + breathing readings appear
```

Built with the Presage SmartSpectra SDK. #presagechallenge

# Demo plan — Breath Garden (no builder face/voice)

Goal: prove real SmartSpectra signals drive the app, with honest file-input
labelling, before the DEV deadline 28 Dec 2026 14:59 WIB.

## Preconditions (blockers until done)

1. `SMARTSPECTRA_API_KEY` available to the server process via environment or
   local `.env` (never in chat, logs, repo, or video). Free account already
   active; key must be copied from the dashboard by the account holder /
   parent browser flow into secure local storage, then injected as env.
2. `npm install` succeeds (native SDK runtime, a few hundred MB) on this VM
   (Node v24.22.1, glibc 2.39 — meets Node ≥20 / glibc ≥2.35).
3. `npm run setup:clip` fetched + transcoded the MCD-rPPG clip locally.
4. `npm run smoke:live` exits 0 with real pulse + breathing readings.
   If SDK network auth fails through the VM proxy, fallback is GitHub
   Actions `ubuntu-latest` headless run (official guide) with the key as a
   repo secret — needs repo + secret setup by parent/user.

## Recording (screen only, no face, no voice)

Tooling: ffmpeg x11grab/Xvfb or browser screen capture of
http://127.0.0.1:8091 plus a terminal pane. Captions burned in or added as
text overlays; no narration needed.

Shot list (~60–90 s):
1. Consent gate visible, badge “LIVE — SmartSpectra (file)”, values `--`.
   Caption: “No camera. Recorded licensed clip via useFile(). No fake vitals.”
2. Tick consent, press start. Status changes to starting/measuring.
3. Real pulse + breathing values and waveforms appear; garden ring starts
   pacing at the measured breathing rate. Hold long enough to see updates.
4. Terminal pane: `npm run smoke:live` OK line with the same real readings.
5. End card: repo URL, MCD-rPPG CC BY 4.0 attribution + DOI, #presagechallenge.

Rules: do not show the dataset subject's face unless needed (UI + curves are
enough); never show `.env`, dashboard, or API key; do not edit numbers;
keep the file-input badge visible in every shot.

## After recording

- Fill DEV draft brackets with the real values + video/repo URLs.
- Publish repo (clip gitignored, attribution in README), then submit DEV post
  with `#presagechallenge` before deadline. Parent/user approves publish/submit.

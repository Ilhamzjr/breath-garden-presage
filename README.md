# Breath Garden — Presage SmartSpectra (file-input demo)

A consent-first wellbeing garden that responds to **real** pulse and breathing
signals measured by the Presage SmartSpectra Node SDK.

> **Honest input label:** this build feeds a recorded, openly licensed
> research clip through SmartSpectra's documented `useFile()` input — the
> same pipeline a live camera uses — and labels it
> **“LIVE — SmartSpectra (file)”** in the UI, server payloads, and logs.
> It is never presented as a live camera, and there are no simulated vitals:
> before real metrics arrive the UI shows `--` placeholders.

## Why file input?

The demo machine has no webcam, and the builder does not appear on camera.
Presage documents recorded-file input for exactly this headless case
(Node.js “Headless Testing in CI” guide): `useFile()` plays the file through
the same pipeline as a live camera, emits `metrics` events, and settles to
idle at end-of-file. The app code path is identical for a future
`useCamera()` build; only the input source differs.

## Consent & data handling

- Nothing is measured until the user ticks the consent box and presses
  **Consent & start measurement**. The server also refuses `/api/start`
  without `{"consent": true}`.
- No camera or microphone is used in this build.
- The recorded clip is fetched locally (see below), stays on the machine,
  and is **not** redistributed in this repository (`test-assets/` is
  gitignored).
- The API key lives only in the server environment (`SMARTSPECTRA_API_KEY`),
  is never sent to the browser, and is never logged or committed.
- SmartSpectra telemetry is disabled with `enableTelemetry: false`.
  The SDK still contacts Presage to validate the API key and meter usage;
  there is no offline mode.
- This is a wellbeing demo, not a medical device. No diagnosis, treatment,
  or covert monitoring.

## Setup

Requirements: Node.js ≥ 20, Linux glibc ≥ 2.35 (or macOS/Windows per SDK
docs), `ffmpeg`/`ffprobe` for clip preparation, network access for SDK
API-key validation.

```bash
npm install                 # pulls @smartspectra/node-sdk native runtime
npm run setup:clip          # fetch + transcode the licensed clip (local only)
cp .env.example .env        # then put your free key in .env (never commit it)
npm start                   # http://127.0.0.1:8091
```

Get a free API key (no credit card) at https://physiology.presagetech.com

## Verify

```bash
npm run smoke:no-key   # scaffold + consent gate + no fake vitals (no key needed)
npm run smoke:live     # real pulse + breathing readings via useFile() (key + clip required)
```

`smoke:live` follows Presage's official headless guide and exits non-zero
unless real pulse **and** breathing readings appear.

## GitHub Actions (headless CI)

`.github/workflows/smoke-live.yml` runs the same live smoke on
`ubuntu-latest`, manual trigger only (**Actions → SmartSpectra live smoke
(file input) → Run workflow**) so free credits are spent deliberately. It
fetches the licensed clip at runtime (never committed or uploaded), reads
the key only from the `SMARTSPECTRA_API_KEY` Actions secret
(**Settings → Secrets and variables → Actions → New repository secret**),
and uploads only `smoke-live.log` + `metrics-summary.md` as an artifact.
The secret value is never printed or written to the artifact.

GitHub-hosted runners have no GPU, and SmartSpectra's phasic-bp model loads
through a Vulkan delegate: without a Vulkan ICD it fails with
`Vulkan is not available: vkCreateInstance failed with
ErrorIncompatibleDriver` and pulse readings never appear. The workflow
therefore installs Mesa **lavapipe** (`mesa-vulkan-drivers`, a CPU
implementation of Vulkan) and points `VK_ICD_FILENAMES`/`VK_DRIVER_FILES`
at its ICD, so inference runs entirely on the runner CPU. The same fix
applies to any headless Linux box:
`sudo apt-get install -y mesa-vulkan-drivers`, then export
`VK_ICD_FILENAMES=/usr/share/vulkan/icd.d/lvp_icd.x86_64.json`
(filename varies by distro/arch).

## Recorded clip attribution

MCD-rPPG dataset, **CC BY 4.0**, via the official Hugging Face host
(`kyegorov/mcd_rppg`). Default file: `video/1414_FullHDwebcam_before.avi`
(frontal webcam view, resting state — face centred with a broad,
unobstructed upper chest; frame-checked at 30/60/120 s. An earlier
subject failed SmartSpectra chest-visibility validation with the torso
cut off at the bottom edge), transcoded locally to a 90 s H.264 MP4 at
30 fps and fed with `interframeDelayMs = 1000/30`. The native 640×480
recording is zoomed out slightly (576×432) and padded back to 640×480
so the chest clears the bottom frame edge; no cropping, and the flat
pad margin is not presented as recorded content.

Egorov, K., Botman, S., Blinov, P., Zubkova, G., Ivaschenko, A.,
Kolsanov, A., & Savchenko, A. (2025). *Gaze into the Heart: A Multi-View
Video Dataset for rPPG and Health Biomarkers Estimation.* Proceedings of
the 33rd ACM International Conference on Multimedia.
https://doi.org/10.1145/3746027.3758255

## Architecture

```
recorded clip (local, gitignored)
        │  sdk.useFile(path, { interframeDelayMs: 1000/fps })
        ▼
Node server (app/server.mjs)  ── @smartspectra/node-sdk, telemetry off
        │  decodeMetrics() → pulse / breathing / waveforms
        │  Server-Sent Events, always labelled "LIVE — SmartSpectra (file)"
        ▼
Browser UI (app/public/) — consent gate, pulse/breathing cards, garden ring
                           paced by the real measured breathing rate
```

Built with the Presage SmartSpectra SDK. #presagechallenge

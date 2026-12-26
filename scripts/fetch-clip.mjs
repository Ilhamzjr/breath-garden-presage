// Fetch ONE openly licensed MCD-rPPG clip from the official dataset host and
// transcode a 90s H.264 MP4 (longer window = more chances for
// validation code 0 to accumulate a 12s pulse average) for SmartSpectra useFile().
//
// Dataset: kyegorov/mcd_rppg on Hugging Face, license CC BY 4.0.
// Paper: Egorov et al., "Gaze into the Heart", ACM MM 2025,
// DOI 10.1145/3746027.3758255. Attribution is required; keep it in README/UI.
// The clip is downloaded locally only and is gitignored — this repo does not
// redistribute dataset video.
//
// Default file: video/1414_FullHDwebcam_before.avi (frontal webcam view,
// resting / before exercise). Subject 1477 yielded breathing but no pulse
// and dominant validation code 7 ("chest must be visible") even though
// face + chest were in frame: the torso was cut off at the bottom edge
// and the face sat right of centre. Subject 1414 was frame-checked at
// 30/60/120 s: face centred, broad unobstructed upper chest, stable pose.
// Override with MCD_FILE=<path in dataset>.
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const datasetFile = process.env.MCD_FILE || 'video/1414_FullHDwebcam_before.avi';
const url = `https://huggingface.co/datasets/kyegorov/mcd_rppg/resolve/main/${datasetFile}`;
const outDir = path.join(root, 'test-assets');
const rawPath = path.join(outDir, path.basename(datasetFile));
const clipPath = path.join(outDir, 'mcd-rppg-before.mp4');
const seconds = Number(process.env.CLIP_SECONDS || 90);
const fps = Number(process.env.CLIP_FPS || 30);
const startOffset = Number(process.env.CLIP_START_SECONDS || 30);

console.log('MCD-rPPG (CC BY 4.0) — Egorov et al., Gaze into the Heart, ACM MM 2025, DOI 10.1145/3746027.3758255');
console.log(`Source: ${url}`);
console.log(`Local clip (gitignored): ${path.relative(root, clipPath)}`);

if (process.argv.includes('--check')) {
  const res = await fetch(url, { method: 'HEAD', redirect: 'follow' });
  console.log(`HEAD ${res.status} content-type=${res.headers.get('content-type')} content-length=${res.headers.get('content-length')}`);
  if (!res.ok) process.exit(1);
  console.log('Check only: nothing downloaded.');
  process.exit(0);
}

await mkdir(outDir, { recursive: true });
if (!existsSync(rawPath)) {
  console.log('Downloading clip from official dataset host…');
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`download failed: HTTP ${res.status}`);
  await writeFile(rawPath, Buffer.from(await res.arrayBuffer()));
} else {
  console.log('Raw clip already present locally; reusing it.');
}

// Skip the opening segment (subject settling / possible motion) and keep
// encoding quality high: rPPG relies on subtle skin-colour changes that a
// low-bitrate transcode can crush. Transcode to H.264 MP4 at fixed fps so SDK
// can be fed with interframeDelayMs = 1000/fps. The 640x480 recording is
// zoomed out slightly to 576x432 and padded back to the native 640x480
// canvas (top-aligned), so the chest no longer touches the bottom frame
// edge — validation code 7 also fires when the chest ROI runs off-frame.
// No cropping; the pad is a flat wall-colour margin, disclosed in README.
const ffmpeg = spawnSync('ffmpeg', [
  '-y', '-ss', String(startOffset), '-i', rawPath,
  '-t', String(seconds),
  '-vf', `fps=${fps},scale=576:432:flags=lanczos,pad=640:480:32:0:color=0x9fb9c6`,
  '-an',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
  clipPath,
], { stdio: 'inherit' });
if (ffmpeg.status !== 0) throw new Error('ffmpeg transcode failed (is ffmpeg installed?)');

const probe = spawnSync('ffprobe', [
  '-v', 'error', '-select_streams', 'v:0',
  '-show_entries', 'stream=codec_name,width,height,r_frame_rate,duration',
  '-of', 'default=noprint_wrappers=1', clipPath,
], { encoding: 'utf8' });
console.log(probe.stdout || probe.stderr);
console.log(`Ready: CLIP_PATH=${path.relative(root, clipPath)} CLIP_FPS=${fps}`);

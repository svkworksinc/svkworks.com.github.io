#!/usr/bin/env node
/**
 * Shrinks the calculator option thumbnails in img/options/ (ECUs, injectors,
 * throttle bodies, IAT sensors...). They're shown at 64px and enlarge to 256px
 * on hover/tap, so 512px covers a 2x phone screen; anything bigger is wasted
 * download on mobile.
 *
 * Run with `npm run optimize-option-images` after adding new option photos,
 * then commit. Files keep their name and format; a file is only rewritten when
 * the result is smaller, so re-running is safe.
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ROOT = path.join(__dirname, '..');
const MAX_SIDE = 512;
const MAX_BYTES = 60 * 1024; // small files are never touched
const TARGETS = [
  { dir: 'img/options', maxSide: MAX_SIDE, maxBytes: MAX_BYTES },
];
// Individual photos that are shown small but were committed large.
const SINGLE_FILES = [
  { file: 'img/supraHarness1.jpg', maxSide: 1000, maxBytes: 120 * 1024 }, // product-card image (~300px wide on screen)
];
// Harness photo galleries (MK4 / MK3 pages): shown at most ~650px wide, and
// in the zoom view at screen size, so 1400px is plenty even on retina screens.
for (const f of fs.readdirSync(path.join(ROOT, 'img'))) {
  if (/^supra(MK4jza80|MK3)Harness\d+\.webp$/i.test(f)) SINGLE_FILES.push({ file: 'img/' + f, maxSide: 1400, maxBytes: 100 * 1024 });
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (/\.(webp|jpe?g|png)$/i.test(e.name)) out.push(full);
  }
  return out;
}

async function shrink(file, maxSide, maxBytes) {
  const before = fs.statSync(file).size;
  const img = sharp(file);
  const { width, height, format } = await img.metadata();
  // Already within budget: leave it alone so re-runs never re-compress (and degrade) a file.
  if (Math.max(width, height) <= maxSide && before <= maxBytes) return 0;
  let pipeline = sharp(file).rotate();
  if (Math.max(width, height) > maxSide) {
    pipeline = pipeline.resize({ width: maxSide, height: maxSide, fit: 'inside', withoutEnlargement: true });
  }
  if (format === 'webp') pipeline = pipeline.webp({ quality: 78, effort: 6 });
  else if (format === 'png') pipeline = pipeline.png({ compressionLevel: 9, palette: true });
  else pipeline = pipeline.jpeg({ quality: 80, mozjpeg: true });
  const buf = await pipeline.toBuffer();
  if (buf.length >= before * 0.9) return 0; // not worth another lossy pass
  fs.writeFileSync(file, buf);
  return before - buf.length;
}

(async () => {
  let saved = 0, changed = 0;
  const jobs = [
    ...TARGETS.flatMap(t => walk(path.join(ROOT, t.dir)).map(f => [f, t.maxSide, t.maxBytes])),
    ...SINGLE_FILES.map(s => [path.join(ROOT, s.file), s.maxSide, s.maxBytes]),
  ];
  for (const [file, maxSide, maxBytes] of jobs) {
    if (!fs.existsSync(file)) continue;
    const s = await shrink(file, maxSide, maxBytes);
    if (s) { saved += s; changed++; }
  }
  console.log(`[optimize-option-images] ${changed} of ${jobs.length} files shrunk, saved ${(saved / 1024).toFixed(0)} KB`);
})();

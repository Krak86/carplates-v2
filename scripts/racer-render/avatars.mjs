// Converts raw Fooocus portraits into the racer lobby avatars.
//
//   node scripts/racer-render/avatars.mjs <srcDir> [--skip 10,22,...] [--count 48]
//
// Files in <srcDir> (png/webp/jpg) are sorted by name; `--skip` drops 0-based indexes of that sorted list
// (weak shots), then the first `--count` remain. Each one gets a square crop biased to the top (the face
// sits in the upper half of these portraits) and is written as avatar-NN.webp (96 px) and avatar-NN-lg.webp (192 px)
// into apps/web/src/lib/racer/assets/avatars/. The raw files stay where they are (keep them outside the repo).
import { mkdirSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, '../../apps/web/src/lib/racer/assets/avatars');

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const srcDir = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
if (!srcDir) {
  console.error('usage: avatars.mjs <srcDir> [--skip 1,2,3] [--count 48]');
  process.exit(1);
}
const skip = new Set((flag('--skip') ?? '').split(',').filter(Boolean).map(Number));
const count = Number(flag('--count') ?? 48);

const files = readdirSync(srcDir)
  .filter((f) => /\.(png|webp|jpe?g)$/i.test(f))
  .sort()
  .filter((_, i) => !skip.has(i))
  .slice(0, count);

mkdirSync(outDir, { recursive: true });

const CROP = 768; // of a 1024 source: zoom in on the head and shoulders

for (const [i, file] of files.entries()) {
  const n = String(i + 1).padStart(2, '0');
  const meta = await sharp(join(srcDir, file)).metadata();
  const side = Math.min(CROP, meta.width, meta.height);
  const region = {
    left: Math.round((meta.width - side) / 2),
    top: 0,
    width: side,
    height: side,
  };
  for (const [suffix, size] of [
    ['', 96],
    ['-lg', 192],
  ]) {
    await sharp(join(srcDir, file))
      .extract(region)
      .resize(size, size)
      .webp({ quality: 80 })
      .toFile(join(outDir, `avatar-${n}${suffix}.webp`));
  }
}
console.log(`wrote ${files.length} avatars to ${outDir}`);

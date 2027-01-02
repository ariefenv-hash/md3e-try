import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const sumsPath = path.join(root, 'SHA256SUMS');
const lines = fs.readFileSync(sumsPath, 'utf8').trim().split('\n').filter(Boolean);

let ok = 0;
let fail = 0;
for (const line of lines) {
  const m = line.match(/^([0-9a-f]{64})  (.+)$/);
  if (!m) { console.error('BAD LINE:', line); fail++; continue; }
  const [, expected, rel] = m;
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) { console.error('MISSING:', rel); fail++; continue; }
  const actual = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');
  if (actual !== expected) { console.error('MISMATCH:', rel, actual, '!=', expected); fail++; }
  else ok++;
}

// Cross-check ShadeColors r1/r2 known SHAs
const checks = [
  ['sources/a17_r1/ShadeColors.kt', 'b75ddf9a37ea5734bbd816015765cf79d0e65f40e68725da38f8ce5a2e82ec0e'],
  ['sources/a17_r2/ShadeColors.kt', '7a077ace55f1d1eff24d7222bbe68226446bc5c4209f49ecb30f60cf14cb5f7a'],
  ['sources/a17_r1/BlurUtils.kt', '2dad6fd51abc37b51883c8b7974483ea19d8098da56d5b496c9f0d0b8398ef03'],
  ['sources/a17_r2/BlurUtils.kt', 'fbe0955b0a4031bb2d14d7b8af1f0db42e21a3b6878f2b12946497b065fa5b43'],
];
for (const [rel, expected] of checks) {
  const actual = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, rel))).digest('hex');
  if (actual !== expected) { console.error('ANCHOR MISMATCH:', rel); fail++; }
  else ok++;
}

// Ensure key report facts exist
const rep = fs.readFileSync(path.join(root, 'REPORT_A17_SHADE_AND_LIQUID_GLASS.md'), 'utf8');
for (const needle of ['72b2aa59', '5f7d9f17', '97f83e21', 'saturate(1.8)', '34dp', 'CASDFGlassHighlightEffect', 'vibrantColorMatrix', 'DeviceOrientationEvent', 'Total Internal Reflection']) {
  if (!rep.includes(needle)) { console.error('REPORT MISSING:', needle); fail++; }
  else ok++;
}

console.log(`verify-supplement: ${ok} passed, ${fail} failed (${lines.length} SHA256SUMS entries)`);
process.exit(fail ? 1 : 0);

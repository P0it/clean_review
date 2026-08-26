import sharp from 'sharp';
import { writeFileSync } from 'node:fs';

const S = 'C:/Users/Snet/AppData/Local/Temp/claude/C--Users-Snet-orca-clean-review/d93b5592-e02e-48f1-b317-d4f8de1d2589/scratchpad/';

const BASE = ['#7fbeff', '#9cd0ff', '#bfe4ff', '#d9f1ff'];

function hex2rgb(h) {
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
}
function rgb2hex([r, g, b]) {
  return '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
}
// 채도만 줄이고 밝기는 유지한다.
function desat(hex, k) {
  const [r, g, b] = hex2rgb(hex);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return rgb2hex([lum + (r - lum) * k, lum + (g - lum) * k, lum + (b - lum) * k]);
}

const LEVELS = [
  { name: 'now',  k: 1.0 },
  { name: 'a',    k: 0.68 },
  { name: 'b',    k: 0.45 },
  { name: 'c',    k: 0.26 },
];

function tile(stops) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <defs>
    <linearGradient id="field" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${stops[0]}"/>
      <stop offset="0.38" stop-color="${stops[1]}"/>
      <stop offset="0.72" stop-color="${stops[2]}"/>
      <stop offset="1" stop-color="${stops[3]}"/>
    </linearGradient>
    <radialGradient id="bloom" cx="0.2" cy="0.12" r="0.72">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.6"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="sheen" x1="0" y1="0" x2="0.42" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.82"/>
      <stop offset="0.46" stop-color="#ffffff" stop-opacity="0.22"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="top" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.15"/>
      <stop offset="0.4" stop-color="#ffffff" stop-opacity="0.85"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0.25"/>
    </linearGradient>
    <clipPath id="tile"><rect x="0" y="0" width="100" height="100" rx="24" ry="24"/></clipPath>
  </defs>
  <g clip-path="url(#tile)">
    <rect width="100" height="100" fill="url(#field)"/>
    <rect width="100" height="100" fill="url(#bloom)"/>
    <rect width="100" height="100" fill="url(#sheen)" opacity="0.55"/>
    <rect x="10" y="1.4" width="80" height="1.4" rx="0.7" fill="url(#top)"/>
  </g>
</svg>`;
}

const out = [];
const report = [];
for (const [i, lv] of LEVELS.entries()) {
  const stops = BASE.map((h) => desat(h, lv.k));
  report.push(`${lv.name.padEnd(4)} k=${lv.k}  ${stops.join(' ')}`);
  const svg = tile(stops);
  writeFileSync(S + 'tint-' + lv.name + '.svg', svg);
  out.push({ input: await sharp(Buffer.from(svg)).resize(140, 140).png().toBuffer(), top: 22, left: 20 + i * 158 });
  // 16px 도 같이
  out.push({ input: await sharp(Buffer.from(svg)).resize(16, 16).png().toBuffer(), top: 176, left: 82 + i * 158 });
}

await sharp({ create: { width: 20 + 158 * LEVELS.length, height: 206, channels: 4, background: '#ffffff' } })
  .composite(out).png().toFile(S + 'tints.png');

console.log(report.join('\n'));

// design/logo.svg 하나에서 파비콘·앱아이콘·OG 이미지를 전부 굽는다.
// 색이나 모서리를 바꿀 일이 생기면 원본 SVG 만 고치고 `npm run icons` 를 다시 돌린다.
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const at = (p) => resolve(ROOT, p);

const mark = readFileSync(at('design/logo.svg'), 'utf8');
// iOS 는 자체 마스크를 씌우므로 애플 아이콘만 모서리를 깎지 않는다.
const squared = mark.replace('rx="24" ry="24"', 'rx="0" ry="0"');

const FONT = 'Pretendard Variable, Pretendard, Wanted Sans, Malgun Gothic, sans-serif';

async function png(svg, size, out) {
  mkdirSync(dirname(at(out)), { recursive: true });
  await sharp(Buffer.from(svg)).resize(size, size).png({ compressionLevel: 9 }).toFile(at(out));
  console.log(`${String(size).padStart(3)}px  ${out}`);
}

function copy(out) {
  writeFileSync(at(out), mark);
  console.log(`  svg  ${out}`);
}

async function og() {
  const grad = mark
    .slice(mark.indexOf('<defs>') + 6, mark.indexOf('</defs>'))
    .replace('<clipPath id="tile"><rect x="0" y="0" width="100" height="100" rx="24" ry="24"/></clipPath>', '');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    ${grad}
    <radialGradient id="bgA" cx="0.12" cy="0" r="0.8">
      <stop offset="0" stop-color="#78b4ff" stop-opacity="0.34"/><stop offset="1" stop-color="#78b4ff" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="bgB" cx="0.9" cy="1" r="0.8">
      <stop offset="0" stop-color="#8fd4ff" stop-opacity="0.3"/><stop offset="1" stop-color="#8fd4ff" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="ogTile"><rect x="140" y="214" width="150" height="150" rx="36" ry="36"/></clipPath>
  </defs>
  <rect width="1200" height="630" fill="#f7f9fe"/>
  <rect width="1200" height="630" fill="url(#bgA)"/>
  <rect width="1200" height="630" fill="url(#bgB)"/>
  <g clip-path="url(#ogTile)">
    <rect x="140" y="214" width="150" height="150" fill="url(#field)"/>
    <rect x="140" y="214" width="150" height="150" fill="url(#bloom)"/>
    <rect x="140" y="214" width="150" height="150" fill="url(#sheen)" opacity="0.55"/>
    <rect x="155" y="216" width="120" height="2" rx="1" fill="url(#top)"/>
  </g>
  <text x="326" y="337" font-family="${FONT}" font-size="120" font-weight="800" letter-spacing="-5.4" fill="#17171a">클린리뷰</text>
  <text x="144" y="432" font-family="${FONT}" font-size="34" font-weight="400" letter-spacing="-1" fill="#4a5570">네이버 블로그 검색 결과에서 협찬글을 가려냅니다</text>
</svg>`;

  await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(at('web/app/opengraph-image.png'));
  console.log('       web/app/opengraph-image.png');
}

await png(mark, 32, 'web/app/icon.png');
await png(squared, 180, 'web/app/apple-icon.png');
await png(mark, 16, 'public/icons/icon16.png');
await png(mark, 48, 'public/icons/icon48.png');
await png(mark, 128, 'public/icons/icon128.png');
copy('web/app/icon.svg');
copy('public/icons/logo.svg');
copy('public/icons/logo-small.svg');
await og();

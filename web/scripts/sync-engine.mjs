// 판정 엔진을 web/engine/ 으로 복제한다.
//
// 정본은 언제나 ../src 다. 여기 있는 건 배포 산출물이라 손으로 고치면 안 된다.
// Vercel 은 프로젝트 루트(web/) 바깥을 올려 주지 않아서, 빌드 전에 끌어와야 한다.
// 드리프트는 tests/engine-sync.test.ts 가 막는다.
import { cpSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
const dest = resolve(here, '../engine');

// core 가 '../shared/config' 와 '../../data/*' 를 상대경로로 부르므로 구조를 그대로 옮긴다.
const PARTS = [
  ['src/core', 'core'],
  ['src/data', 'data'],
  ['src/shared/config.ts', 'shared/config.ts'],
  ['src/shared/extract.ts', 'shared/extract.ts'],
];

// 배포 환경에는 ../src 가 없다. 그때는 이미 복제된 engine/ 을 그대로 쓴다.
if (!existsSync(resolve(repo, 'src/core'))) {
  console.log('원본(../src)이 없어 동기화를 건너뜁니다 — 복제본을 그대로 사용합니다.');
  process.exit(0);
}

rmSync(dest, { recursive: true, force: true });
mkdirSync(resolve(dest, 'shared'), { recursive: true });

for (const [from, to] of PARTS) {
  const src = resolve(repo, from);
  if (!existsSync(src)) throw new Error(`엔진 원본이 없습니다: ${from}`);
  cpSync(src, resolve(dest, to), { recursive: true });
}

console.log(`엔진 동기화 완료 → web/engine (${PARTS.length}개 경로)`);

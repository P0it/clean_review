// web/engine 은 src 에서 복제한 배포 산출물이다. 정본과 어긋나면 실패한다.
// 고치는 법: web 에서 `npm run sync-engine` 후 커밋.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const repo = resolve(__dirname, '..');
const PAIRS: [string, string][] = [
  ['src/core', 'web/engine/core'],
  ['src/data', 'web/engine/data'],
  ['src/shared/config.ts', 'web/engine/shared/config.ts'],
  ['src/shared/extract.ts', 'web/engine/shared/extract.ts'],
];

function filesOf(root: string): string[] {
  const abs = join(repo, root);
  if (!existsSync(abs)) return [];
  if (statSync(abs).isFile()) return [''];
  const out: string[] = [];
  const walk = (rel: string) => {
    for (const e of readdirSync(join(abs, rel), { withFileTypes: true })) {
      const next = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(next);
      else out.push(next);
    }
  };
  walk('');
  return out.sort();
}

describe('web/engine 이 src 와 같은지', () => {
  for (const [from, to] of PAIRS) {
    it(`${from} → ${to}`, () => {
      const a = filesOf(from);
      const b = filesOf(to);
      expect(b, `${to} 가 없거나 파일 구성이 다릅니다`).toEqual(a);
      for (const f of a) {
        const p1 = f ? join(repo, from, f) : join(repo, from);
        const p2 = f ? join(repo, to, f) : join(repo, to);
        expect(readFileSync(p2, 'utf-8'), `${f || from} 내용이 다릅니다`).toBe(
          readFileSync(p1, 'utf-8'),
        );
      }
    });
  }
});

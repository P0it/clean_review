// 실제 네이버 검색 결과 표본에 대한 회귀 테스트.
// 인조 픽스처(posts.ts)가 로직의 의도를 지킨다면, 이 파일은 현실에서 실제로 먹히는지를 지킨다.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runPipeline } from '../src/core/pipeline';
import { mergeAll } from '../src/core/category';

interface CorpusPost {
  logNo: string;
  query: string;
  /** 배너 도메인이나 명시 표기가 실제로 확인된 글 — GREEN 이 나오면 안 된다. */
  expectFlagged: boolean;
  why: string;
  text: string;
  resourceUrls: string[];
  tags: string[];
}

const corpus = JSON.parse(
  readFileSync(resolve(__dirname, 'fixtures/corpus.json'), 'utf-8'),
) as { sourceStats: { collected: number; flagged: number; flaggedRatio: number }; posts: CorpusPost[] };

const category = mergeAll();
const grade = (p: CorpusPost) =>
  runPipeline(
    { logNo: p.logNo, text: p.text, resourceUrls: p.resourceUrls, tags: p.tags, category },
    { sensitivity: 'standard' },
  );

describe('실제 표본 — 협찬이 확인된 글은 GREEN 이 될 수 없다', () => {
  for (const p of corpus.posts.filter((x) => x.expectFlagged)) {
    it(`${p.logNo} (${p.why})`, () => {
      expect(grade(p).grade).not.toBe('GREEN');
    });
  }
});

describe('실제 표본 — 전체 분포', () => {
  it('걸러지는 비율이 무너지지 않는다', () => {
    const tally = { GREEN: 0, YELLOW: 0, RED: 0 };
    for (const p of corpus.posts) tally[grade(p).grade]++;
    const flagged = tally.YELLOW + tally.RED;
    const ratio = flagged / corpus.posts.length;
    console.log(
      `표본 ${corpus.posts.length}건 — GREEN ${tally.GREEN} · YELLOW ${tally.YELLOW} · RED ${tally.RED} ` +
        `(걸러짐 ${(ratio * 100).toFixed(1)}%)`,
    );
    // 층화 추출이라 원본 비율(33.7%)보다 높다. 탐지가 깨지면 이 아래로 떨어진다.
    expect(ratio).toBeGreaterThan(0.5);
  });
});

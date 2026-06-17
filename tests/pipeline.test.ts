import { describe, it, expect } from 'vitest';
import { runPipeline } from '../src/core/pipeline';
import { getCategory } from '../src/core/category';
import { FIXTURES } from './fixtures/posts';

const restaurant = getCategory('restaurant');

describe('pipeline — 등급 회귀 (정밀도 우선)', () => {
  for (const fx of FIXTURES) {
    it(`${fx.logNo} (${fx.label}) → ${fx.expectedGrade}`, () => {
      const result = runPipeline(
        { logNo: fx.logNo, text: fx.text, category: restaurant },
        { sensitivity: 'standard' },
      );
      expect(result.grade).toBe(fx.expectedGrade);
    });
  }
});

describe('hardFlag — 명시 표기/플랫폼명은 거의 확정 RED', () => {
  it('원고료 표기 → hardFlag, RED', () => {
    const r = runPipeline({ logNo: 'x', text: '소정의 원고료를 받아 작성했습니다.' });
    expect(r.stageResults.stage1.hardFlag).toBe(true);
    expect(r.grade).toBe('RED');
  });

  it('zero-width 회피 표기도 탐지', () => {
    // "체험단" 사이에 zero-width space 삽입
    const r = runPipeline({ logNo: 'x', text: '이 글은 체​험​단 활동으로 작성되었습니다.' });
    expect(r.stageResults.stage1.hardFlag).toBe(true);
  });

  it('"서비스를 무상 제공받았" 명시 표기 → hardFlag, RED', () => {
    const r = runPipeline({
      logNo: 'x',
      text: '본 포스팅은 네이버 클립 제작을 위해 서비스를 무상 제공받았으며, 주관적인 견해로 작성되었습니다.',
    });
    expect(r.stageResults.stage1.hardFlag).toBe(true);
    expect(r.grade).toBe('RED');
  });

  it('협찬 표기가 이미지여도 플랫폼 도메인 출처면 탐지 (RED)', () => {
    const r = runPipeline({
      logNo: 'x',
      text: '오늘은 희가덕 손만두 다녀왔어요. 만두가 쫄깃하고 좋았습니다.', // 텍스트엔 협찬 표기 없음
      resourceUrls: ['https://dinnerqueen.net/reviews/image/1278716_footer.jpg'],
    });
    expect(r.stageResults.stage1.hardFlag).toBe(true);
    expect(r.evidence.some((e) => e.type === 'PLATFORM_DOMAIN')).toBe(true);
    expect(r.grade).toBe('RED');
  });

  it('네이버 이미지 프록시로 감싼 플랫폼 도메인도 탐지', () => {
    const r = runPipeline({
      logNo: 'x',
      text: '맛있게 먹었어요.',
      resourceUrls: [
        'https://search.pstatic.net/common/?src=https%3A%2F%2Freviewnote.cloud%2Fgongjeong%2Fv1%2Fimage.webp',
      ],
    });
    expect(r.stageResults.stage1.hardFlag).toBe(true);
    expect(r.grade).toBe('RED');
  });

  it('#협찬 태그(본문 밖)면 hardFlag, RED', () => {
    const r = runPipeline({
      logNo: 'x',
      text: '연탄 직화로 구운 곱창 맛있었어요. 무료 아이스크림까지!', // 본문엔 협찬 표기 없음
      tags: ['건대맛집', '협찬', '곱창'],
    });
    expect(r.stageResults.stage1.hardFlag).toBe(true);
    expect(r.grade).toBe('RED');
  });
});

describe('flooding index — 긍정 도배 감지', () => {
  it('긍정만 가득하면 floodingIndex 상승', () => {
    const r = runPipeline({
      logNo: 'x',
      text: '최고 최고 너무 맛있고 완전 훌륭하고 정말 만족 강추 인생맛집',
    });
    expect(r.stageResults.stage3.floodingIndex).toBeGreaterThan(0.1);
  });
});

describe('clean post — 솔직 리뷰는 GREEN 유지', () => {
  it('단점+구체성 있는 내돈내산 → GREEN', () => {
    const r = runPipeline(
      {
        logNo: 'x',
        text: '12,000원 주고 먹었는데 웨이팅 30분에 주차가 불편한 점은 아쉬웠어요. 그래도 맛은 괜찮았습니다.',
        category: restaurant,
      },
      { sensitivity: 'standard' },
    );
    expect(r.grade).toBe('GREEN');
  });
});

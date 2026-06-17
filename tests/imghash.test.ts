import { describe, it, expect } from 'vitest';
import { hammingDistance, runStage2a } from '../src/core/stages/stage2a-imghash';

describe('hammingDistance (64bit hex)', () => {
  it('동일 해시는 거리 0', () => {
    expect(hammingDistance('ffc3a59999a5c3ff', 'ffc3a59999a5c3ff')).toBe(0);
  });

  it('1비트 차이는 거리 1', () => {
    // 마지막 nibble f(1111) → e(1110): 1비트 차이
    expect(hammingDistance('ffc3a59999a5c3ff', 'ffc3a59999a5c3fe')).toBe(1);
  });

  it('형식 불량(길이 불일치)은 최대 거리 64', () => {
    expect(hammingDistance('abc', 'ffc3a59999a5c3ff')).toBe(64);
  });
});

describe('runStage2a — 배너 DB 퍼지 매칭', () => {
  it('임계 이내면 hashHit', () => {
    // banner DB 의 'ffc3a59999a5c3ff' 에서 4비트 변형 → 임계 6 이내
    const variant = 'ffc3a59999a5c3f0'; // 마지막 nibble f→0: 4비트
    const r = runStage2a([variant], 6);
    expect(r.hashHit).toBe(true);
    expect(r.hits[0].type).toBe('BANNER_HASH');
  });

  it('임계 초과면 미적중', () => {
    const r = runStage2a(['0000000000000000'], 6);
    expect(r.hashHit).toBe(false);
  });

  it('해시 없으면 미적중', () => {
    expect(runStage2a([], 6).hashHit).toBe(false);
  });
});

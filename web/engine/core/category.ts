// 카테고리 JSON 로더/머지 (PRD 5.1). 코드 수정 없이 JSON 추가로 확장.
import type { CategoryConfig } from './types';
import restaurant from '../data/categories/restaurant.json';
import tech from '../data/categories/tech.json';

const ALL: Record<string, CategoryConfig> = {
  restaurant: restaurant as CategoryConfig,
  tech: tech as CategoryConfig,
};

export function listCategories(): CategoryConfig[] {
  return Object.values(ALL);
}

export function getCategory(id: string): CategoryConfig | null {
  return ALL[id] ?? null;
}

/**
 * 활성 카테고리들을 하나로 머지 (플랫폼/키워드 합집합, 가중치는 최대값 채택).
 * 파이프라인은 단일 category 를 받으므로 여러 개 켜진 경우 머지해서 넘긴다.
 */
/** 전체 카테고리 머지 (PRD: 카테고리는 기본 전체 포함). */
export function mergeAll(): CategoryConfig | null {
  return mergeEnabled(listCategories().map((c) => c.id));
}

export function mergeEnabled(enabledIds: string[]): CategoryConfig | null {
  const enabled = enabledIds.map((id) => ALL[id]).filter(Boolean) as CategoryConfig[];
  if (enabled.length === 0) return null;
  if (enabled.length === 1) return enabled[0];
  return {
    id: 'merged',
    label: enabled.map((c) => c.label).join('+'),
    enabledByDefault: true,
    platforms: [...new Set(enabled.flatMap((c) => c.platforms))],
    honestyKeywords: [...new Set(enabled.flatMap((c) => c.honestyKeywords))],
    hypeKeywords: [...new Set(enabled.flatMap((c) => c.hypeKeywords))],
    weights: {
      honestyBonus: Math.max(...enabled.map((c) => c.weights.honestyBonus)),
      hypePenalty: Math.max(...enabled.map((c) => c.weights.hypePenalty)),
    },
  };
}

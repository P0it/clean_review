// 모든 임계값·가중치는 여기서만 정의 (PRD: 하드코딩 금지).
// 민감도 프로필(표준/엄격)로 분리하고, 추후 원격 설정으로 덮어쓸 수 있도록 한다.

export type SensitivityProfile = 'standard' | 'strict';
export type DisplayMode = 'BADGE' | 'BLUR' | 'HIDE';
export type Grade = 'GREEN' | 'YELLOW' | 'RED';

export interface ScoringWeights {
  // 감점/가점 (PRD scorer 의사코드)
  hardFlagPenalty: number; // 텍스트 플랫폼명/명시 표기
  softHitPenalty: number; // 약한 단서 1건당
  bannerHashPenalty: number; // 알려진 배너/스티커 해시 적중 (강)
  ocrBannerPenalty: number; // OCR 표기 (중) — Phase 1
  honestyBonus: number; // (criticality + specificity) * w
  balanceBonus: number; // balance * w
  promoPenalty: number; // promo * w
  floodWeight: number; // floodingIndex * w
  // 등급 임계값
  greenThreshold: number; // score >= → GREEN
  yellowThreshold: number; // score >= → YELLOW, 미만 → RED
  // Stage3 도배 지수 임계
  floodThreshold: number;
}

export interface AppConfig {
  enabled: boolean; // 확장 전체 ON/OFF
  displayMode: DisplayMode; // 사용자가 만지는 유일한 핵심 설정
  // ── 아래는 합리적 기본값으로 고정(팝업 비노출). 추후 고급설정/원격설정으로만 변경 ──
  sensitivity: SensitivityProfile;
  applyFrom: Grade; // 어느 등급부터 노출옵션(블러/숨김) 적용
  imageHashEnabled: boolean; // 항상 ON (연산 거의 0)
  ocrEnabled: boolean; // 정밀 OCR (Phase 1)
  hammingThreshold: number; // 이미지 해시 퍼지 매칭 임계 (≤6)
}

export const SCORING_PROFILES: Record<SensitivityProfile, ScoringWeights> = {
  standard: {
    hardFlagPenalty: 70,
    softHitPenalty: 10,
    bannerHashPenalty: 70,
    ocrBannerPenalty: 45,
    honestyBonus: 12,
    balanceBonus: 15,
    promoPenalty: 25,
    floodWeight: 40,
    greenThreshold: 70,
    yellowThreshold: 40,
    floodThreshold: 0.12,
  },
  // 엄격: 약한 단서에도 더 민감, GREEN 문턱 상향 → 애매한 글을 YELLOW 로 더 잘 밀어냄
  strict: {
    hardFlagPenalty: 75,
    softHitPenalty: 14,
    bannerHashPenalty: 75,
    ocrBannerPenalty: 50,
    honestyBonus: 10,
    balanceBonus: 12,
    promoPenalty: 30,
    floodWeight: 48,
    greenThreshold: 78,
    yellowThreshold: 48,
    floodThreshold: 0.1,
  },
};

export const DEFAULT_CONFIG: AppConfig = {
  enabled: true,
  displayMode: 'BADGE',
  sensitivity: 'standard',
  applyFrom: 'RED',
  imageHashEnabled: true,
  ocrEnabled: false,
  hammingThreshold: 6,
};

// 선제 분석(Prefetch) 가드 — 크롤러化 방지 (PRD 2.6-4). 코드 레벨 강제.
export const PREFETCH_GUARDS = {
  rootMargin: '200px', // 뷰포트 한정: 곧 보일 항목만
  maxConcurrent: 3, // 동시성 제한 (3~4)
  minIntervalMs: 800, // 요청 간 최소 간격 (스로틀)
  jitterMs: 600, // 랜덤 지터 상한
  cacheTtlMs: 1000 * 60 * 60 * 6, // logNo 결과 캐시 TTL (6시간)
  maxImagesPerPost: 3, // 후보 이미지 장수 제한
} as const;

export const STORAGE_KEYS = {
  config: 'clr:config',
  resultCachePrefix: 'clr:result:',
} as const;

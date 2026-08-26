// 클린리뷰 핵심 데이터 스키마 (PRD 3장). core/ 는 DOM·chrome.* 비의존 순수 타입/로직.

export type Grade = 'GREEN' | 'YELLOW' | 'RED';

/** 근거 종류. 단정하지 않기 위해 사용자에게 노출되는 핵심 정보. */
export type EvidenceType =
  | 'NAVER_AD' // 네이버가 직접 표기한 유료 검색/플레이스 광고 (확정)
  | 'PLATFORM_NAME' // 체험단 플랫폼명 적중 (텍스트)
  | 'PLATFORM_DOMAIN' // 협찬 배너/링크가 체험단 플랫폼 도메인 적중 (강) — 이미지 표기 우회
  | 'DISCLOSURE_PHRASE' // 공정위 필수 표기 문구 적중
  | 'BANNER_HASH' // 알려진 협찬 배너/스티커 이미지 해시 적중 (강)
  | 'OCR_BANNER' // OCR 로 읽은 배너 표기 (중) — Phase 1
  | 'HYPE_FLOOD' // 긍정어 도배 정황
  | 'HONESTY' // 비판/균형 신호 (가점 근거)
  | 'SPECIFICITY' // 구체성 단서 (가점 근거)
  | 'PROMO'; // 광고성 상투구/CTA

export interface Evidence {
  stage: 1 | 2 | 3;
  type: EvidenceType;
  /** 진단용 전체 문장. 로그·디버깅에 쓴다. */
  detail: string;
  /**
   * 사용자에게 크게 보여줄 한 조각 — 플랫폼명, 걸린 표기, 태그 등.
   * 도메인이나 지수 같은 내부 값이 아니라 사람이 알아보는 이름을 담는다.
   */
  subject?: string;
  /**
   * 약한 단서. 혼자서는 판정을 못 내리는 낱말('협찬', '체험단' 같은)이라
   * 근거로 보여 주면 안 된다. "협찬 아니고 내돈내산입니다" 에도 걸린다.
   */
  soft?: boolean;
}

export interface Stage1Result {
  matched: boolean;
  hardFlag: boolean; // 플랫폼명/명시 표기 적중 → 거의 확정 RED
  softHits: number; // 약한 단서 수
  hits: Evidence[];
}

export interface Stage2aResult {
  hashHit: boolean; // 알려진 배너/스티커 해시 적중
  hits: Evidence[];
}

export interface Stage3Result {
  criticality: number; // 단점·아쉬움 언급 정도 (0~1)
  balance: number; // 장단점 균형 (0~1)
  specificity: number; // 실사용 디테일 구체성 (0~1)
  promo: number; // 광고성 (0~1+)
  floodingIndex: number; // 긍정어 도배 지수
  hits: Evidence[];
}

export interface StageResults {
  stage1: Stage1Result;
  stage2a: Stage2aResult;
  stage3: Stage3Result;
}

export interface AnalysisResult {
  logNo: string;
  score: number; // 0~100 내돈내산 신뢰도
  grade: Grade; // 🟢추정 🟡보류 🔴광고추정
  evidence: Evidence[];
  stageResults: StageResults;
  ocrPending: boolean; // OCR 보강 진행중 여부 (Phase 1)
  /** 개발용 진단 — 본문 추출 검증 (안정화 후 제거). */
  debug?: { textLen: number; tail: string; extUrls?: string[]; tags?: string[] };
}

/** 파이프라인 입력. 추출 레이어(content/offscreen)가 채워서 core 에 넘긴다. */
export interface PostInput {
  logNo: string;
  /** 본문 텍스트 (정규화 전 원문). */
  text: string;
  /** 후보 이미지의 dHash(64bit) 목록. 추출 레이어가 OffscreenCanvas 로 계산. */
  imageHashes?: string[];
  /** 본문 내 이미지 src·링크 href 목록. 협찬 플랫폼 도메인 매칭용(이미지 표기 우회). */
  resourceUrls?: string[];
  /** 블로그 해시태그 목록(#협찬 등). 태그 영역은 본문 밖이라 별도 수집. 자기-공시 강신호. */
  tags?: string[];
  /** 활성 카테고리 머지 결과 (런타임 머지된 사전 보강). */
  category?: CategoryConfig | null;
}

export interface CategoryConfig {
  id: string;
  label: string;
  enabledByDefault: boolean;
  platforms: string[];
  honestyKeywords: string[];
  hypeKeywords: string[];
  weights: { honestyBonus: number; hypePenalty: number };
}

/** 감성 사전: 표제어 → 극성(부호 포함 강도). */
export type SentimentLexicon = Record<string, number>;

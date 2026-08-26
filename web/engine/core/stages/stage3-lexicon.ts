// Stage 3 — 정교한 사전 기반 가중치 스코어링 (LLM 대체). 순수 함수.
// MVP: 부정어/강조어는 경량 인라인 처리(부분일치 + 어절경계 휴리스틱).
// Phase 2 에서 nlp/negation·intensifier 로 정식 분리 예정.
import type { Stage3Result, Evidence, CategoryConfig } from '../types';
import { normalizeText, tokenize } from '../nlp/normalize';
import sentimentData from '../../data/lexicon/sentiment.json';
import honestyData from '../../data/lexicon/honesty-markers.json';
import hypeData from '../../data/lexicon/hype-markers.json';
import boilerplateData from '../../data/lexicon/boilerplate.json';
import specData from '../../data/lexicon/specificity.json';

const SENTIMENT: Record<string, number> = sentimentData as Record<string, number>;
const HONESTY = honestyData.markers;
const HYPE = hypeData.markers;
const BOILERPLATE = boilerplateData.markers;
const SPEC_PATTERNS = specData.patterns.map((p) => ({
  label: p.label,
  re: new RegExp(p.source, 'g'),
  weight: p.weight,
}));

const NEGATIONS = ['안', '못', '없', '지 않', '지는 않', '진 않'];
const INTENSIFIERS = ['너무', '진짜', '완전', '엄청', '개', '정말', '되게'];

/** 정규화 0~1 압축 (PRD norm). 작은 양수 입력을 부드럽게 0~1 로. */
function norm(x: number, scale = 1): number {
  if (x <= 0) return 0;
  return 1 - Math.exp(-x / scale);
}

/** 감성어 매칭 위치 주변에 부정어가 있으면 극성 반전, 강조어가 있으면 강도 ×1.5. */
function evalSentiment(tokens: string[]): { pos: number; neg: number } {
  let pos = 0;
  let neg = 0;
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    for (const [lemma, polarity] of Object.entries(SENTIMENT)) {
      if (!tok.includes(lemma)) continue;
      let value = polarity;
      // 부정어 창: 해당 어절 자체 + 앞 2어절
      const window = [tokens[i - 2], tokens[i - 1], tok].filter(Boolean).join(' ');
      if (NEGATIONS.some((n) => window.includes(n))) value = -value;
      // 강조어: 앞 1어절
      const prev = tokens[i - 1] ?? '';
      if (INTENSIFIERS.some((s) => prev.includes(s) || tok.startsWith(s))) value *= 1.5;
      if (value >= 0) pos += value;
      else neg += -value;
      break; // 한 어절은 한 번만 집계
    }
  }
  return { pos, neg };
}

function countMarkers(
  text: string,
  markers: { term: string; weight: number }[],
): { sum: number; matched: { term: string; weight: number }[] } {
  let sum = 0;
  const matched: { term: string; weight: number }[] = [];
  for (const m of markers) {
    if (text.includes(m.term)) {
      sum += m.weight;
      matched.push(m);
    }
  }
  return { sum, matched };
}

export function runStage3(rawText: string, category?: CategoryConfig | null): Stage3Result {
  const normalized = normalizeText(rawText);
  const tokens = tokenize(normalized);
  const len = Math.max(tokens.length, 1);
  const hits: Evidence[] = [];

  const { pos, neg } = evalSentiment(tokens);

  // honesty / hype / boilerplate 마커
  const honesty = countMarkers(normalized, HONESTY);
  const hype = countMarkers(normalized, HYPE);
  const boiler = countMarkers(normalized, BOILERPLATE);

  // 카테고리별 추가 키워드 머지 (가중 1)
  let catHonesty = 0;
  let catHype = 0;
  if (category) {
    for (const k of category.honestyKeywords) if (normalized.includes(k)) catHonesty += 1;
    for (const k of category.hypeKeywords) if (normalized.includes(k)) catHype += 1;
  }

  // specificity 정규식
  let specCount = 0;
  for (const p of SPEC_PATTERNS) {
    const m = normalized.match(p.re);
    if (m) specCount += m.length * p.weight;
  }

  // cta = boilerplate 의 강매성 일부로 통합 처리
  const honestyScore = honesty.sum + catHonesty * (category?.weights.honestyBonus ?? 1);
  const hypeScore = hype.sum + catHype * (category?.weights.hypePenalty ?? 1);

  // 서브 점수 (PRD 3-3)
  const criticality = norm(neg + honestyScore, 4);
  const balance = Math.min(pos, neg) / Math.max(pos, neg, 1);
  const specificity = norm(specCount / len, 0.02);
  const promo = norm(hypeScore / len, 0.02) + norm(boiler.sum / len, 0.02);

  // 긍정어 도배 지수 (PRD 3-4): 긍정 밀도 높고 부정 거의 0 → 급상승
  const positiveDensity = pos / len;
  const floodingIndex = positiveDensity * (1 / (1 + neg));

  // 근거 수집
  if (honesty.matched.length) {
    hits.push({
      stage: 3,
      type: 'HONESTY',
      detail: `솔직/균형 신호: ${honesty.matched.map((m) => m.term).slice(0, 3).join(', ')}`,
    });
  }
  if (specCount > 0) {
    hits.push({ stage: 3, type: 'SPECIFICITY', detail: `실사용 구체 정보(가격/시간/수치) 포함` });
  }
  if (hype.matched.length || boiler.matched.length) {
    const terms = [...hype.matched, ...boiler.matched].map((m) => m.term).slice(0, 3);
    hits.push({ stage: 3, type: 'PROMO', detail: `광고성 표현: ${terms.join(', ')}` });
  }

  return { criticality, balance, specificity, promo, floodingIndex, hits };
}

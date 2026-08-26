// 최종 신뢰도 점수 산정 (PRD scorer 의사코드). 순수 함수.
// 기본 100(내돈내산 가정)에서 감점/가점. 정밀도 우선: 애매하면 YELLOW.
import type { StageResults, Grade, Evidence } from './types';
import { SCORING_PROFILES, type SensitivityProfile, type ScoringWeights } from '../shared/config';

function clamp(x: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, x));
}

export function gradeFromScore(score: number, w: ScoringWeights): Grade {
  if (score >= w.greenThreshold) return 'GREEN';
  if (score >= w.yellowThreshold) return 'YELLOW';
  return 'RED';
}

export interface ScoreOutput {
  score: number;
  grade: Grade;
  evidence: Evidence[];
}

export function computeScore(
  stages: StageResults,
  sensitivity: SensitivityProfile = 'standard',
): ScoreOutput {
  const w = SCORING_PROFILES[sensitivity];
  const { stage1: s1, stage2a: s2a, stage3: s3 } = stages;
  const evidence: Evidence[] = [...s1.hits, ...s2a.hits, ...s3.hits];

  let score = 100;
  if (s1.hardFlag) score -= w.hardFlagPenalty; // 텍스트 명시 표기 = 거의 확정
  score -= s1.softHits * w.softHitPenalty;
  if (s2a.hashHit) score -= w.bannerHashPenalty; // 알려진 배너/스티커 = 거의 확정(강)

  score += (s3.criticality + s3.specificity) * w.honestyBonus; // 솔직함 가점
  score += s3.balance * w.balanceBonus; // 균형 가점
  score -= s3.promo * w.promoPenalty; // 광고성 감점

  if (s3.floodingIndex > w.floodThreshold) {
    score -= s3.floodingIndex * w.floodWeight; // 긍정어 도배 감점
    evidence.push({
      stage: 3,
      type: 'HYPE_FLOOD',
      detail: `긍정어 도배 정황 (도배지수 ${s3.floodingIndex.toFixed(2)})`,
      subject: '칭찬만 반복',
    });
  }

  score = clamp(Math.round(score), 0, 100);

  // 확정 신호(명시 표기·플랫폼명·플랫폼 도메인·배너 해시)가 있으면 솔직함·균형
  // 가점으로 등급이 완화되지 않게 막는다. 협찬글을 성의 있게 썼다고 해서 협찬이
  // 아닌 게 되지는 않는다. 이 뚜껑이 없으면 확정 건의 절반 이상이 YELLOW 로
  // 내려앉는다(실측 160건 중 94건).
  if (s1.hardFlag || s2a.hashHit) {
    score = Math.min(score, w.yellowThreshold - 1);
  }

  return { score, grade: gradeFromScore(score, w), evidence };
}

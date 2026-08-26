// 파이프라인 오케스트레이터 (PRD 3장). 순수 함수 — DOM·chrome.* 비의존.
// Stage 1 + 2a + 3 즉시 동기 실행. Stage 2b(OCR)는 Phase 1 — ocrPending 자리만 예약.
import type { AnalysisResult, PostInput, StageResults } from './types';
import { runStage1 } from './stages/stage1-keyword';
import { runStage2a } from './stages/stage2a-imghash';
import { runStage3 } from './stages/stage3-lexicon';
import { computeScore } from './scorer';
import type { SensitivityProfile } from '../shared/config';

export interface PipelineOptions {
  sensitivity?: SensitivityProfile;
  hammingThreshold?: number;
  imageHashEnabled?: boolean;
  /** OCR 옵트인 여부 (Phase 1). 켜져 있고 해시 미적중 이미지가 있으면 ocrPending=true. */
  ocrEnabled?: boolean;
}

export function runPipeline(input: PostInput, opts: PipelineOptions = {}): AnalysisResult {
  const {
    sensitivity = 'standard',
    hammingThreshold = 6,
    imageHashEnabled = true,
    ocrEnabled = false,
  } = opts;

  const category = input.category ?? null;

  const stage1 = runStage1(input.text, category, input.resourceUrls ?? [], input.tags ?? []);
  const stage2a = imageHashEnabled
    ? runStage2a(input.imageHashes ?? [], hammingThreshold)
    : { hashHit: false, hits: [] };
  const stage3 = runStage3(input.text, category);

  const stages: StageResults = { stage1, stage2a, stage3 };
  const { score, grade, evidence } = computeScore(stages, sensitivity);

  // 해시로 확정되지 않았고 OCR 옵트인이면 후속 OCR 보강 대상으로 표시 (Phase 1).
  const ocrPending = ocrEnabled && !stage2a.hashHit && (input.imageHashes?.length ?? 0) > 0;

  return {
    logNo: input.logNo,
    score,
    grade,
    evidence,
    stageResults: stages,
    ocrPending,
  };
}

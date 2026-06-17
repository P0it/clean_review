// 콘텐츠 스크립트 진입점 (PRD 2.3). all_frames:true → 프레임 컨텍스트 분기.
import { runPipeline } from '../core/pipeline';
import { mergeAll } from '../core/category';
import { waitForBody, extractFrom, getLogNoFromLocation, findBodyContainer } from './extractor';
import { applyDisplayMode, clearAllDecorations } from './injector';
import { collectResourceUrls, collectTags, externalUrls } from '../shared/extract';
import { getConfig, onConfigChanged } from '../shared/settings';
import { getCached, setCached } from '../shared/cache';
import { sendMessage } from '../shared/messaging';
import { startSerpObserver } from './observer';
import type { AnalysisResult, Grade } from '../core/types';
import type { DisplayMode } from '../shared/config';

const isInPostFrame = !!findBodyContainer();
const isTopFrame = window.top === window.self;
const isSearch = location.host.includes('search.naver.com');

async function analyzePostFrame(): Promise<void> {
  const container = await waitForBody();
  if (!container) return;
  const logNo = getLogNoFromLocation();

  let result = await getCached(logNo);
  if (!result) {
    const cfg = await getConfig();
    const post = extractFrom(container);
    // 이미지·태그는 문서 전체에서 수집(배너/태그가 본문 밖일 수 있음). 이미지 해시는 Tier3 미시딩 → 스킵.
    const resourceUrls = collectResourceUrls(document);
    const tags = collectTags(document);
    result = runPipeline(
      { logNo, text: post.text, imageHashes: [], resourceUrls, tags, category: mergeAll() },
      {
        sensitivity: cfg.sensitivity,
        hammingThreshold: cfg.hammingThreshold,
        imageHashEnabled: cfg.imageHashEnabled,
        ocrEnabled: cfg.ocrEnabled,
      },
    );
    console.log('[클린리뷰] post(frame)', logNo, {
      grade: result.grade,
      score: result.score,
      evidence: result.evidence.map((e) => e.detail),
      extUrls: externalUrls(resourceUrls),
      tags,
    });
    await setCached(result);
  }

  const cfg = await getConfig();
  // 본문 페이지에서는 이미 사용자가 글을 열어 읽기로 선택한 상태이므로, 본문 전체를
  // 블러/숨김 처리하지 않는다. 블러·숨김은 SERP 목록에서 '열기 전' 가리는 용도이고,
  // 본문 안에서는 항상 칩(BADGE)만 띄운다. (applyFrom 임계는 그대로 적용)
  if (cfg.enabled) decorate(container as HTMLElement, result, 'BADGE', cfg.applyFrom);
  void sendMessage({ type: 'ANALYSIS_DONE', result });

  // 설정 변경 시 재분석 없이 표시만 갱신 (PRD 2.5-3) + ON/OFF
  onConfigChanged((next) => {
    if (!next.enabled) {
      clearAllDecorations();
      return;
    }
    decorate(container as HTMLElement, result!, 'BADGE', next.applyFrom);
  });
}

function decorate(
  target: HTMLElement,
  result: AnalysisResult,
  displayMode: DisplayMode,
  applyFrom: Grade,
): void {
  applyDisplayMode(target, result, { config: { displayMode, applyFrom } });
}

// ── 진입 분기 ─────────────────────────────────────────────
if (isInPostFrame) {
  void analyzePostFrame();
} else if (isTopFrame && isSearch) {
  void startSerpObserver();
}

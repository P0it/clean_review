// offscreen 문서 (PRD 2.6-3): fetch(PostView) → DOMParser → core/pipeline.
// content script 는 CORS, service worker 는 DOMParser 부재 → 둘 다 가능한 유일 컨텍스트.
import { runPipeline } from '../core/pipeline';
import { mergeAll } from '../core/category';
import { dhashFromUrl } from '../shared/dhash';
import { collectResourceUrls, collectTags, externalUrls } from '../shared/extract';
import { PREFETCH_GUARDS } from '../shared/config';
import type { AppConfig } from '../shared/config';
import type { AnalysisResult } from '../core/types';

// Tier 3(배너 해시 DB) 미시딩 상태 — 이미지 fetch/디코드 비용만 크고 매칭 이득 0.
// DB 시딩 후 true 로 복원. (속도 위해 현재 스킵)
const IMAGE_HASH_ENABLED = false;

interface AnalyzeMsg {
  target: 'offscreen';
  type: 'OFFSCREEN_ANALYZE';
  logNo: string;
  blogId: string;
  config: AppConfig;
}

const BODY_SELECTORS = ['.se-main-container', '#postViewArea', '.post-view'];

function postViewUrl(blogId: string, logNo: string): string {
  return `https://blog.naver.com/PostView.naver?blogId=${encodeURIComponent(
    blogId,
  )}&logNo=${encodeURIComponent(logNo)}`;
}

function findBody(doc: Document): Element | null {
  for (const sel of BODY_SELECTORS) {
    const el = doc.querySelector(sel);
    if (el) return el;
  }
  return null;
}

/** 파싱된(비렌더) DOM 에서 후보 이미지 URL 선별. naturalWidth 없으므로 속성/위치 기반. */
function candidateImages(container: Element): string[] {
  const imgs = Array.from(container.querySelectorAll('img'));
  const total = imgs.length || 1;
  const scored = imgs.map((img, idx) => {
    const src = img.getAttribute('src') || img.getAttribute('data-lazy-src') || '';
    const w = Number(img.getAttribute('width')) || 0;
    const h = Number(img.getAttribute('height')) || 1;
    const ratio = w / h;
    let score = 0;
    if (w && ratio >= 2.5) score += 2; // 가로 배너
    if (img.closest('.se-sticker, .se-component-sticker')) score += 2;
    if (idx / total >= 0.5) score += 1; // 하단부
    return { src, score };
  });
  let picked = scored.filter((s) => s.src && s.score > 0);
  if (picked.length === 0) {
    // 점수 단서가 없으면 하단 이미지 일부라도 후보로 (협찬 배너는 보통 끝)
    picked = scored.filter((s) => s.src).slice(-PREFETCH_GUARDS.maxImagesPerPost);
  }
  return picked
    .sort((a, b) => b.score - a.score)
    .slice(0, PREFETCH_GUARDS.maxImagesPerPost)
    .map((s) => normalizeImgUrl(s.src));
}

function normalizeImgUrl(src: string): string {
  // 네이버 이미지 썸네일 파라미터 제거(원본에 가깝게) — best effort
  return src.startsWith('//') ? `https:${src}` : src;
}

async function analyze(msg: AnalyzeMsg): Promise<AnalysisResult | null> {
  const cfg = msg.config;
  try {
    const resp = await fetch(postViewUrl(msg.blogId, msg.logNo), { credentials: 'omit' });
    if (!resp.ok) return null;
    const html = await resp.text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const container = findBody(doc);
    if (!container) return null;

    const text = (container.textContent || '').replace(/\s+/g, ' ').trim();
    // 이미지·태그는 문서 전체에서 수집 (배너/태그가 본문 컨테이너 밖일 수 있음).
    const resourceUrls = collectResourceUrls(doc);
    const tags = collectTags(doc);
    const imageHashes =
      IMAGE_HASH_ENABLED && cfg.imageHashEnabled
        ? (await Promise.all(candidateImages(container).map((u) => dhashFromUrl(u)))).filter(
            (h): h is string => !!h,
          )
        : [];

    const result = runPipeline(
      {
        logNo: msg.logNo,
        text,
        imageHashes,
        resourceUrls,
        tags,
        category: mergeAll(),
      },
      {
        sensitivity: cfg.sensitivity,
        hammingThreshold: cfg.hammingThreshold,
        imageHashEnabled: cfg.imageHashEnabled,
        ocrEnabled: cfg.ocrEnabled,
      },
    );
    // 개발용 진단: 추출 성공 여부 + 외부 리소스 URL(협찬 배너 출처) + 태그
    result.debug = {
      textLen: text.length,
      tail: text.slice(-240),
      extUrls: externalUrls(resourceUrls),
      tags,
    };
    return result;
  } catch {
    return null;
  }
}

chrome.runtime.onMessage.addListener((msg: AnalyzeMsg, _sender, sendResponse) => {
  if (msg?.target !== 'offscreen' || msg.type !== 'OFFSCREEN_ANALYZE') return;
  void analyze(msg).then((result) => sendResponse(result));
  return true; // 비동기 응답
});

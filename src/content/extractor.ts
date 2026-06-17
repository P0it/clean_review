// DOM 스크래핑 (PRD 2.3). 본문/이미지/메타 추출 + 셀렉터 다중 폴백.
import { PREFETCH_GUARDS } from '../shared/config';

// 스마트에디터 ONE → 구버전 순으로 폴백
const BODY_SELECTORS = ['.se-main-container', '#postViewArea', '.post-view', '#viewTypeSelector'];

export interface ExtractedPost {
  text: string;
  imageUrls: string[];
  title: string;
}

/** 현재 문서가 블로그 본문 프레임인지. */
export function findBodyContainer(root: ParentNode = document): Element | null {
  for (const sel of BODY_SELECTORS) {
    const el = root.querySelector(sel);
    if (el) return el;
  }
  return null;
}

/**
 * 협찬 배너/스티커 후보 이미지 선별 (PRD 2-2):
 * - 본문 하단부 우선 + 가로 배너 비율(폭/높이 ≥ 2.5) + 스티커 컴포넌트
 * - 최대 N장 (config)
 */
export function selectCandidateImages(container: Element): string[] {
  const imgs = Array.from(container.querySelectorAll('img')) as HTMLImageElement[];
  if (imgs.length === 0) return [];

  const total = imgs.length;
  const scored = imgs.map((img, idx) => {
    const w = img.naturalWidth || img.width || 0;
    const h = img.naturalHeight || img.height || 1;
    const ratio = w / h;
    const isBanner = ratio >= 2.5;
    const isSticker = !!img.closest('.se-sticker, .se-component-sticker');
    const lowerHalf = idx / total >= 0.5; // 하단부
    let score = 0;
    if (isBanner) score += 2;
    if (isSticker) score += 2;
    if (lowerHalf) score += 1;
    return { src: img.currentSrc || img.src, score };
  });

  return scored
    .filter((s) => s.src && s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, PREFETCH_GUARDS.maxImagesPerPost)
    .map((s) => s.src);
}

/** 본문 컨테이너에서 텍스트/이미지/제목 추출. */
export function extractFrom(container: Element): ExtractedPost {
  const text = (container as HTMLElement).innerText || container.textContent || '';
  const title =
    document.querySelector('.se-title-text, .se-documentTitle, .pcol1 .htitle')?.textContent?.trim() ??
    document.title;
  return {
    text: text.trim(),
    imageUrls: selectCandidateImages(container),
    title,
  };
}

/** logNo 를 URL 또는 파라미터에서 파싱. */
export function getLogNoFromLocation(): string {
  const url = new URL(location.href);
  const param = url.searchParams.get('logNo');
  if (param) return param;
  // blog.naver.com/{id}/{logNo}
  const m = location.pathname.match(/\/([^/]+)\/(\d{6,})/);
  return m ? m[2] : location.pathname;
}

/**
 * 본문 컨테이너 등장을 MutationObserver 로 대기 (동적 로딩 대비).
 * 이미 있으면 즉시 resolve. timeout(ms) 후 null.
 */
export function waitForBody(timeout = 8000): Promise<Element | null> {
  const existing = findBodyContainer();
  if (existing) return Promise.resolve(existing);
  return new Promise((resolve) => {
    const obs = new MutationObserver(() => {
      const el = findBodyContainer();
      if (el) {
        obs.disconnect();
        resolve(el);
      }
    });
    obs.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(() => {
      obs.disconnect();
      resolve(findBodyContainer());
    }, timeout);
  });
}

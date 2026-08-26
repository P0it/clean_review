// 검색결과 UGC 카드 분석 (PRD 2.4). Mutation+Intersection 2중 옵저버 + 멱등성.
// 목적: 광고(플레이스·새오픈·파워컨텐츠)는 표시하지 않고, 사용자들이 올린 blog 글
//       (통합검색 '맛집 인기글' 섹션 + 블로그 탭 전체)만 골라 내돈내산/협찬을 분류한다.
import { PREFETCH_GUARDS } from '../shared/config';
import { getConfig, onConfigChanged } from '../shared/settings';
import { getCached } from '../shared/cache';
import { applyDisplayMode, clearAllDecorations, markPending, markInfo } from './injector';
import type { AnalysisResult } from '../core/types';
import type { Message } from '../shared/messaging';

interface ParsedLink {
  blogId: string;
  logNo: string;
}

function parseBlogLink(href: string): ParsedLink | null {
  try {
    const url = new URL(href, location.href);
    if (!url.host.includes('blog.naver.com')) return null;
    const qBlog = url.searchParams.get('blogId');
    const qLog = url.searchParams.get('logNo');
    if (qBlog && qLog) return { blogId: qBlog, logNo: qLog };
    const m = url.pathname.match(/\/([^/]+)\/(\d{6,})/);
    if (m) return { blogId: m[1], logNo: m[2] };
    return null;
  } catch {
    return null;
  }
}

// 새 네이버 SERP(sds-comps/fds)는 카드에 doc-id 가 없고, 통합검색·블로그 탭 모두
// fender UGC 카드 컴포넌트(data-template-id="ugcItem")로 글을 렌더한다. 이 카드를 직접 잡는다.
const CARD_SELECTOR = '[data-template-id="ugcItem"]';

/**
 * 카드가 '대놓고 광고'(파워컨텐츠)인지 판별 — 숨기지 않고 '광고'로 마킹한다.
 * - data-power-content-url 속성 보유 (파워컨텐츠 슬롯)
 * - "광고" 라벨 SVG(articleSourceJSX_adtag) 보유
 * - 실제 글 링크(blog/cafe) 없이 ader.naver.com 광고 링크뿐
 */
function isExplicitAd(card: HTMLElement): boolean {
  if (card.hasAttribute('data-power-content-url')) return true;
  if (card.querySelector('[data-heatmap-target="articleSourceJSX_adtag"]')) return true;
  const real = card.querySelector('a[href*="blog.naver.com"], a[href*="cafe.naver.com"]');
  const ader = card.querySelector('a[href*="ader.naver.com"]');
  return !real && !!ader;
}

/** '광고' 확정 결과 (RED). chipMeta 가 NAVER_AD → '광고' 라벨로 렌더. */
function makeAdResult(id: string): AnalysisResult {
  return {
    logNo: id,
    score: 0,
    grade: 'RED',
    evidence: [
      {
        stage: 1,
        type: 'NAVER_AD',
        detail: '네이버 광고 — 파워컨텐츠(광고 표시)',
        subject: '네이버 광고',
      },
    ],
    stageResults: {
      stage1: { matched: true, hardFlag: true, softHits: 0, hits: [] },
      stage2a: { hashHit: false, hits: [] },
      stage3: { criticality: 0, balance: 0, specificity: 0, promo: 0, floodingIndex: 0, hits: [] },
    },
    ocrPending: false,
  };
}

/** 카드 안에서 첫 네이버 blog 글 링크를 파싱. (cafe 글은 본문 분석 비대상 → null) */
function findPostLink(card: HTMLElement): ParsedLink | null {
  const anchors = card.querySelectorAll<HTMLAnchorElement>('a[href*="blog.naver.com"]');
  for (const a of anchors) {
    const parsed = parseBlogLink(a.href);
    if (parsed) return parsed;
  }
  return null;
}

/** 이미 이 카드(또는 조상/자손)가 처리됐으면 중복 → 스킵. */
function alreadyDone(card: HTMLElement): boolean {
  if (card.dataset.clrState) return true;
  const anc = card.parentElement?.closest('[data-clr-state]');
  if (anc) return true;
  if (card.querySelector('[data-clr-state]')) return true;
  return false;
}

function debounce<T extends (...a: never[]) => void>(fn: T, ms: number): T {
  let t: ReturnType<typeof setTimeout> | undefined;
  return ((...args: never[]) => {
    if (t) clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  }) as T;
}

const queue = new Map<string, HTMLElement>(); // logNo → blog card
const links = new Map<string, ParsedLink>();
const resultByLogNo = new Map<string, AnalysisResult>();
const cardByKey = new Map<string, HTMLElement>();
let displayConfig: { displayMode: 'BADGE' | 'BLUR' | 'HIDE'; applyFrom: 'GREEN' | 'YELLOW' | 'RED' } = {
  displayMode: 'BADGE',
  applyFrom: 'RED',
};
let enabled = true;
let adSeq = 0;
let io: IntersectionObserver | null = null;

export async function startSerpObserver(): Promise<void> {
  const cfg = await getConfig();
  displayConfig = { displayMode: cfg.displayMode, applyFrom: cfg.applyFrom };
  enabled = cfg.enabled;

  io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const el = e.target as HTMLElement;
        io!.unobserve(el);
        void analyzeBlogItem(el);
      }
    },
    { rootMargin: PREFETCH_GUARDS.rootMargin },
  );

  const mo = new MutationObserver(debounce(scan, 150));
  mo.observe(document.body, { childList: true, subtree: true });
  scan();

  chrome.runtime.onMessage.addListener((msg: Message) => {
    if (msg.type === 'PREFETCH_RESULT') {
      const el = queue.get(msg.logNo);
      if (!el) return;
      // 진단: 글당 등급·근거·추출본문 길이/끝부분 (본문을 실제로 읽고 있는지 확인)
      console.log('[클린리뷰] post', msg.logNo, {
        grade: msg.result?.grade,
        score: msg.result?.score,
        evidence: msg.result?.evidence.map((e) => e.detail),
        textLen: msg.result?.debug?.textLen,
        extUrls: msg.result?.debug?.extUrls,
        tags: msg.result?.debug?.tags,
        tail: msg.result?.debug?.tail,
        nullResult: msg.result === null,
      });
      el.dataset.clrState = 'done';
      if (msg.result && enabled) {
        resultByLogNo.set(msg.logNo, msg.result);
        applyDisplayMode(el, msg.result, { config: displayConfig });
      }
    }
  });

  onConfigChanged((next) => {
    displayConfig = { displayMode: next.displayMode, applyFrom: next.applyFrom };
    if (next.enabled !== enabled) {
      enabled = next.enabled;
      if (!enabled) {
        clearAllDecorations();
        queue.clear();
        cardByKey.clear();
        return;
      }
      scan(); // 다시 켜면 재스캔 (캐시로 즉시 복원)
      return;
    }
    // 표시 방식만 변경 → 재분석 없이 표시만 일괄 갱신
    for (const [key, el] of cardByKey) {
      const r = resultByLogNo.get(key);
      if (r) applyDisplayMode(el, r, { config: displayConfig });
    }
  });
}

// 페이지의 ugcItem 카드를 순회: 광고는 스킵, 사용자 blog 글은 즉시 '분석 중' 표시 후 뷰포트 진입 시 선제 분석.
function scan(): void {
  if (!enabled) return;

  const cards = document.querySelectorAll<HTMLElement>(CARD_SELECTOR);
  let ad = 0;
  let blog = 0;
  let skip = 0;
  let already = 0;
  cards.forEach((card) => {
    if (alreadyDone(card)) {
      already++;
      return;
    }

    // ① 대놓고 광고(파워컨텐츠) — 숨기지 않고 '광고'로 확정 마킹(블러/뱃지).
    if (isExplicitAd(card)) {
      ad++;
      card.dataset.clrState = 'done';
      const key = `ad-${adSeq++}`;
      const result = makeAdResult(key);
      resultByLogNo.set(key, result);
      cardByKey.set(key, card);
      applyDisplayMode(card, result, { config: displayConfig });
      return;
    }
    // ② blog 아닌 카드 — 카페글은 '분석 안 함' 중립 칩으로 출처 명시, 그 외는 조용히 스킵.
    const parsed = findPostLink(card);
    if (!parsed) {
      skip++;
      card.dataset.clrState = 'skip';
      if (card.querySelector('a[href*="cafe.naver.com"]')) markInfo(card, '카페글 · 분석 안 함');
      return;
    }

    blog++;
    card.dataset.clrState = 'pending';
    links.set(parsed.logNo, parsed);
    queue.set(parsed.logNo, card);
    cardByKey.set(parsed.logNo, card);
    markPending(card); // 탐지 즉시 placeholder — 결과 도착 전이라도 동작 가시화
    io?.observe(card);
  });

  // 진단: 카드 탐지/분류 현황 (개발 중 가시화. 안정화 후 제거 예정)
  if (cards.length) {
    console.log('[클린리뷰] scan', {
      ugcItem: cards.length,
      광고: ad,
      블로그: blog,
      스킵: skip,
      기처리: already,
      mode: displayConfig.displayMode,
    });
  }
}

async function analyzeBlogItem(el: HTMLElement): Promise<void> {
  if (!enabled) return;
  let logNo: string | null = null;
  for (const [k, c] of queue) if (c === el) { logNo = k; break; }
  if (!logNo) return;
  const parsed = links.get(logNo);
  if (!parsed) return;

  const cached = await getCached(logNo);
  if (cached) {
    el.dataset.clrState = 'done';
    resultByLogNo.set(logNo, cached);
    applyDisplayMode(el, cached, { config: displayConfig });
    console.log('[클린리뷰] post(cache)', logNo, {
      grade: cached.grade,
      evidence: cached.evidence.map((e) => e.detail),
    });
    return;
  }

  void chrome.runtime.sendMessage({
    type: 'PREFETCH_REQUEST',
    logNo,
    blogId: parsed.blogId,
  } satisfies Message);
}

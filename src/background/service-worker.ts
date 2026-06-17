// 메시지 라우팅 · 캐시 · 선제 분석(prefetch) 큐 + 크롤러化 방지 가드 (PRD 2.6).
import { PREFETCH_GUARDS } from '../shared/config';
import { getCached, setCached } from '../shared/cache';
import { getConfig } from '../shared/settings';
import type { Message } from '../shared/messaging';
import type { AnalysisResult } from '../core/types';

const OFFSCREEN_PATH = 'src/offscreen/offscreen.html';

// 탭별 최신 본문 분석 결과 (팝업/사이드바 표시용)
const lastResultByTab = new Map<number, AnalysisResult>();

// ── offscreen 단일 인스턴스 보장 ─────────────────────────────
let creating: Promise<void> | null = null;
async function ensureOffscreen(): Promise<void> {
  const has = await chrome.offscreen.hasDocument?.();
  if (has) return;
  if (creating) return creating;
  creating = chrome.offscreen
    .createDocument({
      url: OFFSCREEN_PATH,
      reasons: [chrome.offscreen.Reason.DOM_PARSER, chrome.offscreen.Reason.WORKERS],
      justification: '네이버 블로그 본문 fetch·파싱 및 이미지 해시/OCR 분석',
    })
    .finally(() => {
      creating = null;
    });
  return creating;
}

// ── prefetch 큐 (동시성/스로틀/지터 가드) ─────────────────────
interface Job {
  logNo: string;
  blogId: string;
  tabId: number;
}
const pending: Job[] = [];
let active = 0;
let lastDispatch = 0;

function jitter(): number {
  // Date.now 기반 의사난수 (서비스워커에서 충분). 패턴화 방지용.
  return (Date.now() % PREFETCH_GUARDS.jitterMs);
}

async function pump(): Promise<void> {
  if (active >= PREFETCH_GUARDS.maxConcurrent) return;
  const job = pending.shift();
  if (!job) return;

  // 스로틀 + 지터: 직전 디스패치로부터 최소 간격 보장
  const wait = Math.max(0, PREFETCH_GUARDS.minIntervalMs - (Date.now() - lastDispatch)) + jitter();
  active += 1;
  lastDispatch = Date.now() + wait;
  setTimeout(() => void runJob(job), wait);
}

async function runJob(job: Job): Promise<void> {
  try {
    const cached = await getCached(job.logNo);
    if (cached) {
      reply(job, cached);
      return;
    }
    const cfg = await getConfig();
    await ensureOffscreen();
    const result = (await chrome.runtime.sendMessage({
      target: 'offscreen',
      type: 'OFFSCREEN_ANALYZE',
      logNo: job.logNo,
      blogId: job.blogId,
      config: cfg,
    })) as AnalysisResult | null;

    if (result) await setCached(result);
    reply(job, result);
  } catch {
    reply(job, null);
  } finally {
    active -= 1;
    void pump();
  }
}

function reply(job: Job, result: AnalysisResult | null): void {
  chrome.tabs
    .sendMessage(job.tabId, { type: 'PREFETCH_RESULT', logNo: job.logNo, result } satisfies Message)
    .catch(() => undefined);
}

function enqueue(job: Job): void {
  if (pending.some((j) => j.logNo === job.logNo)) return; // 중복 제거
  pending.push(job);
  void pump();
}

// ── 메시지 라우팅 ────────────────────────────────────────────
chrome.runtime.onMessage.addListener((msg: Message & { target?: string }, sender, sendResponse) => {
  if (msg.target === 'offscreen') return; // offscreen 전용 메시지는 무시

  switch (msg.type) {
    case 'ANALYSIS_DONE':
      if (sender.tab?.id != null) lastResultByTab.set(sender.tab.id, msg.result);
      return;

    case 'PREFETCH_REQUEST': {
      const tabId = sender.tab?.id;
      if (tabId == null) return;
      enqueue({ logNo: msg.logNo, blogId: msg.blogId, tabId });
      return;
    }

    case 'GET_LAST_RESULT': {
      void (async () => {
        const tab = await chrome.tabs.query({ active: true, currentWindow: true });
        const id = tab[0]?.id;
        sendResponse({
          type: 'LAST_RESULT',
          result: id != null ? lastResultByTab.get(id) ?? null : null,
        } satisfies Message);
      })();
      return true; // 비동기 응답
    }
  }
  return;
});

chrome.tabs.onRemoved.addListener((tabId) => lastResultByTab.delete(tabId));

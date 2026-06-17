// logNo 단위 결과 캐시 (chrome.storage.local, TTL). 목록(prefetch)과 본문이 공유.
import { STORAGE_KEYS, PREFETCH_GUARDS } from './config';
import type { AnalysisResult } from '../core/types';

interface CacheEntry {
  result: AnalysisResult;
  ts: number;
}

// 분석 로직/사전이 바뀌면 이 값을 올려 옛 캐시를 자동 무효화한다(수동 클리어 불필요).
const CACHE_VERSION = 2;

function key(logNo: string): string {
  return `${STORAGE_KEYS.resultCachePrefix}v${CACHE_VERSION}:${logNo}`;
}

export async function getCached(logNo: string): Promise<AnalysisResult | null> {
  try {
    const k = key(logNo);
    const stored = await chrome.storage.local.get(k);
    const entry: CacheEntry | undefined = stored[k];
    if (!entry) return null;
    if (Date.now() - entry.ts > PREFETCH_GUARDS.cacheTtlMs) {
      await chrome.storage.local.remove(k);
      return null;
    }
    return entry.result;
  } catch {
    return null;
  }
}

export async function setCached(result: AnalysisResult): Promise<void> {
  try {
    const entry: CacheEntry = { result, ts: Date.now() };
    await chrome.storage.local.set({ [key(result.logNo)]: entry });
  } catch {
    /* storage 한도 초과 등은 무시 (캐시는 best-effort) */
  }
}

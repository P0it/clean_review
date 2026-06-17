// 프레임/컨텍스트 간 메시지 타입 (PRD: chrome.runtime → service-worker 경로 통일).
import type { AnalysisResult } from '../core/types';

export type Message =
  | { type: 'ANALYSIS_DONE'; result: AnalysisResult }
  // SERP content → SW: 뷰포트 진입 항목 선제 분석 요청
  | { type: 'PREFETCH_REQUEST'; logNo: string; blogId: string }
  // SW → SERP content: 분석 결과 회신
  | { type: 'PREFETCH_RESULT'; logNo: string; result: AnalysisResult | null }
  // 사이드바/팝업이 현재 탭 최신 리포트 요청
  | { type: 'GET_LAST_RESULT' }
  | { type: 'LAST_RESULT'; result: AnalysisResult | null };

export function sendMessage(msg: Message): Promise<unknown> {
  return chrome.runtime.sendMessage(msg).catch(() => undefined);
}

// 웨일 사이드바: 현재 탭 최신 분석 리포트 표시. chrome.* 네임스페이스 공유라 코드 재사용.
import type { AnalysisResult, Grade } from '../core/types';
import type { Message } from '../shared/messaging';

const GRADE_META: Record<Grade, { emoji: string; label: string; color: string }> = {
  GREEN: { emoji: '🟢', label: '내돈내산 추정', color: '#1a7f37' },
  YELLOW: { emoji: '🟡', label: '판단 보류', color: '#9a6700' },
  RED: { emoji: '🔴', label: '광고 추정', color: '#cf222e' },
};

const report = document.getElementById('report')!;

function render(result: AnalysisResult | null): void {
  if (!result) {
    report.innerHTML = '<p class="empty">네이버 블로그 글을 열면 분석 결과가 여기에 표시됩니다.</p>';
    return;
  }
  const m = GRADE_META[result.grade];
  const ev = result.evidence
    .map((e) => `<li>${escapeHtml(e.detail)}</li>`)
    .join('');
  report.innerHTML = `
    <span class="grade" style="background:${m.color}">${m.emoji} ${m.label}</span>
    <div class="score" style="color:${m.color}">내돈내산 신뢰도 ${result.score}/100</div>
    <h4>탐지 근거 (참고용)</h4>
    <ul class="ev">${ev || '<li>특이 신호 없음</li>'}</ul>
    ${result.ocrPending ? '<p class="empty">이미지 정밀 분석(OCR) 진행중…</p>' : ''}
    <p class="disc">결과는 대가성 '정황'·'추정'이며 단정이 아닙니다. 최종 판단은 직접 하세요.</p>`;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
}

async function refresh(): Promise<void> {
  const res = (await chrome.runtime.sendMessage({ type: 'GET_LAST_RESULT' } satisfies Message)) as
    | Message
    | undefined;
  if (res && res.type === 'LAST_RESULT') render(res.result);
}

// 본문 분석 완료 푸시 수신 시 갱신
chrome.runtime.onMessage.addListener((msg: Message) => {
  if (msg.type === 'ANALYSIS_DONE') render(msg.result);
});

void refresh();
setInterval(refresh, 2000); // 탭 전환 대비 폴링

// 뱃지·블러·숨김 주입 (PRD 2.5). Shadow DOM 격리. applyDisplayMode 단일 진입점.
// UI: 토스 스타일 — 카드 좌상단에 떠 있는 작은 칩(한 줄 고정), 클릭 시 근거 펼침.
import type { AnalysisResult, Grade } from '../core/types';
import type { AppConfig } from '../shared/config';

interface ChipMeta {
  label: string;
  fg: string; // 글자/점 색
  bg: string; // 칩 배경(연한 틴트)
}

const GRADE_ORDER: Record<Grade, number> = { GREEN: 0, YELLOW: 1, RED: 2 };

/** 칩 라벨/색 — 토스풍 연한 틴트 + 강한 글자색. 단정 대신 '정황/의심/추정'. */
function chipMeta(result: AnalysisResult): ChipMeta {
  if (result.evidence.some((e) => e.type === 'NAVER_AD')) {
    return { label: '광고', fg: '#F0454A', bg: '#FDECEC' };
  }
  switch (result.grade) {
    case 'GREEN':
      return { label: '내돈내산', fg: '#00B25F', bg: '#E7F9F1' };
    case 'YELLOW':
      return { label: '협찬 의심', fg: '#E08600', bg: '#FFF4E0' };
    case 'RED': {
      // 명시 표기·플랫폼명·플랫폼 도메인·배너해시 적중 = 확정적 → '협찬'. 그 외(도배 등 정황) → '협찬 정황'.
      const confirmed = result.stageResults.stage1.hardFlag || result.stageResults.stage2a.hashHit;
      return { label: confirmed ? '협찬' : '협찬 정황', fg: '#F0454A', bg: '#FDECEC' };
    }
  }
}

function isAtOrBelow(grade: Grade, applyFrom: Grade): boolean {
  return GRADE_ORDER[grade] >= GRADE_ORDER[applyFrom];
}

const HOST_ATTR = 'data-clr-badge';

function ensureHost(card: HTMLElement): HTMLElement {
  // 카드를 기준으로 떠 있는 칩 — flex/grid 레이아웃에 끼어들지 않게 absolute.
  if (getComputedStyle(card).position === 'static') card.style.position = 'relative';
  let host = card.querySelector<HTMLElement>(`:scope > [${HOST_ATTR}]`);
  if (!host) {
    host = document.createElement('div');
    host.setAttribute(HOST_ATTR, '');
    // 네이버 자체 '광고ⓘ' 라벨이 우상단에 있으므로, 우리 칩은 좌상단에 띄워 확실히 구분.
    host.style.cssText =
      'all:initial; position:absolute; top:8px; left:8px; right:auto; z-index:2147483600; text-align:left;';
    card.appendChild(host);
    host.attachShadow({ mode: 'open' });
  }
  return host;
}

/** 중립(회색) 칩 HTML — 판정이 아닌 상태 표시(분석 중 / 카페글 등).
 *  spinner=true면 verdict 앞에 회전 스피너를 띄워 '분석 중'을 한눈에 인지시킨다. */
function neutralChipHtml(label: string, marker = '', spinner = false): string {
  return `
    <style>
      :host { all: initial; }
      .chip{
        all: initial;
        font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;
        display:inline-flex; align-items:center; gap:7px; white-space:nowrap;
        padding:8px 13px; border-radius:11px; font-size:14px; line-height:1;
        background:#fff; border:1px solid #E5E8EB; border-left:4px solid #c4ccd4;
        box-shadow:0 3px 12px rgba(0,0,0,.20);
      }
      .brand{ color:#8b95a1; font-size:11px; font-weight:800; letter-spacing:-.3px; }
      .sep{ width:1px; height:13px; background:#E5E8EB; }
      .verdict{ color:#8b95a1; font-weight:800; }
      .spin{
        width:13px; height:13px; box-sizing:border-box; border-radius:50%;
        border:2px solid #E5E8EB; border-top-color:#3182f6;
        animation:clr-spin .7s linear infinite;
      }
      @keyframes clr-spin{ to{ transform:rotate(360deg); } }
    </style>
    <span class="chip" ${marker}>
      <span class="brand">🖌 클린리뷰</span><span class="sep"></span>${
        spinner ? '<span class="spin"></span>' : ''
      }<span class="verdict">${label}</span>
    </span>`;
}

/** 탐지 즉시 띄우는 중립 '분석 중' 칩 (prefetch 결과 도착 전 placeholder). */
export function markPending(card: HTMLElement): void {
  const host = ensureHost(card);
  const shadow = host.shadowRoot!;
  if (shadow.querySelector('[data-clr-pending]')) return;
  shadow.innerHTML = neutralChipHtml('분석 중…', 'data-clr-pending', true);
}

/** 분석 비대상(카페 등) 출처를 명시하는 중립 칩. 협찬/내돈내산 판정이 아님. */
export function markInfo(card: HTMLElement, label: string): void {
  const host = ensureHost(card);
  host.shadowRoot!.innerHTML = neutralChipHtml(label);
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
}

function renderChip(host: HTMLElement, result: AnalysisResult): void {
  const m = chipMeta(result);
  const shadow = host.shadowRoot!;
  const evidence = result.evidence
    .slice(0, 5)
    .map((e) => `<li>${escapeHtml(e.detail)}</li>`)
    .join('');

  shadow.innerHTML = `
    <style>
      :host { all: initial; }
      .chip{
        all: initial;
        font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;
        display:inline-flex; align-items:center; gap:7px; white-space:nowrap;
        padding:8px 13px; border-radius:11px; font-size:14px; line-height:1;
        background:#fff; border:1px solid #E5E8EB; border-left:4px solid ${m.fg};
        cursor:pointer; user-select:none; box-shadow:0 3px 12px rgba(0,0,0,.20);
      }
      .chip:hover{ box-shadow:0 4px 16px rgba(0,0,0,.26); }
      .brand{ color:#8b95a1; font-size:11px; font-weight:800; letter-spacing:-.3px; }
      .sep{ width:1px; height:13px; background:#E5E8EB; }
      .dot{ width:9px; height:9px; border-radius:50%; background:${m.fg}; }
      .verdict{ color:${m.fg}; font-weight:800; }
      .panel{
        display:none; margin-top:6px; width:260px; max-width:70vw;
        font-family:-apple-system,'Apple SD Gothic Neo',sans-serif;
        background:#fff; color:#2b2f36; border-radius:10px; padding:11px 13px;
        box-shadow:0 6px 20px rgba(0,0,0,.16); font-size:12px;
      }
      .panel.open{ display:block; }
      .panel .h{ font-weight:700; color:${m.fg}; margin-bottom:6px; font-size:12px; }
      .panel ul{ margin:0; padding-left:15px; } .panel li{ margin:3px 0; line-height:1.45; }
      .panel .d{ margin-top:8px; color:#8b95a1; font-size:11px; line-height:1.4; }
    </style>
    <span class="chip">
      <span class="brand">🖌 클린리뷰</span><span class="sep"></span><span class="dot"></span><span class="verdict">${m.label}</span>
    </span>
    <div class="panel">
      <div class="h">신뢰도 ${result.score} · 근거</div>
      <ul>${evidence || '<li>특이 신호 없음</li>'}</ul>
      <div class="d">대가성 '정황·추정'일 뿐 단정이 아닙니다. 판단은 직접 하세요.</div>
    </div>`;

  const chip = shadow.querySelector('.chip')!;
  const panel = shadow.querySelector('.panel')!;
  chip.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const open = panel.classList.toggle('open');
    // 펼친 패널이 '다음 카드' 칩(동일 z-index) 뒤로 깔리지 않도록, 열렸을 때만
    // 이 호스트를 한 단계 위로 올린다. 닫으면 기본값으로 복귀.
    host.style.zIndex = open ? '2147483646' : '2147483600';
  });
}

// ── 노출 모드별 처리 ──────────────────────────────────────────────

function contentChildren(card: HTMLElement): HTMLElement[] {
  return Array.from(card.children).filter(
    (c) => !(c as HTMLElement).hasAttribute(HOST_ATTR) && !(c as HTMLElement).hasAttribute('data-clr-blur'),
  ) as HTMLElement[];
}

function clearBlur(card: HTMLElement): void {
  contentChildren(card).forEach((c) => (c.style.filter = ''));
  card.querySelector(':scope > [data-clr-blur]')?.remove();
}

function decorateBadge(card: HTMLElement, result: AnalysisResult): void {
  restoreIfHidden(card);
  clearBlur(card);
  renderChip(ensureHost(card), result);
}

function decorateBlur(card: HTMLElement, result: AnalysisResult): void {
  restoreIfHidden(card);
  renderChip(ensureHost(card), result);
  contentChildren(card).forEach((c) => (c.style.filter = 'blur(7px)'));
  if (card.querySelector(':scope > [data-clr-blur]')) return;

  const overlay = document.createElement('div');
  overlay.setAttribute('data-clr-blur', '');
  overlay.style.cssText =
    'position:absolute; inset:0; display:flex; align-items:center; justify-content:center; z-index:2147483500;';
  const btn = document.createElement('button');
  btn.textContent = '협찬 정황 · 눌러서 보기';
  btn.style.cssText =
    "all:initial; font-family:-apple-system,'Apple SD Gothic Neo',sans-serif; cursor:pointer;" +
    'padding:9px 16px; border-radius:10px; background:#fff; color:#f0454a; font-size:13px;' +
    'font-weight:600; box-shadow:0 2px 10px rgba(0,0,0,.18);';
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    clearBlur(card);
  });
  overlay.appendChild(btn);
  card.appendChild(overlay);
}

function decorateHide(card: HTMLElement): void {
  if (card.dataset.clrHidden === '1') return;
  card.dataset.clrHidden = '1';
  card.dataset.clrPrevDisplay = card.style.display;
  card.style.display = 'none';
}

function restoreIfHidden(card: HTMLElement): void {
  if (card.dataset.clrHidden === '1') {
    card.style.display = card.dataset.clrPrevDisplay ?? '';
    delete card.dataset.clrHidden;
  }
}

/** ON/OFF 끌 때: 모든 주입 흔적 제거 + 상태 초기화(재활성 시 재분석 가능). */
export function clearAllDecorations(root: ParentNode = document): void {
  root.querySelectorAll('[data-clr-badge]').forEach((h) => h.remove());
  root.querySelectorAll('[data-clr-blur]').forEach((o) => o.remove());
  root.querySelectorAll<HTMLElement>('[data-clr-state]').forEach((c) => {
    Array.from(c.children).forEach((ch) => ((ch as HTMLElement).style.filter = ''));
    if (c.dataset.clrHidden === '1') {
      c.style.display = c.dataset.clrPrevDisplay ?? '';
      delete c.dataset.clrHidden;
    }
    delete c.dataset.clrState;
  });
}

export interface DisplayContext {
  config: Pick<AppConfig, 'displayMode' | 'applyFrom'>;
}

/** 단일 진입점 (PRD 2.5-2). 모든 노출 처리는 이 함수를 통과한다. */
export function applyDisplayMode(card: HTMLElement, result: AnalysisResult, ctx: DisplayContext): void {
  const { displayMode, applyFrom } = ctx.config;

  // GREEN(또는 임계 미만)은 항상 칩만 — 절대 가리지 않음.
  if (!isAtOrBelow(result.grade, applyFrom)) {
    decorateBadge(card, result);
    return;
  }
  switch (displayMode) {
    case 'BADGE':
      decorateBadge(card, result);
      break;
    case 'BLUR':
      decorateBlur(card, result);
      break;
    case 'HIDE':
      decorateHide(card);
      break;
  }
}

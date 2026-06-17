// 팝업: ON/OFF + 표시 방식만 (최소 설정). iOS 스타일 토글·세그먼트.
import { getConfig, setConfig } from '../shared/settings';
import type { DisplayMode } from '../shared/config';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

const HINTS: Record<DisplayMode, string> = {
  BADGE: '광고·협찬 정황 글에 작은 표시만 답니다.',
  BLUR: '광고·협찬 정황 글을 흐리게 가립니다. 누르면 볼 수 있어요.',
  HIDE: '광고·협찬 정황 글을 목록에서 감춥니다.',
};

function paintMode(mode: DisplayMode): void {
  document.querySelectorAll<HTMLButtonElement>('#mode button').forEach((b) => {
    b.classList.toggle('on', b.dataset.mode === mode);
  });
  $('#hint').textContent = HINTS[mode];
}

function paintPower(enabled: boolean): void {
  $('#power').setAttribute('aria-checked', String(enabled));
  document.body.classList.toggle('off', !enabled);
}

async function init(): Promise<void> {
  const cfg = await getConfig();
  paintPower(cfg.enabled);
  paintMode(cfg.displayMode);

  $('#power').addEventListener('click', async () => {
    const next = $('#power').getAttribute('aria-checked') !== 'true';
    paintPower(next);
    await setConfig({ enabled: next });
  });

  document.querySelectorAll<HTMLButtonElement>('#mode button').forEach((b) => {
    b.addEventListener('click', async () => {
      const mode = b.dataset.mode as DisplayMode;
      paintMode(mode);
      await setConfig({ displayMode: mode });
    });
  });
}

void init();

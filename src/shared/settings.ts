// 설정 로드/저장 (chrome.storage.sync). DEFAULT_CONFIG 와 머지.
import { DEFAULT_CONFIG, STORAGE_KEYS, type AppConfig } from './config';

export async function getConfig(): Promise<AppConfig> {
  try {
    const stored = await chrome.storage.sync.get(STORAGE_KEYS.config);
    return { ...DEFAULT_CONFIG, ...(stored[STORAGE_KEYS.config] ?? {}) };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export async function setConfig(patch: Partial<AppConfig>): Promise<AppConfig> {
  const next = { ...(await getConfig()), ...patch };
  await chrome.storage.sync.set({ [STORAGE_KEYS.config]: next });
  return next;
}

/** 설정 변경 구독. unsubscribe 함수 반환. */
export function onConfigChanged(cb: (cfg: AppConfig) => void): () => void {
  const listener = (
    changes: Record<string, chrome.storage.StorageChange>,
    area: string,
  ) => {
    if (area === 'sync' && changes[STORAGE_KEYS.config]) {
      cb({ ...DEFAULT_CONFIG, ...changes[STORAGE_KEYS.config].newValue });
    }
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}

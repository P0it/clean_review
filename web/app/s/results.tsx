'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

export type Sort = 'rel' | 'date';

interface Item {
  blogId: string;
  logNo: string;
  title: string;
  author: string;
  date: string;
  thumb: string;
  url: string;
}

interface Reason {
  kind: 'platform' | 'note';
  subject: string;
  why: string;
}

interface Verdict {
  sponsored: boolean;
  reasons: Reason[];
  thumb: string;
  title: string;
  excerpt: string;
}

/**
 * 판정은 예/아니오 하나다. 아는 체험단 업체의 흔적이 글에 있는가.
 * 등급을 셋으로 나눠 봤지만 실측에서 '의심'은 0건이었다 — 점수로만 걸린
 * 글이 하나도 없었기 때문이다. 흔적이 없으면 아무 표시도 하지 않는다.
 */
const LABEL = '협찬';
function labelOf(v: Verdict | undefined): string | null {
  return v?.sponsored ? LABEL : null;
}

const BATCH = 4; // 네이버에 한꺼번에 몰지 않는다
const PAGE = 30; // SERP 한 페이지
const MAX_START = 151; // 5페이지(150건)까지만. 그 뒤는 관련도가 급격히 떨어진다

export function Results({ query, sort }: { query: string; sort: Sort }) {
  const router = useRouter();
  const [q, setQ] = useState(query);
  const [items, setItems] = useState<Item[] | null>(null);
  const [verdicts, setVerdicts] = useState<Record<string, Verdict>>({});
  const [nextStart, setNextStart] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [exhausted, setExhausted] = useState(false);
  const [hide, setHide] = useState(false);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [narrow, setNarrow] = useState(false);
  const [hfocus, setHfocus] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const itemsRef = useRef<Item[]>([]);

  useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth < 640);
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  /** 판정을 4건씩 끊어 받아 모아서 돌려준다. 네이버에 한꺼번에 몰지 않는다. */
  const runVerdicts = useCallback(async (list: Item[], signal: AbortSignal) => {
    const acc: Record<string, Verdict> = {};
    for (let i = 0; i < list.length; i += BATCH) {
      const got = await Promise.all(
        list.slice(i, i + BATCH).map(async (it) => {
          try {
            const r = await fetch(
              `/api/verdict?blogId=${encodeURIComponent(it.blogId)}&logNo=${it.logNo}`,
              { signal },
            );
            return [it.logNo, (await r.json()) as Verdict] as const;
          } catch {
            return null;
          }
        }),
      );
      if (signal.aborted) return acc;
      for (const g of got) if (g) acc[g[0]] = g[1];
    }
    return acc;
  }, []);

  /**
   * 판정까지 다 끝낸 뒤에 목록을 한 번에 붙인다.
   * 먼저 그려 놓고 뒤늦게 흐림이 얹히면 이미 읽던 줄이 갑자기 가려진다.
   */
  const loadPage = useCallback(
    async (start: number, signal: AbortSignal, reset: boolean) => {
      const res = await fetch(
        `/api/search?q=${encodeURIComponent(query)}&sort=${sort}&start=${start}`,
        { signal },
      );
      const data = (await res.json()) as { items: Item[] };
      if (signal.aborted) return;

      const base = reset ? [] : itemsRef.current;
      const seen = new Set(base.map((x) => x.logNo));
      const fresh = (data.items ?? []).filter((x) => !seen.has(x.logNo));

      const got = await runVerdicts(fresh, signal);
      if (signal.aborted) return;

      const next = [...base, ...fresh];
      itemsRef.current = next;
      setVerdicts((prev) => ({ ...prev, ...got }));
      setItems(next);
      setNextStart(start + PAGE);
      if (fresh.length === 0 || start + PAGE > MAX_START) setExhausted(true);
    },
    [query, sort, runVerdicts],
  );

  // 검색어·정렬이 바뀌면 처음부터 다시.
  useEffect(() => {
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    itemsRef.current = [];
    setItems(null);
    setVerdicts({});
    setRevealed({});
    setOpen(null);
    setNextStart(1);
    setExhausted(false);
    void loadPage(1, ac.signal, true);
    return () => ac.abort();
  }, [query, sort, loadPage]);

  const more = async () => {
    if (loadingMore || exhausted) return;
    setLoadingMore(true);
    try {
      await loadPage(nextStart, abort.current?.signal ?? new AbortController().signal, false);
    } finally {
      setLoadingMore(false);
    }
  };

  const flagged = useMemo(
    () => (items ?? []).filter((it) => labelOf(verdicts[it.logNo])),
    [items, verdicts],
  );
  const shown = useMemo(
    () => (hide ? (items ?? []).filter((it) => !labelOf(verdicts[it.logNo])) : items ?? []),
    [items, verdicts, hide],
  );

  // 좁은 폭에서는 숫자만 남긴다. 이 줄은 어느 폭에서도 잘리면 안 된다.
  const summary = (() => {
    if (!items) return '협찬 여부를 확인하고 있습니다';
    if (items.length === 0) return '검색 결과가 없습니다';
    const n = items.length;
    const f = flagged.length;
    if (hide) return `협찬 ${f}건을 숨겼습니다`;
    return narrow ? `${n}건 중 ${f}건 협찬` : `${n}건 중 ${f}건에서 협찬 흔적이 확인됐습니다`;
  })();

  const isEmpty = !!items && items.length > 0 && shown.length === 0 && !hide;

  const go = useCallback(
    (nextQ: string, nextSort: Sort) =>
      router.push(`/s?q=${encodeURIComponent(nextQ)}&sort=${nextSort}`),
    [router],
  );

  const openItem = open ? items?.find((i) => i.logNo === open) : null;
  const openVerdict = open ? verdicts[open] : undefined;
  const sheet = !!(openItem && narrow);

  return (
    <div style={{ minHeight: '100vh', paddingBottom: 96 }}>
      {/* 상단 고정 */}
      <div
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 20,
          background: 'rgba(255,255,255,0.86)',
          backdropFilter: 'blur(20px)',
          borderBottom: '1px solid var(--line)',
        }}
      >
        <div style={{ maxWidth: 720, margin: '0 auto', padding: '0 24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: narrow ? 12 : 20, height: 64 }}>
            <button
              onClick={() => router.push('/')}
              className="wordmark"
              style={{
                border: 0,
                background: 'transparent',
                padding: 0,
                cursor: 'pointer',
                fontWeight: 800,
                fontSize: 19,
                letterSpacing: '-0.04em',
                color: 'var(--wordmark-sm)',
                flex: 'none',
              }}
            >
              클린리뷰
            </button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (q.trim()) go(q.trim(), sort);
              }}
              style={{
                flex: 1,
                minWidth: 0,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                height: 44,
                padding: '0 6px 0 14px',
                border: `1px solid ${hfocus ? 'var(--accent)' : 'var(--line-strong)'}`,
                borderRadius: 9999,
                transition: 'border-color 180ms cubic-bezier(0.4,0,0.2,1)',
              }}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke={hfocus ? 'var(--accent)' : 'var(--fg-4)'}
                strokeWidth="1.8"
                strokeLinecap="round"
                style={{ flex: 'none' }}
                aria-hidden
              >
                <circle cx="11" cy="11" r="6.5" />
                <path d="M16 16l4.5 4.5" />
              </svg>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onFocus={() => setHfocus(true)}
                onBlur={() => setHfocus(false)}
                placeholder="건대 맛집"
                aria-label="검색어"
                style={{
                  flex: 1,
                  minWidth: 0,
                  border: 0,
                  outline: 'none',
                  background: 'transparent',
                  padding: 0,
                  fontSize: 15,
                  fontWeight: 500,
                  letterSpacing: '-0.01em',
                  color: 'var(--fg)',
                }}
              />
              {q && (
                <button
                  type="button"
                  onClick={() => setQ('')}
                  aria-label="지우기"
                  style={{
                    flex: 'none',
                    width: 32,
                    height: 32,
                    display: 'grid',
                    placeItems: 'center',
                    border: 0,
                    borderRadius: 9999,
                    background: 'transparent',
                    cursor: 'pointer',
                    color: 'var(--fg-4)',
                    fontSize: 16,
                    lineHeight: 1,
                  }}
                >
                  ×
                </button>
              )}
            </form>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
              padding: '4px 0 14px',
            }}
          >
            <div
              style={{
                fontSize: 14,
                fontWeight: 500,
                letterSpacing: '-0.015em',
                color: 'var(--fg-2)',
                minWidth: 0,
                overflowWrap: 'anywhere',
              }}
            >
              {summary}
              {hide && flagged.length > 0 && (
                <button
                  onClick={() => setHide(false)}
                  style={{
                    border: 0,
                    background: 'transparent',
                    padding: '0 0 0 8px',
                    cursor: 'pointer',
                    fontSize: 14,
                    fontWeight: 600,
                    letterSpacing: '-0.015em',
                    color: 'var(--accent)',
                  }}
                >
                  보기
                </button>
              )}
            </div>

            <button
              onClick={() => {
                setHide((v) => !v);
                setOpen(null);
              }}
              aria-label="협찬 숨기기"
              style={{
                flex: 'none',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                height: 44,
                padding: 0,
                border: 0,
                background: 'transparent',
                cursor: 'pointer',
              }}
            >
              <span
                style={{
                  fontSize: 13,
                  fontWeight: 500,
                  letterSpacing: '-0.01em',
                  color: 'var(--fg-3)',
                  whiteSpace: 'nowrap',
                }}
              >
                {narrow ? '협찬 숨김' : '협찬 숨기기'}
              </span>
              <span
                style={{
                  position: 'relative',
                  width: 36,
                  height: 20,
                  borderRadius: 9999,
                  background: hide ? 'var(--accent)' : 'var(--line-strong)',
                  transition: 'background 180ms cubic-bezier(0.4,0,0.2,1)',
                }}
              >
                <span
                  style={{
                    position: 'absolute',
                    top: 2,
                    left: hide ? 18 : 2,
                    width: 16,
                    height: 16,
                    borderRadius: 9999,
                    background: '#fff',
                    transition: 'left 180ms cubic-bezier(0.4,0,0.2,1)',
                  }}
                />
              </span>
            </button>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 720, margin: '0 auto', padding: '0 24px' }}>
        {/* 빠른 정렬 */}
        <div style={{ display: 'flex', gap: 8, padding: '14px 0 2px' }}>
          {([['rel', '추천순'], ['date', '최신순']] as const).map(([key, text]) => {
            const on = sort === key;
            return (
              <button
                key={key}
                onClick={() => go(query, key)}
                style={{
                  height: 32,
                  padding: '0 14px',
                  borderRadius: 9999,
                  border: `1px solid ${on ? 'var(--fg)' : 'var(--line-strong)'}`,
                  background: on ? 'var(--fg)' : 'transparent',
                  color: on ? '#fff' : 'var(--fg-3)',
                  fontSize: 13,
                  fontWeight: on ? 600 : 500,
                  letterSpacing: '-0.01em',
                  cursor: 'pointer',
                  transition: 'background 150ms, color 150ms, border-color 150ms',
                }}
              >
                {text}
              </button>
            );
          })}
        </div>

        {isEmpty && (
          <div
            style={{
              padding: '88px 0 40px',
              fontSize: 17,
              fontWeight: 600,
              letterSpacing: '-0.02em',
            }}
          >
            모든 글에서 협찬 흔적이 확인됐어요
          </div>
        )}
        {items?.length === 0 && (
          <div
            style={{
              padding: '88px 0 40px',
              fontSize: 17,
              fontWeight: 600,
              letterSpacing: '-0.02em',
            }}
          >
            검색 결과가 없습니다
          </div>
        )}

        {(items ?? Array.from({ length: 8 }, () => null)).map((it, i) => {
          if (!it) return <SkeletonRow key={`sk-${i}`} narrow={narrow} />;
          if (hide && labelOf(verdicts[it.logNo])) return null;
          if (!shown.includes(it)) return null;

          const v = verdicts[it.logNo];
          const label = labelOf(v);
          const isRevealed = !!revealed[it.logNo];
          const dim = !!label && !isRevealed;
          const isOpen = open === it.logNo;

          return (
            <div
              key={it.logNo}
              style={{ position: 'relative', borderBottom: '1px solid var(--line)' }}
            >
              <div
                onClick={() => {
                  // 가려진 줄은 어디를 눌러도 결과가 같다 — 펼치고 이유까지 보여 준다.
                  if (!dim) return;
                  setRevealed((p) => ({ ...p, [it.logNo]: true }));
                  setOpen(it.logNo);
                }}
                style={{
                  display: 'flex',
                  gap: 18,
                  padding: '22px 0',
                  cursor: dim ? 'pointer' : 'default',
                  alignItems: 'flex-start',
                }}
              >
                <div
                  style={{
                    flex: 'none',
                    position: 'relative',
                    width: narrow ? 72 : 104,
                    height: narrow ? 54 : 76,
                    overflow: 'hidden',
                    filter: dim ? 'blur(5px)' : 'none',
                    opacity: dim ? 0.5 : 1,
                    transition: 'filter 220ms cubic-bezier(0.4,0,0.2,1), opacity 220ms',
                  }}
                >
                  <Thumb src={it.thumb || v?.thumb || ''} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                    <div
                      style={{
                        flex: 1,
                        minWidth: 0,
                        filter: dim ? 'blur(5px)' : 'none',
                        opacity: dim ? 0.5 : 1,
                        transition: 'filter 220ms cubic-bezier(0.4,0,0.2,1), opacity 220ms',
                      }}
                    >
                      <a
                        href={it.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => dim && e.preventDefault()}
                        style={{
                          fontSize: 16,
                          fontWeight: 600,
                          lineHeight: 1.45,
                          letterSpacing: '-0.02em',
                          display: 'block',
                        }}
                      >
                        {it.title || v?.title}
                      </a>
                      {!narrow && v?.excerpt && (
                        <div
                          style={{
                            marginTop: 6,
                            fontSize: 14,
                            lineHeight: 1.5,
                            letterSpacing: '-0.01em',
                            color: 'var(--fg-3)',
                          }}
                        >
                          {v.excerpt}
                        </div>
                      )}
                      <div
                        style={{
                          marginTop: 10,
                          fontSize: 12,
                          fontWeight: 500,
                          color: 'var(--fg-4)',
                        }}
                      >
                        {[it.author || it.blogId, it.date].filter(Boolean).join(' · ')}
                      </div>
                    </div>

                    {label && !dim && (
                      <div
                        style={{
                          flex: 'none',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          paddingLeft: 4,
                        }}
                      >
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpen(isOpen ? null : it.logNo);
                          }}
                          style={{
                            minHeight: 44,
                            padding: 0,
                            border: 0,
                            background: 'transparent',
                            cursor: 'pointer',
                            fontSize: 13,
                            fontWeight: 600,
                            letterSpacing: '-0.01em',
                            color: isOpen ? 'var(--fg)' : 'var(--fg-3)',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {label}
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setRevealed((p) => ({ ...p, [it.logNo]: false }));
                            setOpen(null);
                          }}
                          style={{
                            minHeight: 44,
                            padding: 0,
                            border: 0,
                            background: 'transparent',
                            cursor: 'pointer',
                            fontSize: 13,
                            fontWeight: 500,
                            letterSpacing: '-0.01em',
                            color: 'var(--fg-4)',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          가리기
                        </button>
                      </div>
                    )}
                  </div>

                  {isOpen && !narrow && v && (
                    <div
                      style={{
                        margin: '12px 0 2px',
                        paddingLeft: 14,
                        borderLeft: '1px solid var(--line-strong)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 7,
                      }}
                    >
                      <ReasonList reasons={v.reasons} label={label} />
                      <div style={{ marginTop: 3, fontSize: 11, fontWeight: 500, color: 'var(--fg-4)' }}>
                        글에 남아 있는 흔적을 그대로 옮겼습니다.
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {dim && label && (
                // 오른쪽 끝 라벨은 눈에 안 띈다. 흐림 위에 얹어 바로 보이게 한다.
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    pointerEvents: 'none',
                  }}
                >
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setRevealed((p) => ({ ...p, [it.logNo]: true }));
                      setOpen(it.logNo);
                    }}
                    style={{
                      pointerEvents: 'auto',
                      minHeight: 36,
                      padding: '0 16px',
                      border: '1px solid var(--line-strong)',
                      borderRadius: 9999,
                      background: '#fff',
                      cursor: 'pointer',
                      fontSize: 13,
                      fontWeight: 700,
                      letterSpacing: '-0.01em',
                      color: 'var(--fg)',
                      boxShadow: '0 2px 10px rgba(23,23,25,0.12)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {label}
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {loadingMore &&
          Array.from({ length: 4 }, (_, i) => <SkeletonRow key={`more-${i}`} narrow={narrow} />)}

        {items && items.length > 0 && !exhausted && (
          <div style={{ padding: '28px 0 4px', display: 'flex', justifyContent: 'center' }}>
            <button
              onClick={more}
              disabled={loadingMore}
              className={loadingMore ? 'cr-pulse' : undefined}
              style={{
                minHeight: 44,
                padding: '0 20px',
                border: '1px solid var(--line-strong)',
                borderRadius: 9999,
                background: 'transparent',
                cursor: loadingMore ? 'default' : 'pointer',
                fontSize: 14,
                fontWeight: 600,
                letterSpacing: '-0.01em',
                color: 'var(--fg-2)',
              }}
            >
              {loadingMore ? '불러오는 중' : '더 보기'}
            </button>
          </div>
        )}

        {items && items.length > 0 && exhausted && (
          <div
            style={{
              padding: '28px 0 0',
              textAlign: 'center',
              fontSize: 13,
              fontWeight: 500,
              color: 'var(--fg-4)',
            }}
          >
            {items.length}건을 모두 확인했습니다
          </div>
        )}

        <div
          style={{
            padding: '40px 0 0',
            fontSize: 11,
            fontWeight: 500,
            color: 'var(--fg-4)',
            letterSpacing: '-0.01em',
          }}
        >
          표시가 없다고 협찬이 아닌 것은 아닙니다. 확인된 흔적만 표시합니다.
        </div>
      </div>

      {/* 모바일 — 근거는 하단 시트로 */}
      {sheet && openVerdict && (
        <div
          onClick={() => setOpen(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 40,
            background: 'rgba(0,0,0,0.45)',
            display: 'flex',
            alignItems: 'flex-end',
          }}
        >
          <div
            className="cr-sheet"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              background: '#fff',
              borderRadius: '16px 16px 0 0',
              padding: '24px 24px 32px',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <ReasonList reasons={openVerdict.reasons} label={labelOf(openVerdict)} big />
            </div>
            <div style={{ marginTop: 18, fontSize: 12, fontWeight: 500, color: 'var(--fg-4)' }}>
              글에 남아 있는 흔적을 그대로 옮겼습니다.
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 24 }}>
              <button
                onClick={() => {
                  if (openItem) setRevealed((p) => ({ ...p, [openItem.logNo]: false }));
                  setOpen(null);
                }}
                style={{
                  flex: 1,
                  height: 48,
                  border: '1px solid var(--line-strong)',
                  borderRadius: 9999,
                  background: 'transparent',
                  cursor: 'pointer',
                  fontSize: 15,
                  fontWeight: 600,
                  letterSpacing: '-0.01em',
                  color: 'var(--fg-3)',
                }}
              >
                다시 가리기
              </button>
              <button
                onClick={() => setOpen(null)}
                style={{
                  flex: 1,
                  height: 48,
                  border: 0,
                  borderRadius: 9999,
                  background: 'var(--line)',
                  cursor: 'pointer',
                  fontSize: 15,
                  fontWeight: 600,
                  letterSpacing: '-0.01em',
                  color: 'var(--fg)',
                }}
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * 근거 — 체험단 업체는 알약으로 묶고, 나머지는 한 줄씩.
 * 점수는 보여 주지 않는다. 사용자가 100점 만점의 기준을 알 길이 없다.
 */
function ReasonList({
  reasons,
  label,
  big,
}: {
  reasons: Reason[];
  label: string | null;
  big?: boolean;
}) {
  const platforms = reasons.filter((r) => r.kind === 'platform');
  const notes = reasons.filter((r) => r.kind !== 'platform');

  return (
    <>
      <div
        style={{
          fontSize: big ? 15 : 12.5,
          fontWeight: 700,
          letterSpacing: '-0.01em',
          color: 'var(--fg)',
        }}
      >
        {label}
      </div>

      {platforms.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
          {platforms.map((r) => (
            <span
              key={r.subject}
              title={r.why}
              style={{
                height: big ? 30 : 27,
                display: 'inline-flex',
                alignItems: 'center',
                padding: '0 11px',
                borderRadius: 9999,
                border: '1px solid var(--line-strong)',
                fontSize: big ? 14 : 13,
                fontWeight: 700,
                letterSpacing: '-0.02em',
                color: 'var(--fg)',
                whiteSpace: 'nowrap',
              }}
            >
              {r.subject}
            </span>
          ))}
          <span
            style={{
              alignSelf: 'center',
              fontSize: big ? 13 : 12.5,
              letterSpacing: '-0.01em',
              color: 'var(--fg-3)',
            }}
          >
            {platforms[0].why}
          </span>
        </div>
      )}

      {notes.map((r) => (
        <div key={r.subject}>
          <div
            style={{
              fontSize: big ? 15 : 14,
              fontWeight: 600,
              letterSpacing: '-0.02em',
              color: 'var(--fg)',
            }}
          >
            {r.subject}
          </div>
          <div
            style={{
              marginTop: 2,
              fontSize: big ? 13 : 12.5,
              lineHeight: 1.5,
              letterSpacing: '-0.01em',
              color: 'var(--fg-3)',
            }}
          >
            {r.why}
          </div>
        </div>
      ))}
    </>
  );
}

/** 이미지가 뜨기 전까지 자리를 스켈레톤으로 채운다. */
function Thumb({ src }: { src: string }) {
  const [loaded, setLoaded] = useState(false);
  if (!src) return <div className="skel" style={{ width: '100%', height: '100%' }} />;
  return (
    <>
      {!loaded && (
        <div className="skel" style={{ position: 'absolute', inset: 0 }} />
      )}
      {/* 네이버 이미지 서버가 리퍼러를 보고 막는다. 리퍼러를 떼고 요청한다. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          display: 'block',
          opacity: loaded ? 1 : 0,
          transition: 'opacity 220ms',
        }}
      />
    </>
  );
}

function SkeletonRow({ narrow }: { narrow: boolean }) {
  return (
    <div style={{ borderBottom: '1px solid var(--line)' }}>
      <div style={{ display: 'flex', gap: 18, padding: '22px 0' }}>
        <div
          className="skel"
          style={{ flex: 'none', width: narrow ? 72 : 104, height: narrow ? 54 : 76 }}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="skel" style={{ height: 15, borderRadius: 3, maxWidth: '82%' }} />
          <div className="skel" style={{ height: 13, borderRadius: 3, marginTop: 10, maxWidth: '58%' }} />
          <div className="skel" style={{ height: 11, borderRadius: 3, marginTop: 12, maxWidth: '30%' }} />
        </div>
      </div>
    </div>
  );
}

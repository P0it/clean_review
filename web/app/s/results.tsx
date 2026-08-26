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
  url: string;
}

interface Verdict {
  grade: 'GREEN' | 'YELLOW' | 'RED' | null;
  score: number;
  evidence: string[];
  confirmed: boolean;
  thumb: string;
  title: string;
  excerpt: string;
}

/** 등급 → 사용자에게 보이는 한 단어. GREEN 은 아무것도 붙이지 않는다. */
function labelOf(v: Verdict | undefined): string | null {
  if (!v || !v.grade || v.grade === 'GREEN') return null;
  if (v.grade === 'YELLOW') return '협찬 의심';
  return v.confirmed ? '협찬' : '협찬 정황';
}

const BATCH = 4; // 네이버에 한꺼번에 몰지 않는다

export function Results({ query, sort }: { query: string; sort: Sort }) {
  const router = useRouter();
  const [q, setQ] = useState(query);
  const [items, setItems] = useState<Item[] | null>(null);
  const [verdicts, setVerdicts] = useState<Record<string, Verdict>>({});
  const [pending, setPending] = useState(true);
  const [hide, setHide] = useState(false);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [narrow, setNarrow] = useState(false);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth < 640);
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // 목록을 먼저 받아 즉시 뿌리고, 판정은 뒤따라 채운다.
  useEffect(() => {
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setItems(null);
    setVerdicts({});
    setRevealed({});
    setOpen(null);
    setPending(true);

    (async () => {
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(query)}&sort=${sort}`,
          { signal: ac.signal },
        );
        const data = (await res.json()) as { items: Item[] };
        if (ac.signal.aborted) return;
        setItems(data.items);

        for (let i = 0; i < data.items.length; i += BATCH) {
          const slice = data.items.slice(i, i + BATCH);
          const got = await Promise.all(
            slice.map(async (it) => {
              try {
                const r = await fetch(
                  `/api/verdict?blogId=${encodeURIComponent(it.blogId)}&logNo=${it.logNo}`,
                  { signal: ac.signal },
                );
                return [it.logNo, (await r.json()) as Verdict] as const;
              } catch {
                return null;
              }
            }),
          );
          if (ac.signal.aborted) return;
          setVerdicts((prev) => {
            const next = { ...prev };
            for (const g of got) if (g) next[g[0]] = g[1];
            return next;
          });
        }
      } finally {
        if (!ac.signal.aborted) setPending(false);
      }
    })();

    return () => ac.abort();
  }, [query, sort]);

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
    if (!items) return '검색 중…';
    if (items.length === 0) return '검색 결과가 없습니다';
    const n = items.length;
    const f = flagged.length;
    if (pending) return narrow ? `${n}건 중 ${f}건 협찬 · 판정 중` : `${n}건 중 ${f}건이 협찬으로 보입니다 · 판정 중`;
    if (hide) return `협찬 ${f}건을 숨겼습니다`;
    return narrow ? `${n}건 중 ${f}건 협찬` : `${n}건 중 ${f}건이 협찬으로 보입니다`;
  })();

  const isEmpty =
    !!items && items.length > 0 && !pending && shown.length === 0 && !hide;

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
          <div style={{ display: 'flex', alignItems: 'center', gap: 24, height: 64 }}>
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
                color: 'var(--fg)',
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
              style={{ flex: 1, minWidth: 0 }}
            >
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="건대 맛집"
                aria-label="검색어"
                style={{
                  width: '100%',
                  border: 0,
                  borderBottom: '1px solid var(--line-strong)',
                  outline: 'none',
                  background: 'transparent',
                  padding: '0 0 7px',
                  fontSize: 15,
                  fontWeight: 500,
                  letterSpacing: '-0.01em',
                  color: 'var(--fg)',
                }}
              />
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
            내돈내산으로 볼 만한 글이 없었어요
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

        {(items ?? Array.from({ length: 6 }, () => null)).map((it, i) => {
          if (!it) return <SkeletonRow key={`sk-${i}`} narrow={narrow} />;
          if (hide && labelOf(verdicts[it.logNo])) return null;
          if (!shown.includes(it)) return null;

          const v = verdicts[it.logNo];
          const label = labelOf(v);
          const analyzing = !v;
          const isRevealed = !!revealed[it.logNo];
          const dim = !!label && !isRevealed;
          const isOpen = open === it.logNo;

          return (
            <div key={it.logNo} style={{ borderBottom: '1px solid var(--line)' }}>
              <div
                onClick={() => dim && setRevealed((p) => ({ ...p, [it.logNo]: true }))}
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
                    width: narrow ? 72 : 104,
                    height: narrow ? 54 : 76,
                    background: 'var(--line)',
                    overflow: 'hidden',
                    filter: dim ? 'blur(5px)' : 'none',
                    opacity: dim ? 0.5 : 1,
                    transition: 'filter 220ms cubic-bezier(0.4,0,0.2,1), opacity 220ms',
                  }}
                >
                  {v?.thumb && (
                    // 네이버 이미지 서버가 리퍼러를 보고 막는다. 리퍼러를 떼고 요청한다.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={v.thumb}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                  )}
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

                    {(label || analyzing) && (
                      <button
                        className={analyzing ? 'cr-pulse' : undefined}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (analyzing) return;
                          setRevealed((p) => ({ ...p, [it.logNo]: true }));
                          setOpen(isOpen ? null : it.logNo);
                        }}
                        style={{
                          flex: 'none',
                          minHeight: 44,
                          padding: '0 0 0 4px',
                          border: 0,
                          background: 'transparent',
                          cursor: analyzing ? 'default' : 'pointer',
                          fontSize: 13,
                          fontWeight: 600,
                          letterSpacing: '-0.01em',
                          color: analyzing ? 'var(--fg-4)' : 'var(--fg-3)',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {analyzing ? '분석 중' : label}
                      </button>
                    )}
                  </div>

                  {isOpen && !narrow && v && (
                    <div
                      style={{
                        margin: '4px 0 14px',
                        padding: '16px 18px',
                        background: 'var(--panel)',
                        maxWidth: 380,
                      }}
                    >
                      <div style={{ fontSize: 13, fontWeight: 600, letterSpacing: '-0.01em' }}>
                        {label} · 신뢰도 {v.score}점
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                          marginTop: 12,
                        }}
                      >
                        {v.evidence.map((line, k) => (
                          <div
                            key={k}
                            style={{
                              fontSize: 13,
                              lineHeight: 1.5,
                              letterSpacing: '-0.01em',
                              color: 'var(--fg-2)',
                            }}
                          >
                            {line}
                          </div>
                        ))}
                      </div>
                      <div style={{ marginTop: 14, fontSize: 11, fontWeight: 500, color: 'var(--fg-4)' }}>
                        대가성 &lsquo;정황·추정&rsquo;일 뿐 단정이 아닙니다.
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        <div
          style={{
            padding: '40px 0 0',
            fontSize: 11,
            fontWeight: 500,
            color: 'var(--fg-4)',
            letterSpacing: '-0.01em',
          }}
        >
          결과는 공개된 글에서 읽어낸 정황·추정이며 단정이 아닙니다.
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
            <div style={{ fontSize: 16, fontWeight: 600, letterSpacing: '-0.02em' }}>
              {labelOf(openVerdict)} · 신뢰도 {openVerdict.score}점
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 16 }}>
              {openVerdict.evidence.map((line, k) => (
                <div
                  key={k}
                  style={{ fontSize: 14, lineHeight: 1.5, letterSpacing: '-0.01em', color: 'var(--fg-2)' }}
                >
                  {line}
                </div>
              ))}
            </div>
            <div style={{ marginTop: 18, fontSize: 12, fontWeight: 500, color: 'var(--fg-4)' }}>
              대가성 &lsquo;정황·추정&rsquo;일 뿐 단정이 아닙니다.
            </div>
            <button
              onClick={() => setOpen(null)}
              style={{
                marginTop: 24,
                width: '100%',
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
      )}
    </div>
  );
}

function SkeletonRow({ narrow }: { narrow: boolean }) {
  return (
    <div style={{ borderBottom: '1px solid var(--line)' }}>
      <div style={{ display: 'flex', gap: 18, padding: '22px 0' }}>
        <div
          className="cr-pulse"
          style={{
            flex: 'none',
            width: narrow ? 72 : 104,
            height: narrow ? 54 : 76,
            background: 'var(--line)',
          }}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="cr-pulse" style={{ height: 16, background: 'var(--line)', maxWidth: '80%' }} />
          <div
            className="cr-pulse"
            style={{ height: 14, background: 'var(--line)', marginTop: 10, maxWidth: '55%' }}
          />
        </div>
      </div>
    </div>
  );
}

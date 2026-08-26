'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

const INTRO_MS = 2000;
const INTRO_KEY = 'cr:intro'; // 세션당 한 번만. 검색하고 돌아올 때마다 기다리게 하지 않는다.

// 메인 — 검색창 하나. 진입하면 워드마크를 두 번 닦고 검색창에 포커스를 준다.
export default function Home() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [focus, setFocus] = useState(false);
  const [intro, setIntro] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let seen = false;
    try {
      seen = sessionStorage.getItem(INTRO_KEY) === '1';
    } catch {
      /* 프라이빗 모드 등에서 막히면 그냥 재생한다 */
    }

    if (seen || reduced) {
      wake();
      return;
    }

    setIntro(true);
    try {
      sessionStorage.setItem(INTRO_KEY, '1');
    } catch {
      /* 저장 못 해도 동작에는 지장 없다 */
    }
    const t = setTimeout(wake, INTRO_MS);
    return () => clearTimeout(t);
  }, []);

  // 포커스 이벤트에만 기대지 않는다 — 창이 활성 상태가 아니면 안 올 수 있다.
  function wake() {
    input.current?.focus();
    setFocus(true);
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (q) router.push(`/s?q=${encodeURIComponent(q)}`);
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '0 24px',
      }}
    >
      <div style={{ height: '20vh', minHeight: 96 }} />

      <div style={{ width: '100%', maxWidth: 640 }}>
        <div
          className={`wordmark intro${intro ? ' run' : ''}`}
          style={{
            fontWeight: 800,
            fontSize: 'clamp(30px, 4.4vw, 40px)',
            letterSpacing: '-0.04em',
            lineHeight: 1.1,
            justifyItems: 'center',
          }}
        >
          {/* 아래에서 위로 — 최종색 / 중간 톤 / 때 낀 검정 */}
          <span className="t2">클린리뷰</span>
          <span className="t1" aria-hidden>클린리뷰</span>
          <span className="t0" aria-hidden>클린리뷰</span>
          <span className="wiper fwd" aria-hidden />
          <span className="wiper back" aria-hidden />
        </div>

        <form
          onSubmit={submit}
          style={{
            marginTop: 36,
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            height: 60,
            padding: '0 24px',
            border: `1px solid ${focus ? 'var(--accent)' : 'var(--line-strong)'}`,
            borderRadius: 9999,
            boxShadow: focus
              ? '0 2px 12px rgba(0,102,255,0.12)'
              : '0 1px 2px rgba(23,23,23,0.06)',
            transition: 'border-color 180ms cubic-bezier(0.4,0,0.2,1), box-shadow 180ms',
          }}
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke={focus ? 'var(--accent)' : 'var(--fg-3)'}
            strokeWidth="1.7"
            strokeLinecap="round"
            style={{ flex: 'none', transition: 'stroke 180ms' }}
            aria-hidden
          >
            <circle cx="11" cy="11" r="6.5" />
            <path d="M16 16l4.5 4.5" />
          </svg>
          <input
            ref={input}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setFocus(true)}
            onBlur={() => setFocus(false)}
            placeholder="건대 맛집"
            aria-label="검색어"
            style={{
              flex: 1,
              minWidth: 0,
              border: 0,
              outline: 'none',
              background: 'transparent',
              padding: 0,
              fontSize: 17,
              fontWeight: 500,
              letterSpacing: '-0.015em',
              color: 'var(--fg)',
            }}
          />
        </form>
      </div>

      <div style={{ flex: 1, minHeight: 64 }} />

      <div
        style={{
          padding: '0 0 28px',
          fontSize: 11,
          fontWeight: 500,
          color: 'var(--fg-4)',
          letterSpacing: '-0.01em',
          textAlign: 'center',
          maxWidth: 640,
        }}
      >
        결과는 공개된 글에서 읽어낸 정황·추정이며 단정이 아닙니다.
      </div>
    </div>
  );
}

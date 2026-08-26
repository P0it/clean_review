'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

// 새로고침할 때마다 재생한다. 홈은 자주 머무는 화면이 아니라 매번 봐도 괜찮다.
// 앞 20% 는 대기 구간이라 화면이 뜨고 잠시 뒤에 닦이기 시작한다.
//
// run 클래스를 서버에서부터 붙여 둔다. JS 로 붙이면 하이드레이션 전까지
// 정적 상태(=최종 회색)가 보였다가 검정으로 튀는 깜빡임이 생긴다.
// 모션을 끈 사용자는 CSS 미디어쿼리가 알아서 걸러 준다.

const PLACEHOLDERS = [
  '건대 맛집',
  '성수 카페',
  '연남동 브런치',
  '을지로 술집',
  '한남동 파스타',
  '망원 디저트',
  '서촌 한식',
  '압구정 오마카세',
  '홍대 맛집',
  '제주 맛집',
  '부산 서면 맛집',
  '광안리 횟집',
  '전주 한옥마을 맛집',
  '대구 동성로 맛집',
  '강릉 카페',
  '여수 밤바다 맛집',
  // 한 바퀴 다 돌면 소재가 떨어진 척한다
  '또 뭐 있지..',
];
const ROTATE_MS = 2000;
const INTRO_MS = 3000; // globals.css 의 --intro-dur 과 맞춘다 (타이머는 보험용)

export default function Home() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [focus, setFocus] = useState(false);
  const [slot, setSlot] = useState(0);
  // 플레이스홀더는 워드마크를 다 닦은 뒤에 내려온다.
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setReady(true);
      return;
    }
    // 정확한 시점은 아래 onAnimationEnd 가 잡는다. 이건 못 받았을 때의 보험.
    const t = setTimeout(() => setReady(true), INTRO_MS + 200);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const id = setInterval(() => setSlot((i) => (i + 1) % PLACEHOLDERS.length), ROTATE_MS);
    return () => clearInterval(id);
  }, [ready]);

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
          className="wordmark intro run"
          // 마지막으로 끝나는 건 중간 톤을 걷어내는 crWipe2 다
          onAnimationEnd={(e) => {
            if (e.animationName === 'crWipe2') setReady(true);
          }}
          style={{
            fontWeight: 800,
            fontSize: 'clamp(30px, 4.4vw, 40px)',
            letterSpacing: '-0.04em',
            lineHeight: 1.1,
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

          <div className="ph-wrap">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => setFocus(true)}
              onBlur={() => setFocus(false)}
              aria-label="검색어"
              style={{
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
            {/* 네이티브 placeholder 는 애니메이션이 안 되므로 겹쳐 그린다 */}
            {ready && !query && (
              <div className="ph-ghost" aria-hidden>
                <span key={slot}>{PLACEHOLDERS[slot]}</span>
              </div>
            )}
          </div>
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
        표시가 없다고 협찬이 아닌 것은 아닙니다. 확인된 흔적만 표시합니다.
      </div>
    </div>
  );
}

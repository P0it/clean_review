// DOM 리소스/태그 수집 (offscreen 파싱 doc · content 라이브 document 공용).
// 협찬 배너는 본문 컨테이너 밖일 수 있어 문서 전체를 스캔한다.

/** 이미지 src(지연로딩 속성 포함)·링크 href 수집 → 플랫폼 도메인 매칭용. */
export function collectResourceUrls(root: ParentNode): string[] {
  const urls = new Set<string>();
  root.querySelectorAll('img').forEach((img) => {
    for (const attr of ['src', 'data-lazy-src', 'data-src', 'data-original']) {
      const v = img.getAttribute(attr);
      if (v) urls.add(v);
    }
  });
  root.querySelectorAll('a[href]').forEach((a) => {
    const v = a.getAttribute('href');
    if (v) urls.add(v);
  });
  return [...urls];
}

/** 해시태그 수집 (#협찬 등). 태그 영역은 본문 컨테이너 밖 → 문서 전체 스캔. */
export function collectTags(root: ParentNode): string[] {
  const tags = new Set<string>();
  // # 접두 텍스트
  root.querySelectorAll('a, span').forEach((el) => {
    const t = (el.textContent || '').trim();
    if (/^#\S/.test(t) && t.length <= 40) tags.add(t.replace(/^#+/, '').trim());
  });
  // 태그 컨테이너 링크 (# 가 CSS로 붙는 경우 대비). 특정 컨테이너만 — 광범위 [class*=tag]는 버튼류 오수집.
  root
    .querySelectorAll('.post_tag a, .wrap_tag a, a.item_tagfont, #tagList a, .blog2_tag a')
    .forEach((a) => {
      const t = (a.textContent || '').replace(/^#+/, '').trim();
      if (t && t.length <= 40) tags.add(t);
    });
  return [...tags];
}

function isNaverHost(host: string): boolean {
  return /(?:^|\.)(?:naver\.com|pstatic\.net|naver\.net)$/i.test(host);
}

/** 진단용: 네이버 외 외부 도메인 리소스 URL (협찬 배너 출처 확인). */
export function externalUrls(urls: string[], limit = 15): string[] {
  const out: string[] = [];
  for (const u of urls) {
    try {
      if (!isNaverHost(new URL(u, 'https://blog.naver.com').hostname)) out.push(u);
    } catch {
      /* skip */
    }
    if (out.length >= limit) break;
  }
  return out;
}

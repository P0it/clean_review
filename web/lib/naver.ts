// 네이버 수집 — 확장앱 offscreen.ts 가 브라우저에서 하던 일을 서버에서 한다.
// DOM 은 linkedom 으로 만들어 shared/extract.ts 를 그대로 재사용한다.
import { parseHTML } from 'linkedom';
import { collectResourceUrls, collectTags } from '@/engine/shared/extract';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

async function fetchText(url: string, revalidate: number): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, 'Accept-Language': 'ko-KR,ko;q=0.9' },
      next: { revalidate },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

// ── 검색 결과 목록 ────────────────────────────────────────────
// 통합검색(where=blog)은 블로그를 두 건만 끼워 주고, ssc=tab.blog.all 이라야
// 서버 HTML 에 30건이 들어온다.
const CARD = '[data-template-id="ugcItem"]';

export interface SearchItem {
  blogId: string;
  logNo: string;
  title: string;
  author: string;
  date: string;
  /** SERP 카드에 이미 들어 있는 썸네일. 본문을 받기 전에 바로 그린다. */
  thumb: string;
  url: string;
}

const DATE_RE = /^(\d{4}\.\s*\d{1,2}\.\s*\d{1,2}\.?|어제|오늘|\d+\s*(초|분|시간|일|주|개월|년)\s*전)$/;

const SR_NOISE = /새\s*창\s*(열림|열기)/g;

/** 엔티티가 한 번 더 감싸인 채로 오는 값이 있어 풀어 준다. */
export function decodeEntities(t: string): string {
  return t
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

/** 텍스트만 남긴다 — 스크린리더 문구 제거 + 공백 정리 + 엔티티 해제. */
function clean(el: Element | null): string {
  if (!el) return '';
  return decodeEntities((el.textContent ?? '').replace(SR_NOISE, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function parseBlogLink(href: string): { blogId: string; logNo: string } | null {
  try {
    const u = new URL(href, 'https://search.naver.com');
    if (!u.host.includes('blog.naver.com')) return null;
    const qb = u.searchParams.get('blogId');
    const ql = u.searchParams.get('logNo');
    if (qb && ql) return { blogId: qb, logNo: ql };
    const m = u.pathname.match(/\/([^/]+)\/(\d{6,})/);
    return m ? { blogId: m[1], logNo: m[2] } : null;
  } catch {
    return null;
  }
}

/** 확장앱 observer.ts 와 같은 기준 — 파워컨텐츠·광고 라벨이면 글이 아니다. */
function isAd(card: Element): boolean {
  if (card.hasAttribute('data-power-content-url')) return true;
  return !!card.querySelector('[data-heatmap-target="articleSourceJSX_adtag"]');
}

export type Sort = 'rel' | 'date';

/** 네이버 정렬 파라미터. 최신순은 결과 집합 자체가 달라진다(추천순과 겹침 0). */
const NSO: Record<Sort, string> = {
  rel: 'so:r,p:all,a:all',
  date: 'so:dd,p:all,a:all',
};

export async function searchBlogs(
  query: string,
  start = 1,
  sort: Sort = 'rel',
): Promise<SearchItem[]> {
  const url =
    'https://search.naver.com/search.naver?ssc=tab.blog.all' +
    `&query=${encodeURIComponent(query)}&start=${start}` +
    `&nso=${encodeURIComponent(NSO[sort])}`;
  const html = await fetchText(url, 60 * 30);
  if (!html) return [];

  const { document } = parseHTML(html);
  const out: SearchItem[] = [];
  const seen = new Set<string>();

  for (const card of Array.from(document.querySelectorAll(CARD))) {
    if (isAd(card as Element)) continue;
    const anchors = Array.from(card.querySelectorAll('a[href*="blog.naver.com"]'));
    let link: { blogId: string; logNo: string } | null = null;
    for (const a of anchors) {
      link = parseBlogLink((a as Element).getAttribute('href') ?? '');
      if (link) break;
    }
    if (!link || seen.has(link.logNo)) continue;
    seen.add(link.logNo);

    // 제목·블로거·날짜는 SERP 카드 안에 이미 있다. 판정을 기다리지 않고 바로 그린다.
    const source = card.querySelector('[data-template-id="articleSource"]');
    const title = clean(card.querySelector('.sds-comps-text-type-headline1'));
    // 블로거명 span 에는 '새 창 열림' 같은 스크린리더용 문구가 형제로 붙어 온다.
    const author = source ? clean(source.querySelector('.sds-comps-text-ellipsis-1')) : '';
    // 날짜는 절대(2026.06.01.)와 상대(2주 전) 두 표기가 섞여 온다.
    // 블로거명 span 에도 같은 type-body2 가 붙어 있어 날짜 꼴로만 고른다.
    const date = source
      ? (Array.from(source.querySelectorAll('.sds-comps-text-type-body2'))
          .map((el) => clean(el as Element))
          .find((t) => DATE_RE.test(t)) ?? '').replace(/\.$/, '')
      : '';
    // 카드 첫 이미지는 블로거 프로필(width=24)이라 건너뛴다.
    const thumb =
      Array.from(card.querySelectorAll('img'))
        .map((im) => {
          const el = im as Element;
          const w = Number(el.getAttribute('width')) || 0;
          const src =
            el.getAttribute('src') ||
            el.getAttribute('data-src') ||
            el.getAttribute('data-lazy-src') ||
            '';
          return w === 24 ? '' : src;
        })
        .find((u) => u.startsWith('http')) ?? '';

    out.push({
      ...link,
      title,
      author,
      date,
      thumb,
      url: `https://blog.naver.com/${link.blogId}/${link.logNo}`,
    });
  }
  return out;
}

// ── 글 본문 ──────────────────────────────────────────────────
const BODY_SELECTORS = ['.se-main-container', '#postViewArea', '.post-view'];

export interface PostContent {
  text: string;
  resourceUrls: string[];
  tags: string[];
  thumb: string;
  title: string;
  excerpt: string;
}

function meta(document: Document, prop: string): string {
  const el = document.querySelector(`meta[property="${prop}"]`);
  return el?.getAttribute('content') ?? '';
}

export async function fetchPost(blogId: string, logNo: string): Promise<PostContent | null> {
  const url =
    'https://blog.naver.com/PostView.naver' +
    `?blogId=${encodeURIComponent(blogId)}&logNo=${encodeURIComponent(logNo)}`;
  // 글은 바뀌지 않는다. 오래 캐시한다.
  const html = await fetchText(url, 60 * 60 * 24 * 7);
  if (!html) return null;

  const { document } = parseHTML(html);
  let container: Element | null = null;
  for (const sel of BODY_SELECTORS) {
    container = document.querySelector(sel);
    if (container) break;
  }
  if (!container) return null;

  const text = (container.textContent ?? '').replace(/\s+/g, ' ').trim();
  const desc = decodeEntities(meta(document, 'og:description'));
  return {
    text,
    // 배너·태그는 본문 컨테이너 밖에 있을 수 있어 문서 전체를 훑는다.
    resourceUrls: collectResourceUrls(document as unknown as ParentNode),
    tags: collectTags(document as unknown as ParentNode),
    thumb: meta(document, 'og:image'),
    title: decodeEntities(meta(document, 'og:title')),
    excerpt: desc.length > 160 ? `${desc.slice(0, 160)}…` : desc,
  };
}

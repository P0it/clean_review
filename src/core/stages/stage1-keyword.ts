// Stage 1 — 정적 텍스트·키워드 블랙리스트 매칭 (MVP 필수). 순수 함수.
import type { Stage1Result, Evidence, CategoryConfig } from '../types';
import { normalizeText, compact } from '../nlp/normalize';
import platformsData from '../../data/platforms.json';
import disclosuresData from '../../data/common-disclosures.json';

const PLATFORM_ALIASES: string[] = platformsData.platforms.flatMap((p) => p.aliases);
const HARD_DISCLOSURES: string[] = disclosuresData.hard;
const SOFT_DISCLOSURES: string[] = disclosuresData.soft;
const DISCLOSURE_TAGS: string[] = (disclosuresData as { tags?: string[] }).tags ?? [];

// 도메인 → 플랫폼명 (협찬 배너/링크 출처 매칭). 소문자 정규화.
const PLATFORM_DOMAINS: ReadonlyArray<{ domain: string; platform: string }> =
  platformsData.platforms.flatMap((p) =>
    ((p as { domains?: string[] }).domains ?? []).map((d) => ({
      domain: d.toLowerCase(),
      platform: p.name,
    })),
  );

function hostOf(url: string): string | null {
  try {
    return new URL(url, 'https://blog.naver.com').hostname.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * url 이 플랫폼 도메인을 가리키면 매칭 정보 반환.
 * 호스트 일치(서브도메인 포함)뿐 아니라, 네이버 이미지 프록시처럼
 * URL 내부(쿼리 src=...)에 도메인이 박힌 경우도 잡는다.
 */
function matchPlatformDomain(url: string): { domain: string; platform: string } | null {
  const host = hostOf(url);
  let hay = url.toLowerCase();
  try {
    hay = decodeURIComponent(url).toLowerCase();
  } catch {
    /* 잘못된 인코딩이면 원문 사용 */
  }
  for (const d of PLATFORM_DOMAINS) {
    if (host === d.domain || (host && host.endsWith(`.${d.domain}`))) return d;
    if (hay.includes(d.domain)) return d; // 프록시/중첩 URL 대응
  }
  return null;
}

/** 본문 하단 30% 영역의 압축 텍스트 (협찬 표기는 보통 글 끝에 등장 → 가중). */
function tailCompact(normalized: string): string {
  const start = Math.floor(normalized.length * 0.7);
  return compact(normalized.slice(start));
}

/**
 * Stage 1: 플랫폼명·공정위 명시 표기 매칭.
 * @param rawText 본문 원문
 * @param category 활성 카테고리(추가 플랫폼 머지). 없으면 공통만.
 */
export function runStage1(
  rawText: string,
  category?: CategoryConfig | null,
  resourceUrls: string[] = [],
  tags: string[] = [],
): Stage1Result {
  const normalized = normalizeText(rawText);
  const body = compact(normalized); // 공백 제거 압축본 (띄어쓰기 회피 대응)
  const tail = tailCompact(normalized);
  const hits: Evidence[] = [];
  let hardFlag = false;
  let softHits = 0;

  // 협찬 표기 태그(#협찬 등) = 블로거 자기-공시 → hard. (태그 영역은 본문 컨테이너 밖)
  const compactTags = tags.map((t) => compact(t)).filter(Boolean);
  for (const dt of DISCLOSURE_TAGS) {
    const c = compact(dt);
    if (compactTags.some((t) => t === c || t.includes(c))) {
      hardFlag = true;
      hits.push({
        stage: 1,
        type: 'DISCLOSURE_PHRASE',
        detail: `협찬 표기 태그: #${dt}`,
        subject: `#${dt}`,
      });
    }
  }

  // 협찬 배너 이미지/링크 출처가 플랫폼 도메인이면 강한 신호 (이미지 표기 우회).
  const domainSeen = new Set<string>();
  for (const url of resourceUrls) {
    const m = matchPlatformDomain(url);
    if (m && !domainSeen.has(m.domain)) {
      domainSeen.add(m.domain);
      hardFlag = true;
      hits.push({
        stage: 1,
        type: 'PLATFORM_DOMAIN',
        detail: `협찬 배너 출처 도메인: ${m.domain} (${m.platform})`,
        subject: m.platform,
      });
    }
  }

  const platformTerms = new Set(
    [...PLATFORM_ALIASES, ...(category?.platforms ?? [])].map((t) => compact(t)),
  );

  // 플랫폼명 적중 → hardFlag
  for (const term of platformTerms) {
    if (term && body.includes(term)) {
      hardFlag = true;
      hits.push({
        stage: 1,
        type: 'PLATFORM_NAME',
        detail: `체험단 플랫폼 언급: "${term}"`,
        subject: term,
      });
    }
  }

  // 공정위 명시 표기(hard) 적중 → hardFlag
  for (const phrase of HARD_DISCLOSURES) {
    const c = compact(phrase);
    if (body.includes(c)) {
      hardFlag = true;
      const inTail = tail.includes(c);
      hits.push({
        stage: 1,
        type: 'DISCLOSURE_PHRASE',
        detail: `대가성 표기${inTail ? '(글 하단)' : ''}: "${phrase}"`,
        subject: `"${phrase}"`,
      });
    }
  }

  // 약한 단서(soft) — hardFlag 가 아니면 softHits 로 누적
  for (const phrase of SOFT_DISCLOSURES) {
    const c = compact(phrase);
    if (body.includes(c)) {
      softHits += 1;
      hits.push({
        stage: 1,
        type: 'DISCLOSURE_PHRASE',
        detail: `협찬 가능성 단서: "${phrase}"`,
        subject: `"${phrase}"`,
        soft: true,
      });
    }
  }

  return { matched: hits.length > 0, hardFlag, softHits, hits };
}

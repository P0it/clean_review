import { NextResponse } from 'next/server';
import { runPipeline } from '@/engine/core/pipeline';
import { mergeAll } from '@/engine/core/category';
import type { Evidence } from '@/engine/core/types';
import { fetchPost } from '@/lib/naver';

/**
 * 사용자에게 보여줄 근거만 골라 "무엇이" / "왜" 두 조각으로 나눈다.
 *
 * 어휘 빈도 기반 신호(솔직·구체성·광고성 표현)는 내부 채점용이라 내보내지
 * 않는다. 판정 이유로 읽히지 않고 오히려 근거를 흐린다.
 */
type Reason =
  | { kind: 'platform'; subject: string; why: string }
  | { kind: 'note'; subject: string; why: string };

function present(e: Evidence): Reason | null {
  // 약한 단서는 근거가 아니다. 플랫폼이 이미 확정된 글에 '협찬' 이라는
  // 낱말이 하나 더 붙어 알약이 두 개로 보이던 문제.
  if (e.soft) return null;
  const s = e.subject ?? '';
  switch (e.type) {
    // 체험단 업체 — 알약으로 묶어 보여 준다
    case 'PLATFORM_DOMAIN':
      return { kind: 'platform', subject: s, why: '협찬 배너가 이 업체에서 옵니다' };
    case 'PLATFORM_NAME':
      return { kind: 'platform', subject: s, why: '본문에 업체 이름이 있습니다' };
    case 'BANNER_HASH':
      return { kind: 'platform', subject: s, why: '이 업체의 협찬 배너와 같습니다' };

    case 'NAVER_AD':
      return { kind: 'note', subject: '네이버 광고', why: '네이버가 광고로 표시한 자리입니다' };
    case 'DISCLOSURE_PHRASE':
      return s.startsWith('#')
        ? { kind: 'note', subject: s, why: '블로거가 직접 단 태그입니다' }
        : { kind: 'note', subject: s, why: '글에 적힌 대가성 표기입니다' };
    case 'HYPE_FLOOD':
      return { kind: 'note', subject: '칭찬만 반복', why: '아쉬운 점 언급이 거의 없습니다' };
    default:
      return null; // HONESTY · SPECIFICITY · PROMO — 내부 채점용
  }
}

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const blogId = p.get('blogId');
  const logNo = p.get('logNo');
  if (!blogId || !logNo) {
    return NextResponse.json({ error: 'blogId·logNo 가 필요합니다' }, { status: 400 });
  }

  const post = await fetchPost(blogId, logNo);
  if (!post) return NextResponse.json({ logNo, grade: null });

  const result = runPipeline(
    {
      logNo,
      text: post.text,
      resourceUrls: post.resourceUrls,
      tags: post.tags,
      category: mergeAll(),
    },
    { sensitivity: 'standard' },
  );

  // 같은 업체가 여러 번 걸리면 한 번만 보여 준다.
  const seen = new Set<string>();
  const reasons = result.evidence
    .map(present)
    .filter((r): r is Reason => !!r && !!r.subject)
    .filter((r) => (seen.has(r.subject) ? false : (seen.add(r.subject), true)));

  // 판정은 사실상 불리언이다. 표본 475건 실측에서 점수만으로 걸린 글은 0건,
  // 걸린 160건은 전부 확정 신호(플랫폼 도메인·이름·배너 해시·명시 표기)였다.
  // 등급·점수는 내부 진단으로만 남기고 밖으로는 예/아니오만 내보낸다.
  return NextResponse.json({
    logNo,
    sponsored:
      result.stageResults.stage1.hardFlag || result.stageResults.stage2a.hashHit,
    reasons,
    thumb: post.thumb,
    title: post.title,
    excerpt: post.excerpt,
  });
}

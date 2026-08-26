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
function present(e: Evidence): { subject: string; why: string } | null {
  const s = e.subject ?? '';
  switch (e.type) {
    case 'NAVER_AD':
      return { subject: '네이버 광고', why: '네이버가 광고로 표시한 자리입니다' };
    case 'PLATFORM_DOMAIN':
      return { subject: s, why: '글에 붙은 협찬 배너가 이 업체에서 옵니다' };
    case 'PLATFORM_NAME':
      return { subject: s, why: '본문에 이 체험단 업체 이름이 있습니다' };
    case 'BANNER_HASH':
      return { subject: s, why: '이 업체의 협찬 배너 이미지와 같습니다' };
    case 'DISCLOSURE_PHRASE':
      return s.startsWith('#')
        ? { subject: s, why: '블로거가 직접 단 태그입니다' }
        : { subject: s, why: '글에 적힌 대가성 표기입니다' };
    case 'HYPE_FLOOD':
      return { subject: '칭찬만 반복', why: '아쉬운 점 언급이 거의 없습니다' };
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
    .filter((r): r is { subject: string; why: string } => !!r && !!r.subject)
    .filter((r) => (seen.has(r.subject) ? false : (seen.add(r.subject), true)));

  return NextResponse.json({
    logNo,
    grade: result.grade,
    score: result.score,
    reasons,
    confirmed: result.stageResults.stage1.hardFlag || result.stageResults.stage2a.hashHit,
    thumb: post.thumb,
    title: post.title,
    excerpt: post.excerpt,
  });
}

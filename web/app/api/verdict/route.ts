import { NextResponse } from 'next/server';
import { runPipeline } from '../../../../src/core/pipeline';
import { mergeAll } from '../../../../src/core/category';
import { fetchPost } from '@/lib/naver';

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

  return NextResponse.json({
    logNo,
    grade: result.grade,
    score: result.score,
    // 근거는 사용자에게 보여줄 문장만.
    evidence: result.evidence.map((e) => e.detail),
    confirmed: result.stageResults.stage1.hardFlag || result.stageResults.stage2a.hashHit,
    thumb: post.thumb,
    title: post.title,
    excerpt: post.excerpt,
  });
}

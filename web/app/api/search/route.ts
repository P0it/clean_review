import { NextResponse } from 'next/server';
import { searchBlogs } from '@/lib/naver';

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const q = p.get('q')?.trim();
  if (!q) return NextResponse.json({ error: '검색어가 없습니다' }, { status: 400 });
  const sort = p.get('sort') === 'date' ? 'date' : 'rel';
  const items = await searchBlogs(q, 1, sort);
  return NextResponse.json({ query: q, sort, items });
}

import { Suspense } from 'react';
import { Results, type Sort } from './results';

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; sort?: string }>;
}) {
  const { q, sort } = await searchParams;
  const query = (q ?? '').trim();
  const s: Sort = sort === 'date' ? 'date' : 'rel';
  if (!query) {
    return (
      <div style={{ maxWidth: 720, margin: '0 auto', padding: '88px 24px' }}>
        <div style={{ fontSize: 17, fontWeight: 600 }}>검색어가 없습니다</div>
      </div>
    );
  }
  return (
    <Suspense>
      <Results query={query} sort={s} />
    </Suspense>
  );
}

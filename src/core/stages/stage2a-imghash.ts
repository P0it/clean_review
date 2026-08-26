// Stage 2a — 이미지 지문(dHash) 매칭. 순수 함수 (해시값 입력 → 적중 판정).
// dHash 계산(OffscreenCanvas)은 추출 레이어(content/offscreen)에서 수행하고,
// 여기서는 64bit hex 해시들을 알려진 배너 해시 DB와 해밍거리로 퍼지 매칭만 한다.
import type { Stage2aResult, Evidence } from '../types';
import bannerData from '../../data/banner-hashes.json';

interface BannerEntry {
  hash: string;
  label: string;
  platform: string;
}
const KNOWN_BANNERS: BannerEntry[] = bannerData.hashes;

/** 두 64bit hex 해시(16자) 간 해밍거리. 형식 불량이면 64(=최대 불일치) 반환. */
export function hammingDistance(a: string, b: string): number {
  if (a.length !== 16 || b.length !== 16) return 64;
  let dist = 0;
  for (let i = 0; i < 16; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    if (Number.isNaN(x)) return 64;
    while (x) {
      dist += x & 1;
      x >>= 1;
    }
  }
  return dist;
}

/**
 * Stage 2a: 후보 이미지 해시들을 배너 DB와 대조.
 * @param imageHashes 추출 레이어가 계산한 dHash(64bit hex) 목록
 * @param hammingThreshold 퍼지 매칭 임계 (config, 기본 ≤6)
 */
export function runStage2a(imageHashes: string[] = [], hammingThreshold = 6): Stage2aResult {
  const hits: Evidence[] = [];
  let hashHit = false;

  for (const imgHash of imageHashes) {
    for (const banner of KNOWN_BANNERS) {
      const d = hammingDistance(imgHash, banner.hash);
      if (d <= hammingThreshold) {
        hashHit = true;
        hits.push({
          stage: 2,
          type: 'BANNER_HASH',
          detail: `협찬 배너/스티커 이미지 일치: ${banner.label} (거리 ${d})`,
          subject: banner.platform,
        });
        break; // 한 이미지가 여러 배너와 매칭될 필요 없음
      }
    }
  }

  return { hashHit, hits };
}

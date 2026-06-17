// dHash(64bit) 계산. OffscreenCanvas 그레이스케일 9×8 축소 → 인접 픽셀 비교 → hex 16자.
// content/offscreen 컨텍스트에서 사용 (canvas 의존이라 core/ 가 아닌 shared/).

const W = 9; // 가로 9 → 인접 비교로 8비트 ×8행 = 64bit
const H = 8;

function bitsToHex(bits: number[]): string {
  let hex = '';
  for (let i = 0; i < 64; i += 4) {
    const nibble = (bits[i] << 3) | (bits[i + 1] << 2) | (bits[i + 2] << 1) | bits[i + 3];
    hex += nibble.toString(16);
  }
  return hex;
}

/** ImageBitmap → dHash hex. 실패 시 null. */
export function dhashFromBitmap(bitmap: ImageBitmap): string | null {
  try {
    const canvas = new OffscreenCanvas(W, H);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0, W, H);
    const { data } = ctx.getImageData(0, 0, W, H);

    // 그레이스케일
    const gray: number[] = [];
    for (let i = 0; i < data.length; i += 4) {
      gray.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    }

    // 행마다 인접 픽셀 좌>우 비교 → 비트
    const bits: number[] = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W - 1; x++) {
        const left = gray[y * W + x];
        const right = gray[y * W + x + 1];
        bits.push(left > right ? 1 : 0);
      }
    }
    return bitsToHex(bits);
  } catch {
    return null;
  }
}

/** 이미지 URL(blob/same-origin) → dHash. fetch→createImageBitmap 사용. */
export async function dhashFromUrl(url: string): Promise<string | null> {
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    const bitmap = await createImageBitmap(blob);
    const hash = dhashFromBitmap(bitmap);
    bitmap.close();
    return hash;
  } catch {
    return null;
  }
}

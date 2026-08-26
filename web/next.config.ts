import type { NextConfig } from 'next';

const config: NextConfig = {
  // 판정 엔진(src/core)을 복사하지 않고 프로젝트 밖에서 그대로 가져다 쓴다.
  experimental: { externalDir: true },
  images: {
    // 블로그 대표 이미지는 네이버 CDN 에 있다.
    remotePatterns: [
      { protocol: 'https', hostname: '**.pstatic.net' },
      { protocol: 'https', hostname: '**.naver.net' },
    ],
  },
};

export default config;

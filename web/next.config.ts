import type { NextConfig } from 'next';

const config: NextConfig = {
  images: {
    // 블로그 대표 이미지는 네이버 CDN 에 있다.
    remotePatterns: [
      { protocol: 'https', hostname: '**.pstatic.net' },
      { protocol: 'https', hostname: '**.naver.net' },
    ],
  },
};

export default config;

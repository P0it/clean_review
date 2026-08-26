import type { NextConfig } from 'next';

const config: NextConfig = {
  // 레포 루트에도 lockfile 이 있어 Next 가 워크스페이스 루트를 위로 잡는다.
  // 추적 범위를 이 앱으로 못 박아 함수 번들에 확장앱 파일이 딸려가지 않게 한다.
  outputFileTracingRoot: __dirname,
  images: {
    // 블로그 대표 이미지는 네이버 CDN 에 있다.
    remotePatterns: [
      { protocol: 'https', hostname: '**.pstatic.net' },
      { protocol: 'https', hostname: '**.naver.net' },
    ],
  },
};

export default config;

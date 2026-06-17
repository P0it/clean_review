# 클린리뷰 (CleanReview)

네이버 블로그·검색 결과에서 대가성(협찬·원고료) 정황을 탐지해 **내돈내산 신뢰도**를 보여주는 Chromium/웨일 브라우저 확장앱. **모든 분석은 브라우저 안에서 완결**되며 외부 LLM·클라우드 OCR을 쓰지 않습니다(비용 0원).

## 개발

```bash
npm install
npm run dev      # 개발 빌드 (HMR)
npm run build    # 프로덕션 빌드 → dist/
npm test         # 코어 엔진 회귀 테스트 (Vitest)
```

### 확장앱 로드
1. `npm run build`
2. Chrome `chrome://extensions` → 개발자 모드 → "압축해제된 확장 프로그램 로드" → `dist/` 선택
3. 웨일도 동일 (`whale://extensions`). 사이드바는 `sidebar_action` 로 노출.

## 아키텍처 (MVP Phase 0)

```
content/  진입점·프레임분기(iframe 본문 돌파)·추출·뱃지주입·무한스크롤 옵저버
core/     플랫폼 비종속 순수 엔진 (DOM·chrome.* 비의존, 테스트 대상)
          stage1(키워드) + stage2a(이미지 dHash) + stage3(사전 스코어링) → scorer
background/ 메시지 라우팅 · 캐시 · 선제분석(prefetch) 큐 + ToS 가드
offscreen/  PostView.naver fetch → DOMParser → pipeline (CORS·DOMParser 동시 가능 컨텍스트)
popup/ sidebar/ 설정 UI · 리포트
data/     플랫폼·표기·배너해시·사전·카테고리 JSON (코드가 아닌 데이터로 확장)
```

### 단계
- **Stage 1** 텍스트: 체험단 플랫폼명·공정위 표기 매칭 (hardFlag → 거의 확정 RED)
- **Stage 2a** 이미지: 배너/스티커 dHash(64bit) ↔ `banner-hashes.json` 해밍거리 퍼지 매칭
- **Stage 3** 사전: 감성/honesty/hype/specificity/boilerplate + **긍정어 도배 지수**

> 결과는 항상 대가성 **'정황·추정'** 이며 단정이 아닙니다. 정밀도를 재현율보다 우선하며, 애매하면 🟡(판단보류)로 둡니다.

## Phase 1+ (예약)
- Stage 2b OCR (Tesseract.js, 해시 미적중 신종 이미지) — `workers/`·`public/tesseract/` 자기호스팅
- Stage 3 사전 고도화 + `nlp/negation·intensifier` 정식 분리
- 원격 설정(Supabase)으로 사전·배너해시 당일 배포

## 가중치·임계값 튜닝
모든 값은 `src/shared/config.ts` 의 민감도 프로필(표준/엄격)에 모여 있습니다. `tests/fixtures/posts.ts` 픽스처로 회귀 검증하며 조정하세요.

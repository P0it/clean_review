// 경량 한국어 정규화 (PRD core/nlp/normalize). 형태소 분석기 없이 회피 표기를 무력화.

const ZERO_WIDTH = /[​-‍﻿­]/g; // zero-width / soft hyphen
const COMBINING_JAMO = /[ᄀ-ᇿ㄰-㆏ꥠ-꥿ힰ-퟿]/g; // 단독 자모 (자모 분리 회피)

/**
 * 본문 텍스트 정규화:
 * - zero-width 문자 제거 (단어 사이에 끼워 검색 회피하는 패턴 차단)
 * - 단독 자모(분리된 ㅎ ㅕ ㅂ 등) 제거
 * - 연속 공백/개행 단일화, NFC 정규화
 */
export function normalizeText(raw: string): string {
  if (!raw) return '';
  return raw
    .normalize('NFC')
    .replace(ZERO_WIDTH, '')
    .replace(COMBINING_JAMO, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 매칭용: 공백까지 제거한 압축 형태 (이미지/스티커 텍스트나 띄어쓰기 회피 대응). */
export function compact(text: string): string {
  return normalizeText(text).replace(/\s+/g, '');
}

/** 어절(공백 단위 토큰) 배열. 길이 정규화·창(window) 처리에 사용. */
export function tokenize(text: string): string[] {
  const n = normalizeText(text);
  return n ? n.split(' ') : [];
}

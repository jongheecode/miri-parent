// 받침이 있으면 '이'를 붙여 부르는 이름 (하린 → 하린이, 서아 → 서아)
export function callName(name: string): string {
  const n = name.trim();
  const last = n.charCodeAt(n.length - 1);
  const hangul = last >= 0xac00 && last <= 0xd7a3;
  return hangul && (last - 0xac00) % 28 !== 0 ? n + '이' : n;
}

/** 받침에 따라 조사를 고른다: josa('애착', '이', '가') → '애착이', josa('학습 흥미', '이', '가') → '학습 흥미가' */
export function josa(word: string, withFinal: string, withoutFinal: string): string {
  const last = word.trim().charCodeAt(word.trim().length - 1);
  const hangul = last >= 0xac00 && last <= 0xd7a3;
  return word + (hangul && (last - 0xac00) % 28 !== 0 ? withFinal : withoutFinal);
}

// 받침이 있으면 '이'를 붙여 부르는 이름 (하린 → 하린이, 서아 → 서아)
export function callName(name: string): string {
  const n = name.trim();
  const last = n.charCodeAt(n.length - 1);
  const hangul = last >= 0xac00 && last <= 0xd7a3;
  return hangul && (last - 0xac00) % 28 !== 0 ? n + '이' : n;
}

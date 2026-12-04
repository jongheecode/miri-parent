/** 알림을 눌렀을 때 갈 화면. 서버가 data.screen으로 알려 준다 (공동 사건은 friends), 없으면 아이 대화 */
export function pushTarget(data: unknown): '/friends' | '/chat' {
  const screen = (data as { screen?: unknown } | null)?.screen;
  return screen === 'friends' ? '/friends' : '/chat';
}

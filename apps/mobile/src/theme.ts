// design-guide.md, design/reference/*.dc.html의 값
// '반반' 디자인(시간이 흐르는 동네 그림책)의 색. 기존 이름은 역할에 맞는 새 값으로 이어 쓴다 (pink = 주 행동인 감색)
export const colors = {
  pink: '#C2491D', // persimmon: 주 행동은 한 화면에 하나
  pinkEdge: '#963512', // persimmon-press
  pinkInk: '#A93F17', // persimmon-ink
  mom: '#C2491D', // parent-a
  momInk: '#A93F17',
  momInk2: '#A93F17',
  dad: '#2F5F8F', // parent-b (sky)
  dadInk: '#2F5F8F',
  mint: '#2F6B45', // leaf: 성장·친구
  mintInk: '#2F6B45',
  up: '#2F6B45',
  butter: '#F2C14E', // 지금·오늘·새 소식 (면 전용)
  butterEdge: '#C99A2A',
  butterInk: '#2E2620',
  alert: '#F2C14E',
  down: '#A2332B', // 시스템 오류에만
  ink: '#2E2620',
  ink2: '#66584B',
  ink3: '#A6978A',
  panel: '#FFFDF8', // paper-raised
  panelEdge: '#E5DAC8', // line
  blush: '#FBF6EC', // paper
  veil: 'rgba(251,246,236,0.6)',
  btn2Border: '#E5DAC8',
  btn2Edge: '#D9CCB7',
  choiceBg: '#FFFDF8',
  choiceBorder: '#E5DAC8',
  choicePressed: '#FBE2D4',
  track: '#F2EADB',
  focus: '#2357A6',
  // 반반 크레용 색 (의미가 정해져 있다)
  paper: '#FBF6EC',
  paperSunken: '#F2EADB',
  line: '#E5DAC8',
  lineStrong: '#9B8873',
  crayon: '#4A3A2E',
  persimmonSoft: '#FBE2D4',
  leaf: '#2F6B45',
  leafSoft: '#E0EEDF',
  sky: '#2F5F8F',
  skySoft: '#DDE9F4',
  rose: '#A23D55',
  roseSoft: '#F7DDE3',
  plum: '#6E4C8E',
  plumSoft: '#ECE3F4',
  butterSoft: '#FCEFC9',
  teal: '#1F6B66',
  tealSoft: '#DCEFEC',
  cheek: '#F2A3A3',
  sceneDawn: '#F8DCC6',
  sceneDay: '#DCEBF3',
  sceneDusk: '#F3C6A3',
  sceneNight: '#2A2F52',
  sceneWall: '#F6EBD9',
  sceneFloor: '#E6D1B2',
} as const;

/** 밤 테마: 아이가 자는 시간에는 화면 전체가 조용해진다 (반반 dark) */
export const night = {
  paper: '#1B1E2C',
  panel: '#252938',
  paperSunken: '#2E3346',
  line: '#383E55',
  ink: '#F3EDE2',
  ink2: '#B9B4C8',
  pink: '#F08B5E',
  pinkEdge: '#B9603A',
  onPink: '#2A1308',
  sceneWall: '#2A2D40',
  sceneFloor: '#38344A',
  sceneNight: '#161A30',
  butterSoft: '#3D3420',
} as const;

export const shadow = {
  paper: '0 1px 0 #E5DAC8, 0 6px 16px rgba(80,56,30,0.10)',
  press: '0 3px 0 #963512',
  pressNeutral: '0 3px 0 #D9CCB7',
} as const;

export const fonts = {
  title: 'Jua_400Regular',
  body: 'GowunDodum_400Regular',
  hand: 'Gaegu_700Bold',
  kid: 'GamjaFlower_400Regular', // 아이 방 말풍선: 아이가 직접 쓴 것 같은 삐뚤빼뚤한 손글씨
} as const;

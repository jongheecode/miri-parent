import Svg, { Path } from 'react-native-svg';

import { colors } from '@/theme';

// 디자인 원본에 있는 선 아이콘 (뒤로, 알림, 결산, 기록, 닫기)과 같은 굵기로 그린 설정(조절 막대)
const paths = {
  back: ['M15 18l-6-6 6-6'],
  bell: ['M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9', 'M10.3 21a1.94 1.94 0 0 0 3.4 0'],
  report: ['M5 20V12M12 20V5M19 20v-9'],
  log: ['M5 7h14M5 12h14M5 17h9'],
  close: ['M6 6l12 12M18 6L6 18'],
  // 아이 방 아래 탭: 동네(접힌 지도), 친구네(두 사람), 대화(말풍선)
  map: ['M9 4L3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5z', 'M9 4v13.5M15 6.5V20'],
  people: [
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
    'M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5',
    'M16 4.5a3.2 3.2 0 0 1 0 6.3M18.5 14.8c1.6.8 2.6 2.6 3 5.2',
  ],
  chat: ['M20 12a7.5 7.5 0 0 1-11.1 6.6L4 20l1.4-4.6A7.5 7.5 0 1 1 20 12z'],
  home: ['M4 11 12 4l8 7v9h-6v-6h-4v6H4z'],
  moon: ['M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z'],
  book: ['M4 5.5c3-1 6-.5 8 1 2-1.5 5-2 8-1V19c-3-1-6-.5-8 1-2-1.5-5-2-8-1z', 'M12 6.5V20'],
  // 미션·가게: 장바구니, 사진
  bag: [
    'M5 8h14l-1.2 11.5a1.5 1.5 0 0 1-1.5 1.5H7.7a1.5 1.5 0 0 1-1.5-1.5z',
    'M9 8V6.5a3 3 0 0 1 6 0V8',
  ],
  camera: ['M4 8h3l1.5-2.5h7L17 8h3v11H4z', 'M12 16.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
  settings: ['M4 7h9M17 7h3M15 5v4', 'M4 12h3M11 12h9M9 10v4', 'M4 17h11M19 17h1M17 15v4'],
};

export type IconName = keyof typeof paths;

export function Icon({
  name,
  size = 22,
  color = colors.ink,
  strokeWidth = 2.6,
}: {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name].map((d) => (
        <Path key={d} d={d} />
      ))}
    </Svg>
  );
}

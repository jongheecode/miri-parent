import Svg, { Path } from 'react-native-svg';

import { colors } from '@/theme';

// 디자인 원본에 있는 선 아이콘만 (뒤로, 알림, 결산, 기록, 닫기)
const paths = {
  back: ['M15 18l-6-6 6-6'],
  bell: ['M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9', 'M10.3 21a1.94 1.94 0 0 0 3.4 0'],
  report: ['M5 20V12M12 20V5M19 20v-9'],
  log: ['M5 7h14M5 12h14M5 17h9'],
  close: ['M6 6l12 12M18 6L6 18'],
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

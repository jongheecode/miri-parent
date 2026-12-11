import type { ReactNode } from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import type { PlaceId } from '@/data';
import { colors, night } from '@/theme';

// 홈 장면 그림 (반반 '시간이 흐르는 동네 그림책'): 크레용 선(2.5px, 둥근 끝)과 평평한 면.
// 창밖 하늘이 시각을 말한다: 새벽 → 낮 → 저녁 → 밤. 아이는 이 그림 위에 따로 얹는다
export type Phase = 'dawn' | 'day' | 'dusk' | 'night';

export function phaseOf(d: Date): Phase {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h >= 6 && h < 9) return 'dawn';
  if (h >= 9 && h < 17) return 'day';
  if (h >= 17 && h < 20) return 'dusk';
  return 'night';
}

const C = colors.crayon;
const line = {
  stroke: C,
  strokeWidth: 2.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};
const thin = {
  stroke: C,
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};
const strokeOnly = { ...thin, fill: 'none' };

export const SCENE_W = 336;
export const SCENE_H = 390;
export const SCENE_FLOOR = 282; // 바닥이 시작하는 높이 (그림 좌표)

function skyOf(phase: Phase, dark: boolean) {
  if (phase === 'night') return dark ? night.sceneNight : colors.sceneNight;
  return { dawn: colors.sceneDawn, day: colors.sceneDay, dusk: colors.sceneDusk }[phase];
}

/** 창문: 하늘색이 시각을 말한다 (해, 구름 / 달, 별) */
function Window({
  x,
  y,
  w,
  h,
  phase,
  dark,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  phase: Phase;
  dark: boolean;
}) {
  return (
    <G>
      <Rect x={x} y={y} width={w} height={h} rx={10} fill={skyOf(phase, dark)} {...line} />
      {phase === 'night' ? (
        <>
          <Path
            d={`M${x + w - 34} ${y + 20}a12 12 0 1 0 10 18a10 10 0 1 1 -10 -18z`}
            fill={colors.butterSoft}
          />
          <Circle cx={x + 24} cy={y + 26} r={1.6} fill={colors.butterSoft} />
          <Circle cx={x + 46} cy={y + 60} r={1.4} fill={colors.butterSoft} />
          <Circle cx={x + 70} cy={y + 18} r={1.2} fill={colors.butterSoft} />
        </>
      ) : (
        <>
          <Circle
            cx={x + 30}
            cy={y + 28}
            r={12}
            fill={phase === 'dusk' ? '#E8893A' : colors.butter}
          />
          <Path
            d={`M${x + 62} ${y + 58}q-2-12 10-12q4-9 14-5q10-2 11 8q8 1 6 9z`}
            fill={colors.panel}
            {...thin}
          />
        </>
      )}
      <Path d={`M${x + w / 2} ${y}v${h}M${x} ${y + h / 2}h${w}`} {...strokeOnly} />
    </G>
  );
}

function Room({ phase, dark }: { phase: Phase; dark: boolean }) {
  const wall = dark ? night.sceneWall : colors.sceneWall;
  const floor = dark ? night.sceneFloor : colors.sceneFloor;
  return (
    <G>
      <Rect width={SCENE_W} height={SCENE_H} fill={wall} />
      <Rect y={SCENE_FLOOR} width={SCENE_W} height={SCENE_H - SCENE_FLOOR} fill={floor} />
      <Path d={`M0 ${SCENE_FLOOR}h${SCENE_W}`} {...strokeOnly} />
      {/* 커튼과 창 */}
      <Path d="M18 34h22v124q-12 4-22 0z" fill={colors.roseSoft} {...line} />
      <Path d="M150 34h22v124q-10 4-22 0z" fill={colors.roseSoft} {...line} />
      <Path d="M12 34h166" {...strokeOnly} />
      <Window x={34} y={48} w={120} h={98} phase={phase} dark={dark} />
      <Rect x={28} y={144} width={132} height={8} rx={3} fill={floor} {...line} />
      {/* 책장 */}
      <Rect x={204} y={78} width={110} height={8} rx={3} fill={floor} {...line} />
      <Rect x={212} y={48} width={12} height={30} rx={2} fill={colors.sky} {...thin} />
      <Rect x={226} y={42} width={12} height={36} rx={2} fill={colors.pink} {...thin} />
      <Rect x={240} y={52} width={12} height={26} rx={2} fill={colors.leaf} {...thin} />
      <Rect x={254} y={44} width={12} height={34} rx={2} fill={colors.plum} {...thin} />
      <Circle cx={292} cy={66} r={11} fill={colors.butter} {...line} />
      {/* 액자 */}
      <G transform="rotate(-4 253 137)">
        <Rect x={222} y={112} width={62} height={50} rx={4} fill={colors.panel} {...line} />
        <Path d="M234 150q8-20 18-4t16-8" {...strokeOnly} />
        <Circle cx={270} cy={124} r={5} fill={colors.butter} />
      </G>
      {/* 침대 */}
      <Rect x={214} y={224} width={16} height={78} rx={5} fill={floor} {...line} />
      <Rect x={222} y={252} width={112} height={44} rx={10} fill={colors.skySoft} {...line} />
      <Rect x={230} y={236} width={44} height={22} rx={9} fill={colors.panel} {...line} />
      {/* 러그와 블록 */}
      <Ellipse cx={118} cy={338} rx={100} ry={26} fill={colors.persimmonSoft} {...line} />
      <Rect x={168} y={318} width={22} height={18} rx={3} fill={colors.leaf} {...line} />
      <Rect x={171} y={300} width={18} height={18} rx={3} fill={colors.sky} {...line} />
      <Path d="M170 300l9-12 9 12z" fill={colors.pink} {...line} />
      <Rect x={196} y={326} width={16} height={12} rx={3} fill={colors.plum} {...line} />
      {/* 밤: 스탠드 불빛 */}
      {phase === 'night' && <Circle cx={262} cy={210} r={30} fill={colors.butter} opacity={0.22} />}
    </G>
  );
}

function Classroom({ phase, dark }: { phase: Phase; dark: boolean }) {
  const wall = dark ? night.sceneWall : colors.plumSoft;
  const floor = dark ? night.sceneFloor : colors.sceneFloor;
  return (
    <G>
      <Rect width={SCENE_W} height={SCENE_H} fill={wall} />
      <Rect y={SCENE_FLOOR} width={SCENE_W} height={SCENE_H - SCENE_FLOOR} fill={floor} />
      <Path d={`M0 ${SCENE_FLOOR}h${SCENE_W}`} {...strokeOnly} />
      <Rect x={28} y={46} width={170} height={96} rx={6} fill="#3E5A4A" {...line} />
      <Path
        d="M48 74h60M48 94h90M48 114h44"
        stroke={colors.panel}
        strokeWidth={2}
        strokeLinecap="round"
        opacity={0.8}
      />
      <Rect x={34} y={140} width={158} height={6} rx={2} fill={floor} {...thin} />
      <Window x={226} y={48} w={84} h={84} phase={phase} dark={dark} />
      {/* 책상 두 줄 */}
      {[40, 196].map((x) => (
        <G key={x}>
          <Rect x={x} y={300} width={100} height={14} rx={4} fill={floor} {...line} />
          <Path d={`M${x + 12} 314v34M${x + 88} 314v34`} {...line} />
        </G>
      ))}
    </G>
  );
}

function Outdoors({ phase, dark, kind }: { phase: Phase; dark: boolean; kind: 'park' | 'street' }) {
  const grass = dark ? '#24372E' : colors.leafSoft;
  return (
    <G>
      <Rect width={SCENE_W} height={SCENE_H} fill={skyOf(phase, dark)} />
      {phase === 'night' ? (
        <Path d="M276 54a16 16 0 1 0 13 24a13 13 0 1 1 -13 -24z" fill={colors.butterSoft} />
      ) : (
        <>
          <Circle cx={274} cy={64} r={18} fill={phase === 'dusk' ? '#E8893A' : colors.butter} />
          <Path
            d="M46 98q-2-14 12-14q5-11 17-6q12-2 13 10q10 1 7 10z"
            fill={colors.panel}
            {...thin}
          />
        </>
      )}
      <Rect y={SCENE_FLOOR - 20} width={SCENE_W} height={SCENE_H} fill={grass} />
      <Path d={`M0 ${SCENE_FLOOR - 20}h${SCENE_W}`} {...strokeOnly} />
      {kind === 'park' ? (
        <>
          {/* 나무 */}
          <Rect x={40} y={176} width={14} height={90} rx={5} fill={colors.sceneFloor} {...line} />
          <Circle cx={47} cy={160} r={38} fill={colors.leaf} {...line} />
          {/* 미끄럼틀 */}
          <Path d="M212 262v-84h22v84" fill="none" {...line} />
          <Path d="M218 196h10M218 214h10M218 232h10" {...strokeOnly} />
          <Path
            d="M234 178q40 30 60 84"
            fill="none"
            stroke={colors.pink}
            strokeWidth={10}
            strokeLinecap="round"
          />
          <Path d="M234 178q40 30 60 84" {...strokeOnly} />
          <Ellipse cx={120} cy={330} rx={70} ry={16} fill={colors.butterSoft} {...line} />
        </>
      ) : (
        <>
          <Path d="M0 330h336" stroke={colors.sceneFloor} strokeWidth={40} />
          <Path
            d="M10 330h40M90 330h40M170 330h40M250 330h40"
            stroke={colors.panel}
            strokeWidth={3}
            strokeLinecap="round"
          />
          <Rect x={30} y={150} width={90} height={110} rx={4} fill={colors.panel} {...line} />
          <Path d="M24 152l51-40 51 40z" fill={colors.pink} {...line} />
          <Rect x={222} y={130} width={84} height={130} rx={4} fill={colors.panel} {...line} />
        </>
      )}
    </G>
  );
}

function Shop({
  phase,
  dark,
  kind,
}: {
  phase: Phase;
  dark: boolean;
  kind: 'store' | 'pc' | 'karaoke';
}) {
  const wall = dark ? night.sceneWall : kind === 'karaoke' ? colors.plumSoft : colors.sceneWall;
  const floor = dark ? night.sceneFloor : colors.sceneFloor;
  let props: ReactNode;
  if (kind === 'store') {
    props = [70, 130, 190].map((y) => (
      <G key={y}>
        <Rect x={24} y={y} width={150} height={8} rx={3} fill={floor} {...line} />
        {[34, 62, 90, 118, 146].map((x, i) => (
          <Rect
            key={x}
            x={x}
            y={y - 28}
            width={20}
            height={28}
            rx={4}
            fill={[colors.pink, colors.butter, colors.leaf, colors.sky, colors.plum][(i + y) % 5]}
            {...thin}
          />
        ))}
      </G>
    ));
  } else if (kind === 'pc') {
    props = [30, 130, 230].map((x) => (
      <G key={x}>
        <Rect
          x={x}
          y={170}
          width={76}
          height={54}
          rx={5}
          fill={dark ? '#3B4A6B' : colors.skySoft}
          {...line}
        />
        <Path d={`M${x + 38} 224v14M${x + 20} 240h36`} {...line} />
        <Rect x={x - 6} y={250} width={88} height={10} rx={3} fill={floor} {...line} />
      </G>
    ));
  } else {
    props = (
      <>
        <Rect
          x={60}
          y={60}
          width={216}
          height={130}
          rx={8}
          fill={dark ? '#3B2F52' : colors.panel}
          {...line}
        />
        <Path
          d="M90 110h120M90 136h80"
          stroke={colors.plum}
          strokeWidth={6}
          strokeLinecap="round"
        />
        <Rect x={150} y={230} width={10} height={52} rx={4} fill={C} />
        <Circle cx={155} cy={226} r={10} fill={colors.panel} {...line} />
      </>
    );
  }
  return (
    <G>
      <Rect width={SCENE_W} height={SCENE_H} fill={wall} />
      <Rect y={SCENE_FLOOR} width={SCENE_W} height={SCENE_H - SCENE_FLOOR} fill={floor} />
      <Path d={`M0 ${SCENE_FLOOR}h${SCENE_W}`} {...strokeOnly} />
      {kind === 'store' && <Window x={214} y={54} w={96} h={86} phase={phase} dark={dark} />}
      {props}
    </G>
  );
}

/** 사진이 아직 없는 곳 (대학생·청년, 서점·장난감 가게): 같은 크레용 결로 그린다 */
function Extra({ phase, dark, kind }: { phase: Phase; dark: boolean; kind: ExtraKind }) {
  const wall = dark
    ? night.sceneWall
    : {
        office: colors.skySoft,
        campus: colors.plumSoft,
        studio: colors.sceneWall,
        books: colors.leafSoft,
        toys: colors.butterSoft,
      }[kind];
  const floor = dark ? night.sceneFloor : colors.sceneFloor;
  const palette = [colors.pink, colors.butter, colors.leaf, colors.sky, colors.plum, colors.rose];
  let props: ReactNode = null;
  if (kind === 'office') {
    props = (
      <>
        <Window x={214} y={46} w={96} h={96} phase={phase} dark={dark} />
        {[26, 150].map((x) => (
          <G key={x}>
            <Rect
              x={x + 18}
              y={196}
              width={70}
              height={48}
              rx={5}
              fill={dark ? '#3B4A6B' : colors.panel}
              {...line}
            />
            <Path d={`M${x + 53} 244v14`} {...line} />
            <Rect x={x} y={258} width={110} height={10} rx={3} fill={floor} {...line} />
            <Path d={`M${x + 10} 268v40M${x + 100} 268v40`} {...line} />
          </G>
        ))}
        <Rect x={34} y={60} width={120} height={70} rx={6} fill={colors.panel} {...line} />
        <Path d="M50 110l22 -20 18 12 24 -26 24 16" {...strokeOnly} />
        <Ellipse cx={300} cy={300} rx={14} ry={6} fill={floor} {...thin} />
        <Path d="M300 296c-8 -20 -2 -34 0 -40c2 6 8 20 0 40z" fill={colors.leaf} {...thin} />
      </>
    );
  } else if (kind === 'campus') {
    props = (
      <>
        <Rect
          x={40}
          y={40}
          width={256}
          height={110}
          rx={6}
          fill={dark ? '#2E3A33' : colors.panel}
          {...line}
        />
        <Path
          d="M66 74h140M66 98h190M66 122h100"
          stroke={colors.plum}
          strokeWidth={4}
          strokeLinecap="round"
          opacity={0.7}
        />
        {[214, 258, 302].map((y, row) => (
          <Rect
            key={y}
            x={20 - row * 4}
            y={y}
            width={296 + row * 8}
            height={14}
            rx={4}
            fill={floor}
            {...line}
          />
        ))}
      </>
    );
  } else if (kind === 'studio') {
    props = (
      <>
        <Window x={36} y={52} w={90} h={90} phase={phase} dark={dark} />
        <Rect x={186} y={238} width={134} height={40} rx={10} fill={colors.panel} {...line} />
        <Rect x={186} y={226} width={40} height={20} rx={8} fill={colors.skySoft} {...thin} />
        <Rect x={30} y={236} width={110} height={10} rx={3} fill={floor} {...line} />
        <Path d="M40 246v40M130 246v40" {...line} />
        <Path d="M62 236l10 -26h46l-8 26z" fill={dark ? '#3B4A6B' : colors.skySoft} {...line} />
        <Rect x={200} y={80} width={100} height={8} rx={3} fill={floor} {...thin} />
        {[206, 224, 242, 260].map((x, i) => (
          <Rect key={x} x={x} y={56} width={14} height={24} rx={3} fill={palette[i]} {...thin} />
        ))}
      </>
    );
  } else if (kind === 'books') {
    props = (
      <>
        {[60, 126, 192].map((y, row) => (
          <G key={y}>
            <Rect x={18} y={y + 46} width={300} height={8} rx={3} fill={floor} {...line} />
            {Array.from({ length: 14 }, (_, i) => (
              <Rect
                key={i}
                x={24 + i * 21}
                y={y + (i % 3) * 4}
                width={17}
                height={46 - (i % 3) * 4}
                rx={2}
                fill={palette[(i + row * 2) % palette.length]}
                {...thin}
              />
            ))}
          </G>
        ))}
        <Rect x={196} y={262} width={124} height={20} rx={5} fill={floor} {...line} />
      </>
    );
  } else {
    props = (
      <>
        {[86, 170].map((y) => (
          <Rect key={y} x={18} y={y} width={300} height={8} rx={3} fill={floor} {...line} />
        ))}
        {[40, 110, 180, 250].map((x, i) => (
          <Circle key={x} cx={x} cy={70} r={15} fill={palette[i]} {...thin} />
        ))}
        {[30, 70, 110, 150].map((x, i) => (
          <Rect
            key={x}
            x={x}
            y={140}
            width={28}
            height={28}
            rx={4}
            fill={palette[(i + 2) % palette.length]}
            {...thin}
          />
        ))}
        <G>
          <Circle cx={250} cy={146} r={18} fill={colors.butter} {...line} />
          <Circle cx={236} cy={130} r={7} fill={colors.butter} {...thin} />
          <Circle cx={264} cy={130} r={7} fill={colors.butter} {...thin} />
        </G>
        <Rect x={40} y={250} width={90} height={32} rx={6} fill={colors.rose} {...line} />
        <Circle cx={60} cy={286} r={8} fill={C} />
        <Circle cx={110} cy={286} r={8} fill={C} />
      </>
    );
  }
  return (
    <G>
      <Rect width={SCENE_W} height={SCENE_H} fill={wall} />
      <Rect y={SCENE_FLOOR} width={SCENE_W} height={SCENE_H - SCENE_FLOOR} fill={floor} />
      <Path d={`M0 ${SCENE_FLOOR}h${SCENE_W}`} {...strokeOnly} />
      {props}
    </G>
  );
}

export type ExtraKind = 'office' | 'campus' | 'studio' | 'books' | 'toys';
const extraKinds: ExtraKind[] = ['office', 'campus', 'studio', 'books', 'toys'];

/** 장소별 장면. room은 아이 방 기준 장소(어린이집·유치원은 school) */
export function Scene({
  place,
  phase,
  dark,
  width,
  height,
}: {
  place: PlaceId | 'street' | ExtraKind;
  phase: Phase;
  dark: boolean;
  width: number;
  height: number;
}) {
  return (
    <Svg
      width={width}
      height={height}
      viewBox={`0 0 ${SCENE_W} ${SCENE_H}`}
      preserveAspectRatio="xMidYMid slice"
    >
      {(extraKinds as string[]).includes(place) ? (
        <Extra phase={phase} dark={dark} kind={place as ExtraKind} />
      ) : place === 'home' ? (
        <Room phase={phase} dark={dark} />
      ) : place === 'school' || place === 'academy' ? (
        <Classroom phase={phase} dark={dark} />
      ) : place === 'park' || place === 'street' ? (
        <Outdoors phase={phase} dark={dark} kind={place === 'park' ? 'park' : 'street'} />
      ) : (
        <Shop phase={phase} dark={dark} kind={place as 'store' | 'pc' | 'karaoke'} />
      )}
    </Svg>
  );
}

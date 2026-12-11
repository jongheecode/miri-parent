import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

// 홈 가운데에 서 있는 아이 캐릭터 (새로 그린 그림). 생김새(피부·머리·옷 색)는 서버가 얼굴 사진과 같은 값으로 준다.
// 나이에 따라 비율이 바뀐다: 아기는 머리가 크고 앉아 있고, 자랄수록 다리가 길어지고 머리가 작아진다
export type Look = { skin: string; hair: string; shirt: string; longHair: boolean };
export type KidMood = 'happy' | 'normal' | 'sad';
// shy: 움츠림(위축·불안), cross: 팔짱(반항·공격성) — 성격 경로에 따라 서 있는 모습이 달라진다 (PRD-v2 1-2)
export type KidPose = 'stand' | 'stepA' | 'stepB' | 'cheer' | 'sleep' | 'shy' | 'cross';

export const defaultLook: Look = {
  skin: '#F8D3B2',
  hair: '#3B2A22',
  shirt: '#F58AA6',
  longHair: false,
};

const INK = '#2B2024';
const PAPER = '#FFFDF9'; // 종이 인형 테두리
const CRAYON = '#4A3A2E'; // 그림책 크레용 선
const MOUTH = '#B4505E';

/** #RRGGBB를 amt만큼 어둡게 (바지·소매 그림자) */
function darker(hex: string, amt = 0.22) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.round(v * (1 - amt));
  const r = f((n >> 16) & 255);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/** 그림 영역의 위 끝 (머리 꼭대기). 자세와 상관없이 같은 값이라 만세나 잠들어도 크기가 튀지 않는다 */
function kidTop(age: number) {
  const t = Math.min(Math.max(age, 0), 17) / 17;
  const baby = age <= 1;
  const headR = baby ? 33 : 31 - 9 * t;
  const bodyH = baby ? 34 : 30 + 26 * t;
  const hipY = baby ? 184 : 192 - (22 + 30 * t);
  return hipY - bodyH - headR * 0.78 - headR * 1.15 - 6;
}

/** 키에 대한 너비 비율 (화면에 놓을 때 가운데를 맞추려고) */
export const kidAspect = (age: number) => 120 / (200 - kidTop(age));

export function Kid({
  age,
  look = defaultLook,
  mood = 'normal',
  pose = 'stand',
  blink = false,
  height,
  paper = false,
  crayon = false,
}: {
  age: number;
  look?: Look;
  mood?: KidMood;
  pose?: KidPose;
  blink?: boolean;
  height: number;
  crayon?: boolean; // 크레용 윤곽선 (그림책)
  paper?: boolean; // 종이 인형의 흰 오림 테두리: 같은 모양을 흰색으로 두껍게 그려 뒤에 깐다
}) {
  const f = (c: string) => (paper ? PAPER : c);
  // 그림책(반반) 방향: 면마다 크레용 윤곽선
  const sp = paper
    ? { stroke: PAPER, strokeWidth: 7, strokeLinejoin: 'round' as const }
    : crayon
      ? { stroke: CRAYON, strokeWidth: 2.2, strokeLinejoin: 'round' as const }
      : {};
  const t = Math.min(Math.max(age, 0), 17) / 17;
  const baby = age <= 1;
  const sitting = baby || pose === 'sleep';
  const cx = 60;
  const ground = 192;

  const headR = baby ? 33 : 31 - 9 * t;
  const bodyW = baby ? 50 : 40 + 12 * t;
  const bodyH = baby ? 34 : 30 + 26 * t;
  const legH = sitting ? 0 : 22 + 30 * t;
  const hipY = sitting ? ground - 8 : ground - legH;
  const bodyTop = hipY - bodyH;
  const headCy = bodyTop - headR * 0.78 + (pose === 'sleep' ? 4 : 0);
  const pants = darker(look.shirt, 0.35);
  // 그림 영역을 머리 꼭대기부터 발까지로 잘라, height가 곧 아이 키가 되게 한다 (손을 들면 그만큼 위로)
  const top = kidTop(age);

  // 다리 (걸을 때 엉덩이를 축으로 번갈아 흔든다)
  const legW = 11 + 3 * t;
  const swing = pose === 'stepA' ? 14 : pose === 'stepB' ? -14 : 0;
  const legX = bodyW * 0.22;

  // 팔: 걸을 때는 다리와 반대로, 만세면 위로
  const shoulderY = bodyTop + 9;
  const armSwing = pose === 'stepA' ? -8 : pose === 'stepB' ? 8 : 0;
  const hand = (side: -1 | 1) => {
    const sx = cx + side * (bodyW / 2 - 4);
    if (pose === 'cheer') return { sx, hx: cx + side * (bodyW / 2 + 12), hy: bodyTop - 16 };
    if (pose === 'sleep') return { sx, hx: cx + side * (bodyW / 2 - 2), hy: hipY - 4 };
    if (pose === 'shy') return { sx, hx: cx + side * 5, hy: bodyTop + bodyH * 0.62 }; // 두 손을 앞에 모은다
    if (pose === 'cross') return { sx, hx: cx - side * bodyW * 0.22, hy: bodyTop + bodyH * 0.38 }; // 팔짱
    return {
      sx,
      hx: cx + side * (bodyW / 2 + 5) + side * armSwing * 0.3,
      hy: bodyTop + bodyH * 0.72 + side * armSwing * 0.4,
    };
  };

  // 얼굴
  const eyeY = headCy + headR * (baby ? 0.2 : 0.12);
  const eyeX = headR * 0.38;
  const eyeR = headR * (baby ? 0.15 : 0.13);
  const closed = blink || pose === 'sleep';
  const mouthY = eyeY + headR * 0.42;
  const mw = headR * 0.32;

  return (
    <Svg width={height * kidAspect(age)} height={height} viewBox={`0 ${top} 120 ${200 - top}`}>
      {/* 바닥 그림자 */}
      <Ellipse
        cx={cx}
        cy={ground + 2}
        rx={bodyW * 0.72}
        ry={6}
        fill={paper ? 'none' : 'rgba(40,20,10,0.18)'}
      />

      {/* 다리 */}
      {sitting ? (
        <>
          <Ellipse
            cx={cx - bodyW * 0.3}
            cy={ground - 4}
            rx={10}
            ry={7}
            fill={f(baby ? look.skin : pants)}
            {...sp}
          />
          <Ellipse
            cx={cx + bodyW * 0.3}
            cy={ground - 4}
            rx={10}
            ry={7}
            fill={f(baby ? look.skin : pants)}
            {...sp}
          />
        </>
      ) : (
        [-1, 1].map((side) => (
          <G key={side} transform={`rotate(${side * swing} ${cx + side * legX} ${hipY})`}>
            <Rect
              x={cx + side * legX - legW / 2}
              y={hipY - 4}
              width={legW}
              height={legH}
              rx={legW / 2}
              fill={f(pants)}
              {...sp}
            />
            <Ellipse
              cx={cx + side * legX + side * 2}
              cy={hipY + legH - 2}
              rx={legW * 0.75}
              ry={4.5}
              fill={f('#5B4A52')}
              {...sp}
            />
          </G>
        ))
      )}

      {/* 긴 머리는 몸 뒤로 */}
      {look.longHair && age >= 4 && (
        <Rect
          x={cx - headR * 1.08}
          y={headCy - headR * 0.4}
          width={headR * 2.16}
          height={headR * (1.35 + 0.6 * t)}
          rx={headR * 0.6}
          fill={f(look.hair)}
          {...sp}
        />
      )}

      {/* 몸 */}
      <Rect
        x={cx - bodyW / 2}
        y={bodyTop}
        width={bodyW}
        height={bodyH + (sitting ? 4 : 0)}
        rx={bodyW * 0.38}
        fill={f(look.shirt)}
        {...sp}
      />
      <Path
        d={`M${cx - 7} ${bodyTop + 1} Q${cx} ${bodyTop + 8} ${cx + 7} ${bodyTop + 1}`}
        stroke={paper ? 'none' : '#FFFFFF'}
        strokeOpacity={0.7}
        strokeWidth={2.5}
        fill="none"
        strokeLinecap="round"
      />

      {/* 나이별 소품 (PRD-v2 1-2): 7~9살 책가방 멜빵 */}
      {age >= 7 && age <= 9 && !sitting && (
        <G>
          {([-1, 1] as const).map((side) => (
            <Path
              key={side}
              d={`M${cx + side * bodyW * 0.3} ${bodyTop + 3} L${cx + side * bodyW * 0.26} ${bodyTop + bodyH * 0.72}`}
              stroke={f('#8A5A3C')}
              strokeWidth={4 + (paper ? 7 : 0)}
              strokeLinecap="round"
            />
          ))}
        </G>
      )}

      {/* 팔과 손 */}
      {([-1, 1] as const).map((side) => {
        const h = hand(side);
        return (
          <G key={side}>
            <Path
              d={`M${h.sx} ${shoulderY} L${h.hx} ${h.hy}`}
              stroke={f(darker(look.shirt, 0.08))}
              strokeWidth={9 + 2 * t + (paper ? 7 : 0)}
              strokeLinecap="round"
            />
            <Circle cx={h.hx} cy={h.hy} r={4.5 + t} fill={f(look.skin)} {...sp} />
          </G>
        );
      })}

      {/* 머리 */}
      <G
        transform={`rotate(${pose === 'sleep' ? -10 : pose === 'shy' ? 7 : pose === 'cross' ? -4 : 0} ${cx} ${headCy + headR})`}
      >
        <Circle
          cx={cx - headR * 0.97}
          cy={headCy + 3}
          r={headR * 0.2}
          fill={f(look.skin)}
          {...sp}
        />
        <Circle
          cx={cx + headR * 0.97}
          cy={headCy + 3}
          r={headR * 0.2}
          fill={f(look.skin)}
          {...sp}
        />
        <Ellipse
          cx={cx}
          cy={headCy}
          rx={headR}
          ry={headR * (0.95 + 0.08 * t)}
          fill={f(look.skin)}
          {...sp}
        />

        {/* 앞머리 */}
        {baby ? (
          <Path
            d={`M${cx - 3} ${headCy - headR + 2} q-6 -10 2 -13 q8 -2 6 6 q-2 5 -6 2`}
            stroke={f(look.hair)}
            strokeWidth={3.5 + (paper ? 7 : 0)}
            fill="none"
            strokeLinecap="round"
          />
        ) : (
          <Path
            d={[
              `M${cx - headR * 1.03} ${headCy + headR * 0.05}`,
              `A${headR * 1.03} ${headR * 1.02} 0 0 1 ${cx + headR * 1.03} ${headCy + headR * 0.05}`,
              `L${cx + headR * 0.95} ${headCy - headR * 0.32}`,
              `Q${cx + headR * 0.55} ${headCy - headR * 0.08} ${cx + headR * 0.12} ${headCy - headR * 0.42}`,
              `Q${cx - headR * 0.35} ${headCy - headR * 0.12} ${cx - headR * 0.95} ${headCy - headR * 0.36}`,
              'Z',
            ].join(' ')}
            fill={f(look.hair)}
            {...sp}
          />
        )}

        {/* 눈: 깜빡이거나 자면 감은 눈, 기분 좋으면 웃는 눈 */}
        {([-1, 1] as const).map((side) => {
          const x = cx + side * eyeX;
          if (closed) {
            return (
              <Path
                key={side}
                d={`M${x - eyeR} ${eyeY} Q${x} ${eyeY + eyeR} ${x + eyeR} ${eyeY}`}
                stroke={INK}
                strokeWidth={2.4}
                fill="none"
                strokeLinecap="round"
              />
            );
          }
          if (mood === 'happy') {
            return (
              <Path
                key={side}
                d={`M${x - eyeR} ${eyeY + eyeR * 0.3} Q${x} ${eyeY - eyeR * 1.1} ${x + eyeR} ${eyeY + eyeR * 0.3}`}
                stroke={INK}
                strokeWidth={2.6}
                fill="none"
                strokeLinecap="round"
              />
            );
          }
          return (
            <G key={side}>
              <Ellipse cx={x} cy={eyeY} rx={eyeR} ry={eyeR * 1.12} fill={INK} />
              <Circle cx={x + eyeR * 0.35} cy={eyeY - eyeR * 0.4} r={eyeR * 0.38} fill="#FFFFFF" />
            </G>
          );
        })}
        {/* 속상하면 눈썹이 처진다 */}
        {mood === 'sad' &&
          !closed &&
          ([-1, 1] as const).map((side) => (
            <Path
              key={`b${side}`}
              d={`M${cx + side * eyeX - eyeR * 1.2} ${eyeY - eyeR * (side < 0 ? 2.6 : 3.2)} L${cx + side * eyeX + eyeR * 1.2} ${eyeY - eyeR * (side < 0 ? 3.2 : 2.6)}`}
              stroke={look.hair}
              strokeWidth={2.2}
              strokeLinecap="round"
            />
          ))}

        {/* 볼 */}
        <Ellipse
          cx={cx - headR * 0.6}
          cy={eyeY + headR * 0.3}
          rx={headR * 0.17}
          ry={headR * 0.1}
          fill="#FF9CB0"
          opacity={0.55}
        />
        <Ellipse
          cx={cx + headR * 0.6}
          cy={eyeY + headR * 0.3}
          rx={headR * 0.17}
          ry={headR * 0.1}
          fill="#FF9CB0"
          opacity={0.55}
        />

        {/* 입 */}
        {pose === 'sleep' ? (
          <Ellipse cx={cx} cy={mouthY} rx={2.2} ry={2.8} fill={MOUTH} />
        ) : mood === 'happy' || pose === 'cheer' ? (
          <Path
            d={`M${cx - mw} ${mouthY - 2} Q${cx} ${mouthY + mw * 1.3} ${cx + mw} ${mouthY - 2} Z`}
            fill={MOUTH}
          />
        ) : mood === 'sad' ? (
          <Path
            d={`M${cx - mw * 0.8} ${mouthY + 3} Q${cx} ${mouthY - 3} ${cx + mw * 0.8} ${mouthY + 3}`}
            stroke={MOUTH}
            strokeWidth={2.6}
            fill="none"
            strokeLinecap="round"
          />
        ) : (
          <Path
            d={`M${cx - mw * 0.8} ${mouthY - 1} Q${cx} ${mouthY + mw * 0.7} ${cx + mw * 0.8} ${mouthY - 1}`}
            stroke={MOUTH}
            strokeWidth={2.6}
            fill="none"
            strokeLinecap="round"
          />
        )}
      </G>
      {/* 10~12살 휴대폰, 13살부터 이어폰 (서 있을 때만) */}
      {age >= 10 && age <= 12 && !sitting && pose !== 'cheer' && (
        <Rect
          x={hand(1).hx - 4}
          y={hand(1).hy - 13}
          width={8}
          height={13}
          rx={2}
          fill={f('#3A3A46')}
          {...sp}
        />
      )}
      {age >= 13 && pose !== 'sleep' && (
        <G>
          <Circle cx={cx - headR * 0.97} cy={headCy + 5} r={3.2} fill={f('#FFFFFF')} {...sp} />
          <Circle cx={cx + headR * 0.97} cy={headCy + 5} r={3.2} fill={f('#FFFFFF')} {...sp} />
          <Path
            d={`M${cx - headR * 0.97} ${headCy + 8} Q${cx - headR * 0.6} ${bodyTop + 6} ${cx} ${bodyTop + bodyH * 0.4}`}
            stroke={f('#FFFFFF')}
            strokeWidth={1.5 + (paper ? 7 : 0)}
            fill="none"
          />
        </G>
      )}
    </Svg>
  );
}

import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { api, type Axis, type Source, type Temperament } from '@/api';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { FaceUpload } from '@/components/face-upload';
import { Backdrop, Stage } from '@/components/screen';
import {
  AiPhoto,
  Chip,
  Gauge,
  Gradient,
  OutlineTitle,
  Panel,
  PrimaryButton,
  SecondaryButton,
} from '@/components/ui';
import { balconyImage } from '@/data';
import { callName } from '@/lib/korean';
import { colors, fonts } from '@/theme';

// Birth.dc.html. 기질은 서버가 시드로 미리 계산한 값 (같은 시드로 만들면 같은 아이)
const namePool = ['하린', '서아', '지우', '도윤', '이안', '로하', '은우'];
const axes: { axis: Axis; key: keyof Temperament; label: string }[] = [
  { axis: 'ACTIVITY', key: 'activity', label: '활발함' },
  { axis: 'SENSITIVITY', key: 'sensitivity', label: '예민함' },
  { axis: 'CURIOSITY', key: 'curiosity', label: '호기심' },
  { axis: 'PERSISTENCE', key: 'persistence', label: '끈기' },
  { axis: 'KINDNESS', key: 'kindness', label: '다정함' },
];
// 혼자 시작하면 상대 자리는 가상 파트너(전 축 50)라 그쪽 닮음은 고유 특성으로 보여 준다. 커플은 Phase 6
const tags = {
  me: { tag: '나 닮음', ink: '#C2672E', bg: '#FFEBDD', color: '#FFB58C' },
  partner: { tag: '상대 닮음', ink: '#2F79B8', bg: '#E2F1FF', color: '#86C4F7' },
  own: { tag: '고유 특성', ink: '#FFFFFF', bg: '#C2491D', color: '#C2491D' },
};
const toneOf = (s: Source, couple: boolean) =>
  s === 'PARENT1' ? tags.me : s === 'PARENT2' && couple ? tags.partner : tags.own;
function bornLabel(d: Date) {
  const h = d.getHours();
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시 ${d.getMinutes()}분`;
}

type Preview = Awaited<ReturnType<typeof api.birthPreview>>;

export default function Birth() {
  const [name, setName] = useState('하린');
  const [roll, setRoll] = useState(0);
  const [focused, setFocused] = useState(false);
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 31));
  const [now] = useState(() => new Date());
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [loaded, setLoaded] = useState(0); // 사진을 올리면 다시 불러와 얼굴을 받는다
  useEffect(() => {
    api
      .birthPreview(seed)
      .then(setPreview)
      .catch(() => setError('아이 정보를 불러오지 못했어요.'));
  }, [seed, loaded]);
  const couple = (preview?.parents.length ?? 0) > 1;

  const start = async () => {
    setBusy(true);
    setError('');
    try {
      await api.createChild(name.trim() || '하린', seed);
      router.replace('/home');
    } catch {
      setError('아이를 만들지 못했어요. 다시 눌러 주세요.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stage>
      <Backdrop
        source={balconyImage}
        label="해 질 무렵 햇살이 드는 집 베란다. 소파 앞 바닥에 장난감과 그림책이 놓여 있다"
      >
        <Gradient
          colors={[
            'rgba(251,246,236,0.55)',
            'rgba(251,246,236,0)',
            'rgba(251,246,236,0)',
            'rgba(251,246,236,0.6)',
          ]}
          positions={[0, 0.24, 0.46, 1]}
        />
      </Backdrop>

      <Animated.View
        entering={ZoomIn.duration(500).springify()}
        style={{ position: 'absolute', left: 0, right: 0, top: 38, alignItems: 'center' }}
      >
        <OutlineTitle size={36}>새 가족이 생겼어요</OutlineTitle>
      </Animated.View>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 92, alignItems: 'center' }}>
        <Chip style={{ alignSelf: 'center' }}>{bornLabel(now)}</Chip>
      </View>

      <Panel
        style={{
          position: 'absolute',
          left: 18,
          right: 18,
          top: 142,
          padding: 14,
          paddingLeft: 18,
          paddingBottom: 16,
        }}
      >
        <Text style={{ fontFamily: fonts.title, fontSize: 15, color: colors.pinkInk }}>
          이름을 지어 주세요
        </Text>
        <View style={{ marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <TextInput
            accessibilityLabel="아이 이름"
            value={name}
            onChangeText={setName}
            maxLength={6}
            autoComplete="off"
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            style={{
              flex: 1,
              minWidth: 0,
              height: 44,
              paddingHorizontal: 2,
              fontFamily: fonts.title,
              fontSize: 32,
              color: colors.ink,
              borderBottomWidth: 2.5,
              borderBottomColor: focused ? colors.pink : '#E5DAC8',
              outlineWidth: 0,
            }}
          />
          <SecondaryButton
            label="이름 추천"
            height={40}
            fontSize={16}
            onPress={() => {
              const next = (roll + 1) % namePool.length;
              setRoll(next);
              setName(namePool[next]);
            }}
          />
        </View>
      </Panel>

      {/* 신생아 사진 (기획서 '얼굴 최초 공개'). 사진이 없으면 올리는 자리를 보여 준다 */}
      <View style={{ position: 'absolute', left: 0, right: 0, top: 262, alignItems: 'center' }}>
        {preview?.face ? (
          <AiPhoto
            uri={preview.face}
            width={150}
            tilt={-3}
            label={`${callName(name || '하린')}의 신생아 얼굴 사진`}
          />
        ) : (
          preview && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="사진으로 아이 얼굴 만들기"
              onPress={() => setUploading(true)}
              style={{
                width: 150,
                height: 150,
                borderRadius: 18,
                borderWidth: 3,
                borderStyle: 'dashed',
                borderColor: '#FFFFFF',
                backgroundColor: 'rgba(255,255,255,0.55)',
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 14,
              }}
            >
              <Text
                style={{
                  textAlign: 'center',
                  fontFamily: fonts.title,
                  fontSize: 16,
                  lineHeight: 22,
                  color: colors.pinkInk,
                }}
              >
                {`사진으로\n얼굴 만들기`}
              </Text>
              <Text
                style={{ marginTop: 4, fontFamily: fonts.body, fontSize: 12, color: colors.ink2 }}
              >
                안 해도 괜찮아요
              </Text>
            </Pressable>
          )
        )}
      </View>

      <Panel
        style={{
          position: 'absolute',
          left: 18,
          right: 18,
          top: 430,
          padding: 16,
          paddingBottom: 14,
        }}
      >
        <View
          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <Text
            accessibilityRole="header"
            style={{ fontFamily: fonts.title, fontSize: 20, color: colors.pinkInk }}
          >
            물려받은 성향
          </Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {(
              [
                ['나', colors.momInk, colors.mom],
                ...(couple ? [['상대', colors.dadInk, colors.dad] as const] : []),
              ] as const
            ).map(([who, ink, dot]) => (
              <View key={who} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: dot }} />
                <Text style={{ fontFamily: fonts.title, fontSize: 14, color: ink }}>{who}</Text>
              </View>
            ))}
          </View>
        </View>
        <View style={{ marginTop: 8 }}>
          {preview === null && (
            <Text style={{ height: 190, fontFamily: fonts.body, fontSize: 14, color: colors.ink3 }}>
              {error || '성향을 섞는 중…'}
            </Text>
          )}
          {axes.map(({ axis, key, label }) => {
            if (!preview) return null;
            const tone = toneOf(preview.source[axis], couple);
            const t = {
              label,
              kid: preview.temperament[key],
              mom: preview.parents[0]?.[key],
              dad: couple ? preview.parents[1]?.[key] : undefined,
            };
            return (
              <View
                key={t.label}
                style={{ height: 38, flexDirection: 'row', alignItems: 'center', gap: 10 }}
              >
                <Text
                  style={{ width: 46, fontFamily: fonts.title, fontSize: 16, color: colors.ink }}
                >
                  {t.label}
                </Text>
                <Gauge
                  value={t.kid}
                  mom={t.mom}
                  dad={t.dad}
                  color={tone.color}
                  style={{ flex: 1 }}
                />
                <Text
                  style={{
                    width: 24,
                    textAlign: 'right',
                    fontFamily: fonts.title,
                    fontSize: 17,
                    color: colors.ink,
                  }}
                >
                  {t.kid}
                </Text>
                <View style={{ width: 70, alignItems: 'flex-end' }}>
                  <Text
                    style={{
                      fontFamily: fonts.title,
                      fontSize: 13,
                      color: tone.ink,
                      backgroundColor: tone.bg,
                      borderRadius: 999,
                      paddingVertical: 2,
                      paddingHorizontal: 9,
                      overflow: 'hidden',
                    }}
                  >
                    {tone.tag}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
        <Text
          style={{
            marginTop: 8,
            fontFamily: fonts.body,
            fontSize: 12,
            lineHeight: 18,
            color: colors.ink2,
          }}
        >
          실제 유전 예측이 아니에요. 두 분이 답한 성향 설문을 반씩 섞고, 나머지는 이 아이만의
          모습으로 채웠어요.
        </Text>
      </Panel>

      <PrimaryButton
        label={`${callName(name || '하린')} 키우기 시작`}
        height={60}
        fontSize={23}
        disabled={busy || !preview}
        onPress={start}
        style={{ position: 'absolute', left: 18, right: 18, bottom: 30 }}
      />
      {uploading && (
        <Panel
          style={{ position: 'absolute', left: 18, right: 18, top: 210, padding: 18, gap: 10 }}
        >
          <Text style={{ fontFamily: fonts.title, fontSize: 20, color: colors.ink }}>
            사진으로 얼굴 만들기
          </Text>
          <FaceUpload
            onDone={() => {
              setUploading(false);
              setLoaded((n) => n + 1);
            }}
          />
          <SecondaryButton
            label="닫기"
            height={44}
            fontSize={16}
            onPress={() => setUploading(false)}
          />
        </Panel>
      )}
      {error !== '' && preview && (
        <Text
          accessibilityLiveRegion="polite"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 100,
            textAlign: 'center',
            fontFamily: fonts.body,
            fontSize: 13,
            color: colors.down,
          }}
        >
          {error}
        </Text>
      )}
    </Stage>
  );
}

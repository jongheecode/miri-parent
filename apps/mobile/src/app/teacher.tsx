import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';

import { Backdrop, Stage } from '@/components/screen';
import {
  Chip,
  Choice,
  Gradient,
  IconButton,
  OutlineTitle,
  Panel,
  Plate,
  Pop,
  PrimaryButton,
  SecondaryButton,
} from '@/components/ui';
import { events, interiorImages, teacherRewards } from '@/data';
import { colors, fonts } from '@/theme';

// Teacher.dc.html + data/sample-events.json의 teacher_lunch_fight
const ev = events.teacher_lunch_fight;
const [teacherName, teacherRole] = ev.from.replace(')', '').split(' (');
const [hh, mm] = ev.time.split(':').map(Number);
const timeLabel = `${hh < 12 ? '오전' : '오후'} ${hh > 12 ? hh - 12 : hh}:${String(mm).padStart(2, '0')}`;

function FlipCard({ turned, onAsk }: { turned: boolean; onAsk: () => void }) {
  const turn = useSharedValue(0);
  useEffect(() => {
    turn.value = withTiming(turned ? 180 : 0, {
      duration: 600,
      easing: Easing.bezier(0.3, 0.8, 0.3, 1),
    });
  }, [turned, turn]);
  const front = useAnimatedStyle(() => ({
    transform: [{ perspective: 900 }, { rotateY: `${turn.value}deg` }],
  }));
  const back = useAnimatedStyle(() => ({
    transform: [{ perspective: 900 }, { rotateY: `${turn.value + 180}deg` }],
  }));
  const face = {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    backfaceVisibility: 'hidden',
    borderRadius: 24,
  } as const;

  return (
    <View style={{ flex: 1, height: 176 }}>
      <Animated.View
        style={[
          face,
          back,
          {
            backgroundColor: '#FFFFFF',
            boxShadow: '0 6px 0 #F2D5DF, 0 14px 26px rgba(110,60,90,0.22)',
            overflow: 'hidden',
            paddingVertical: 10,
            paddingHorizontal: 12,
          },
        ]}
      >
        {/* 줄 공책 무늬: 24px마다 한 줄 */}
        {Array.from({ length: 7 }, (_, i) => (
          <View
            key={i}
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: 23 + i * 24,
              height: 1,
              backgroundColor: '#FFE0EA',
            }}
          />
        ))}
        <Text style={{ fontFamily: fonts.title, fontSize: 14, color: colors.pinkInk }}>
          하린이의 이야기
        </Text>
        <Text
          style={{
            marginTop: 2,
            fontFamily: fonts.hand,
            fontSize: 17,
            lineHeight: 24,
            color: colors.ink,
          }}
        >
          {ev.childView}
        </Text>
      </Animated.View>
      <Animated.View style={[face, front]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="하린이에게 물어보고 이야기 카드 뒤집기"
          onPress={onAsk}
          disabled={turned}
          style={{
            flex: 1,
            borderRadius: 24,
            borderWidth: 4,
            borderColor: '#FFFFFF',
            overflow: 'hidden',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 2,
            boxShadow: '0 6px 0 #E06C8C, 0 14px 26px rgba(110,60,90,0.25)',
          }}
        >
          <Gradient colors={['#FFC4D3', '#FF94AE']} angle={160} />
          <Text style={{ fontFamily: fonts.title, fontSize: 54, lineHeight: 56, color: '#FFFFFF' }}>
            ?
          </Text>
          <Text style={{ fontFamily: fonts.title, fontSize: 18, color: '#FFFFFF' }}>
            하린이의 이야기
          </Text>
          <Text style={{ fontFamily: fonts.title, fontSize: 13, color: 'rgba(255,255,255,0.9)' }}>
            눌러서 물어보기
          </Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

export default function Teacher() {
  const [asked, setAsked] = useState(false);
  const [reply, setReply] = useState(-1);
  const cur = reply >= 0 ? ev.replies[reply] : null;

  return (
    <Stage>
      <Backdrop source={interiorImages.school} label="하린이네 4학년 2반 교실">
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(255,232,240,0.38)',
          }}
        />
      </Backdrop>

      <IconButton
        icon="back"
        label="동네 지도로 돌아가기"
        onPress={() => router.dismissTo('/home')}
        style={{ position: 'absolute', left: 14, top: 14 }}
      />

      <Animated.View
        entering={ZoomIn.duration(450).springify()}
        style={{
          position: 'absolute',
          left: 195 - 104,
          top: 22,
          width: 208,
          height: 56,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.alert,
          borderRadius: 18,
          boxShadow: '0 5px 0 #E05A6C',
          transform: [{ rotate: '-2deg' }],
        }}
      >
        <Text
          accessibilityRole="header"
          style={{ fontFamily: fonts.title, fontSize: 30, color: '#FFFFFF' }}
        >
          사건 발생!
        </Text>
      </Animated.View>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 90, alignItems: 'center' }}>
        <Chip
          style={{ alignSelf: 'center', paddingVertical: 4, paddingHorizontal: 12 }}
          textStyle={{ fontSize: 14 }}
        >
          점심시간, 4학년 2반 교실에서
        </Chip>
      </View>

      <Panel
        style={{
          position: 'absolute',
          left: 16,
          right: 16,
          top: 128,
          borderRadius: 24,
          paddingTop: 13,
          paddingHorizontal: 16,
          paddingBottom: 14,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: '#D9F3EA',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontFamily: fonts.title, fontSize: 16, color: colors.mintInk }}>
              {teacherName[0]}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.title, fontSize: 16, color: colors.ink }}>
              {teacherName}
            </Text>
            <Text style={{ fontFamily: fonts.body, fontSize: 12, color: colors.ink2 }}>
              {teacherRole}
            </Text>
          </View>
          <Text style={{ fontFamily: fonts.body, fontSize: 12, color: colors.ink2 }}>
            {timeLabel}
          </Text>
        </View>
        <Text
          style={{
            marginTop: 8,
            fontFamily: fonts.body,
            fontSize: 13.5,
            lineHeight: 20,
            color: colors.ink,
          }}
        >
          {ev.message}
        </Text>
      </Panel>

      <OutlineTitle size={21} drop={4} style={{ position: 'absolute', left: 18, top: 352 }}>
        증언 카드
      </OutlineTitle>
      <View
        style={{
          position: 'absolute',
          left: 16,
          right: 16,
          top: 386,
          flexDirection: 'row',
          gap: 12,
        }}
      >
        <Panel
          style={{
            flex: 1,
            height: 176,
            borderRadius: 24,
            paddingTop: 14,
            paddingHorizontal: 12,
            paddingBottom: 10,
          }}
        >
          <Text
            style={{
              alignSelf: 'flex-start',
              fontFamily: fonts.title,
              fontSize: 14,
              backgroundColor: '#D9F3EA',
              color: colors.mintInk,
              borderRadius: 999,
              overflow: 'hidden',
              paddingVertical: 3,
              paddingHorizontal: 10,
            }}
          >
            선생님이 본 일
          </Text>
          <View style={{ marginTop: 12 }}>
            {ev.teacherView.map((t) => (
              <Text
                key={t}
                style={{ fontFamily: fonts.body, fontSize: 13, lineHeight: 23, color: colors.ink }}
              >
                {'•'} {t}
              </Text>
            ))}
          </View>
        </Panel>
        <FlipCard turned={asked} onAsk={() => setAsked(true)} />
      </View>

      <Panel
        style={{
          position: 'absolute',
          left: 14,
          right: 14,
          top: 580,
          bottom: 18,
          borderRadius: 24,
          paddingTop: 16,
          paddingHorizontal: 14,
          paddingBottom: 14,
        }}
      >
        <Text
          accessibilityRole="header"
          style={{ marginLeft: 4, fontFamily: fonts.title, fontSize: 19, color: colors.pinkInk }}
        >
          선생님께 답장 보내기
        </Text>
        <View style={{ marginTop: 10, gap: 8 }}>
          {ev.replies.map((r, i) => (
            <Choice
              key={r.label}
              label={r.label}
              disabled={'requiresAskedChild' in r && r.requiresAskedChild && !asked}
              onPress={() => setReply(i)}
              style={{ paddingVertical: 11, paddingHorizontal: 15 }}
            />
          ))}
        </View>
        {!asked && (
          <Text
            style={{
              marginTop: 8,
              marginLeft: 4,
              fontFamily: fonts.title,
              fontSize: 13,
              color: '#B3A6B6',
            }}
          >
            하린이 카드를 뒤집으면 두 번째 답장이 열려요
          </Text>
        )}
      </Panel>

      {cur && (
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(90,74,94,0.45)',
          }}
        >
          <Pop style={{ position: 'absolute', left: 18, right: 18, top: 160 }}>
            <Panel
              style={{ borderRadius: 24, paddingTop: 32, paddingHorizontal: 18, paddingBottom: 20 }}
            >
              <View
                style={{ position: 'absolute', left: 0, right: 0, top: -18, alignItems: 'center' }}
              >
                <Plate
                  label="사건 해결"
                  tone="butter"
                  style={{
                    position: 'relative',
                    left: 0,
                    top: 0,
                    paddingVertical: 4,
                    paddingHorizontal: 20,
                    boxShadow: `0 4px 0 ${colors.butterEdge}`,
                  }}
                  textStyle={{ fontSize: 20 }}
                />
              </View>
              <Text style={{ fontFamily: fonts.title, fontSize: 14, color: colors.momInk2 }}>
                내가 보낸 답장
              </Text>
              <Text
                style={{
                  marginTop: 3,
                  fontFamily: fonts.body,
                  fontSize: 14,
                  lineHeight: 22,
                  color: colors.ink,
                }}
              >
                {cur.label}
              </Text>
              <Text
                style={{
                  marginTop: 12,
                  fontFamily: fonts.title,
                  fontSize: 14,
                  color: colors.mintInk,
                }}
              >
                {teacherName}
              </Text>
              <Text
                style={{
                  marginTop: 3,
                  fontFamily: fonts.body,
                  fontSize: 14,
                  lineHeight: 22,
                  color: colors.ink,
                }}
              >
                {cur.teacherReply}
              </Text>
              <View style={{ marginTop: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {teacherRewards(reply, asked).map((r, i) => (
                  <Pop key={r.stat} delay={i * 200}>
                    <View
                      style={{
                        flexDirection: 'row',
                        gap: 6,
                        backgroundColor: '#EFFAF5',
                        borderRadius: 999,
                        paddingVertical: 4,
                        paddingHorizontal: 14,
                      }}
                    >
                      <Text style={{ fontFamily: fonts.title, fontSize: 16, color: colors.up }}>
                        {r.delta}
                      </Text>
                      <Text style={{ fontFamily: fonts.title, fontSize: 16, color: colors.ink }}>
                        {r.stat}
                      </Text>
                    </View>
                  </Pop>
                ))}
              </View>
              {asked && (
                <Text
                  style={{
                    marginTop: 10,
                    fontFamily: fonts.title,
                    fontSize: 15,
                    color: colors.pinkInk,
                  }}
                >
                  아이 말을 먼저 들어 준 보너스
                </Text>
              )}
              <View style={{ marginTop: 18, flexDirection: 'row', gap: 8 }}>
                <SecondaryButton
                  label="다시 해보기"
                  onPress={() => {
                    setAsked(false);
                    setReply(-1);
                  }}
                  style={{ flex: 1 }}
                />
                <PrimaryButton
                  label="동네로 돌아가기"
                  onPress={() => router.dismissTo('/home')}
                  style={{ flex: 1 }}
                />
              </View>
              <Pressable
                accessibilityRole="link"
                onPress={() => router.push('/friend')}
                style={{
                  marginTop: 14,
                  height: 46,
                  borderRadius: 999,
                  backgroundColor: '#EFFAF5',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ fontFamily: fonts.title, fontSize: 16, color: colors.mintInk }}>
                  도윤이네와 이어서 풀기
                </Text>
              </Pressable>
            </Panel>
          </Pop>
        </View>
      )}
    </Stage>
  );
}

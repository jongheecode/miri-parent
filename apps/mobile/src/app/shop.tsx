import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import {
  api,
  ApiError,
  type ChildView,
  type Shop,
  type ShopItem,
  type ShopKind,
  type ShopReply,
  type ShopResult,
} from '@/api';
import { Kid, type KidMood } from '@/components/kid';
import { Scene } from '@/components/scene';
import { LoadState, Stage } from '@/components/screen';
import { Choice, IconButton, Panel, PrimaryButton, SecondaryButton } from '@/components/ui';
import { interiorImages } from '@/data';
import { callName, josa } from '@/lib/korean';
import { colors, fonts, shadow } from '@/theme';

// 같이 장 보기 (PRD-v2 8-1): 아이가 먼저 "이거 사 줘!" 하고 조르고, 부모가 어떻게 할지 고른다.
// 산 간식의 효과와 아이 반응은 서버 규칙 데이터가 정한다. 사 주는 방식은 양육 기록으로 남는다
const body = { fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: colors.ink2 } as const;

const kinds: ShopKind[] = ['STORE', 'BOOKS', 'TOYS'];
// 가게마다 결과 안내: 무엇이 얼마나 바뀌는지
const notes: Record<ShopKind, string> = {
  STORE: '간식은 하루 두 번까지 사 줄 수 있고, 너무 자주 사 주면 건강이 조금 떨어져요.',
  BOOKS: '책은 하루 한 권까지예요. 한 주에 두 권까지 배우는 재미가 조금 늘어요.',
  TOYS: '장난감은 하루 하나까지예요. 기분이 조금 좋아져요.',
};

export default function ShopScreen() {
  const param = useLocalSearchParams<{ kind?: string }>().kind?.toUpperCase();
  const kind: ShopKind = kinds.includes(param as ShopKind) ? (param as ShopKind) : 'STORE';
  const [child, setChild] = useState<ChildView | null>(null);
  const [shop, setShop] = useState<Shop | null>(null);
  const [result, setResult] = useState<ShopResult | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api
      .me()
      .then(async (me) => {
        if (!me.childId) return router.replace('/');
        const [c, s] = await Promise.all([api.child(me.childId), api.shop(me.childId, kind)]);
        setChild(c);
        setShop(s);
      })
      .catch(() => setError('불러오지 못했어요.'));
  }, [kind]);
  useEffect(load, [load]);

  if (!child || !shop) {
    return (
      <Stage>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <LoadState
            error={error}
            onRetry={() => {
              setError('');
              load();
            }}
          />
        </View>
      </Stage>
    );
  }
  const called = callName(child.name);
  const kong = result?.kong ?? shop.kong;

  const reply = async (r: ShopReply, item?: ShopItem) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const out = await api.buy(child.id, r, item?.id, kind);
      setResult(out);
      setSuggesting(false);
      setShop(await api.shop(child.id, kind));
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 403
          ? '지금 나이에는 이 가게에 같이 갈 수 없어요.'
          : e instanceof ApiError && e.status === 409
            ? '콩이 모자라요. 미션을 하면 콩을 모을 수 있어요.'
            : e instanceof ApiError && e.status === 429
              ? '오늘은 여기까지예요.'
              : '다시 골라 주세요.',
      );
    } finally {
      setBusy(false);
    }
  };

  const mood: KidMood = result ? (result.bought ? 'happy' : 'sad') : 'normal';
  const line = result?.line ?? shop.line;
  const afford = (i: ShopItem) => i.price <= kong;

  return (
    <Stage>
      <View style={{ height: 400 }}>
        {kind === 'STORE' ? (
          <Image
            source={interiorImages.store}
            accessibilityLabel="동네 편의점 안"
            style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}
            contentFit="cover"
          />
        ) : (
          <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}>
            <Scene
              place={kind === 'BOOKS' ? 'books' : 'toys'}
              phase="day"
              dark={false}
              width={390}
              height={400}
            />
            <Text
              style={{
                position: 'absolute',
                left: 20,
                top: 330,
                fontFamily: fonts.title,
                fontSize: 30,
                color: colors.ink,
                opacity: 0.18,
              }}
            >
              {shop.title}
            </Text>
          </View>
        )}
        <View
          style={{
            position: 'absolute',
            left: 14,
            right: 14,
            top: 12,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <IconButton
            icon="back"
            label="돌아가기"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
          />
          <View style={{ flex: 1 }} />
          <Text
            accessibilityLabel={`가족 지갑 콩 ${kong}개`}
            style={{
              fontFamily: fonts.title,
              fontSize: 17,
              color: colors.ink,
              backgroundColor: colors.panel,
              borderRadius: 999,
              overflow: 'hidden',
              paddingVertical: 6,
              paddingHorizontal: 14,
              boxShadow: shadow.paper,
            }}
          >
            콩 {kong}
          </Text>
        </View>
        {shop.open && (
          <>
            <View
              style={{
                position: 'absolute',
                left: 118,
                right: 14,
                top: 66,
                backgroundColor: colors.panel,
                borderRadius: 18,
                padding: 12,
                boxShadow: shadow.paper,
              }}
            >
              <Text
                style={{ fontFamily: fonts.hand, fontSize: 19, lineHeight: 25, color: colors.ink }}
              >
                {line}
              </Text>
            </View>
            <View style={{ position: 'absolute', left: 18, bottom: -16 }}>
              <View style={{ position: 'absolute', left: 0, top: 0 }}>
                <Kid age={child.ageYears} look={child.look} height={280} paper />
              </View>
              <View style={{ position: 'relative' }}>
                <Kid age={child.ageYears} look={child.look} mood={mood} height={280} />
              </View>
            </View>
          </>
        )}
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 12 }}
        showsVerticalScrollIndicator={false}
      >
        {!shop.open ? (
          <Panel style={{ padding: 16, gap: 8 }}>
            <Text style={{ fontFamily: fonts.title, fontSize: 19, color: colors.ink }}>
              {child.ageYears < shop.minAge
                ? `${shop.minAge}살부터 같이 올 수 있어요`
                : '이제 장난감 가게는 졸업했어요'}
            </Text>
            <Text style={body}>
              {child.ageYears < shop.minAge
                ? `${josa(called, '이', '가')} 조금 더 크면 같이 와요. 그때까지 미션으로 콩을 모아 두세요.`
                : `${josa(called, '이', '가')} 이제 다른 데 관심이 많아요. 서점이나 백화점에 같이 가 보세요.`}
            </Text>
          </Panel>
        ) : result ? (
          <Panel style={{ padding: 16, gap: 10 }}>
            <Text style={{ fontFamily: fonts.title, fontSize: 19, color: colors.ink }}>
              {result.bought
                ? `${josa(result.bought.name, '을', '를')} 샀어요`
                : '오늘은 안 사기로 했어요'}
            </Text>
            <Text style={body}>
              사 주는 방식도 {called}의 기록에 남아요. {notes[kind]}
            </Text>
            {shop.left > 0 && (
              <SecondaryButton
                label="한 번 더 둘러보기"
                height={44}
                onPress={() => setResult(null)}
              />
            )}
            <PrimaryButton
              label="돌아가기"
              height={44}
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
            />
          </Panel>
        ) : shop.left === 0 ? (
          <Panel style={{ padding: 16 }}>
            <Text style={body}>{shop.title}에서는 오늘 여기까지예요. 내일 또 같이 와요.</Text>
          </Panel>
        ) : suggesting ? (
          <Panel style={{ padding: 16, gap: 8 }}>
            <Text style={{ fontFamily: fonts.title, fontSize: 19, color: colors.ink }}>
              무엇을 권할까요?
            </Text>
            {shop.items
              .filter((i) => i.id !== shop.wanted.id)
              .map((i) => (
                <Choice
                  key={i.id}
                  label={`${i.name}  콩 ${i.price}`}
                  disabled={busy || !afford(i)}
                  onPress={() => reply('SUGGEST', i)}
                />
              ))}
            <SecondaryButton
              label="다시 생각하기"
              height={40}
              onPress={() => setSuggesting(false)}
            />
          </Panel>
        ) : (
          <Panel style={{ padding: 16, gap: 8 }}>
            <Text style={{ fontFamily: fonts.title, fontSize: 19, color: colors.ink }}>
              {josa(called, '이', '가')} {josa(shop.wanted.name, '을', '를')} 골랐어요 (콩{' '}
              {shop.wanted.price})
            </Text>
            <Choice
              label="그래, 사 줄게"
              disabled={busy || !afford(shop.wanted)}
              onPress={() => reply('BUY')}
            />
            <Choice label="다른 걸 권하기" disabled={busy} onPress={() => setSuggesting(true)} />
            <Choice
              label={`콩 ${shop.budget}개 안에서 직접 골라 봐`}
              disabled={busy || kong < shop.budget}
              onPress={() => reply('CHOOSE')}
            />
            <Choice label="오늘은 안 돼" disabled={busy} onPress={() => reply('NO')} />
          </Panel>
        )}
        {error !== '' && <Text style={[body, { color: colors.down }]}>{error}</Text>}
        {shop.open && kong < 10 && !result && (
          <SecondaryButton
            label="미션으로 콩 모으기"
            icon="bag"
            height={44}
            onPress={() => router.push('/missions')}
          />
        )}
      </ScrollView>
    </Stage>
  );
}

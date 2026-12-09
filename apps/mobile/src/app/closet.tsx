import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { api, ApiError, type ChildView, type Closet, type Cloth } from '@/api';
import { Kid } from '@/components/kid';
import { LoadState, Stage } from '@/components/screen';
import { IconButton, Panel, PrimaryButton, SecondaryButton, withTap } from '@/components/ui';
import { callName, josa } from '@/lib/korean';
import { colors, fonts, shadow } from '@/theme';

// 백화점과 옷장 (PRD-v2 8-1 2단계): 옷은 겉모습만 바꾼다. 아이가 좋아하는 옷이면 더 기뻐하고,
// 13살부터는 "내가 고를래" 한다. 지표 효과는 없다
const body = { fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: colors.ink2 } as const;

export default function ClosetScreen() {
  const [child, setChild] = useState<ChildView | null>(null);
  const [closet, setCloset] = useState<Closet | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [line, setLine] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api
      .me()
      .then(async (me) => {
        if (!me.childId) return router.replace('/');
        const [c, k] = await Promise.all([api.child(me.childId), api.closet(me.childId)]);
        setChild(c);
        setCloset(k);
        setPicked(k.wearing);
      })
      .catch(() => setError('불러오지 못했어요.'));
  }, []);
  useEffect(load, [load]);

  if (!child || !closet) {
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
  const item = closet.items.find((i) => i.id === picked) ?? null;
  const look = child.look ? { ...child.look, shirt: item?.shirt ?? closet.baseShirt } : undefined;

  const act = async (f: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await f();
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 409
          ? '콩이 모자라요. 미션을 하면 콩을 모을 수 있어요.'
          : '다시 해 주세요.',
      );
    } finally {
      setBusy(false);
    }
  };
  const buy = (c: Cloth) =>
    act(async () => {
      const out = await api.buyCloth(child.id, c.id);
      setCloset(out.closet);
      setLine(out.line);
    });
  const wear = (id: string | null) =>
    act(async () => {
      setCloset(await api.wear(child.id, id));
      setPicked(id);
      setLine(null);
    });

  return (
    <Stage>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, paddingBottom: 44, gap: 14 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <IconButton
            icon="back"
            label="돌아가기"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
          />
          <Text style={{ flex: 1, fontFamily: fonts.title, fontSize: 24, color: colors.ink }}>
            백화점 옷 가게
          </Text>
          <Text
            accessibilityLabel={`가족 지갑 콩 ${closet.kong}개`}
            style={{ fontFamily: fonts.title, fontSize: 20, color: colors.pinkInk }}
          >
            콩 {closet.kong}
          </Text>
        </View>

        <View style={{ alignItems: 'center', height: 290, justifyContent: 'flex-end' }}>
          {line && (
            <View
              style={{
                position: 'absolute',
                top: 0,
                right: 0,
                left: 150,
                backgroundColor: colors.panel,
                borderRadius: 18,
                padding: 12,
                boxShadow: shadow.paper,
                zIndex: 1,
              }}
            >
              <Text
                style={{ fontFamily: fonts.hand, fontSize: 19, lineHeight: 25, color: colors.ink }}
              >
                {line}
              </Text>
            </View>
          )}
          <View>
            <View style={{ position: 'absolute', left: 0, top: 0 }}>
              <Kid age={child.ageYears} look={look} height={250} paper />
            </View>
            <View style={{ position: 'relative' }}>
              <Kid age={child.ageYears} look={look} mood={line ? 'happy' : 'normal'} height={250} />
            </View>
          </View>
        </View>

        <Text style={body}>
          {closet.teen
            ? `${josa(called, '이', '가')} 이제 자기 취향이 생겼어요. 마음에 안 드는 옷이면 "내가 고를래" 할 수도 있어요.`
            : `옷을 눌러 입혀 보고, 마음에 들면 사 주세요. 산 옷은 옷장에 남아요. 옷은 겉모습만 바꿔요.`}
        </Text>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {closet.items.map((c) => {
            const on = c.id === picked;
            return (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${c.name}, ${c.owned ? '옷장에 있어요' : `콩 ${c.price}`}`}
                onPress={withTap(() => {
                  setPicked(c.id);
                  setLine(null);
                }, 'select')}
                style={{
                  width: 172,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  padding: 10,
                  borderRadius: 14,
                  borderWidth: on ? 2 : 1,
                  borderColor: on ? colors.pink : colors.line,
                  backgroundColor: colors.panel,
                }}
              >
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 9,
                    backgroundColor: c.shirt,
                    borderWidth: 1,
                    borderColor: colors.lineStrong,
                  }}
                />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: fonts.title, fontSize: 15, color: colors.ink }}>
                    {c.name}
                  </Text>
                  <Text style={{ fontFamily: fonts.body, fontSize: 12, color: colors.ink3 }}>
                    {closet.wearing === c.id
                      ? '입고 있어요'
                      : c.owned
                        ? '옷장에 있어요'
                        : `콩 ${c.price}`}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        <Panel style={{ padding: 14, gap: 8 }}>
          {item === null ? (
            <Text style={body}>입혀 볼 옷을 골라 주세요.</Text>
          ) : item.owned ? (
            closet.wearing === item.id ? (
              <SecondaryButton
                label="원래 옷으로 갈아입히기"
                height={44}
                disabled={busy}
                onPress={() => wear(null)}
              />
            ) : (
              <PrimaryButton
                label={`${josa(item.name, '으로', '로')} 갈아입히기`}
                height={44}
                disabled={busy}
                onPress={() => wear(item.id)}
              />
            )
          ) : (
            <PrimaryButton
              label={`콩 ${item.price}개로 사 주기`}
              height={44}
              disabled={busy || closet.kong < item.price}
              onPress={() => buy(item)}
            />
          )}
          {item && !item.owned && closet.kong < item.price && (
            <SecondaryButton
              label="미션으로 콩 모으기"
              icon="bag"
              height={40}
              fontSize={15}
              onPress={() => router.push('/missions')}
            />
          )}
        </Panel>
        {error !== '' && <Text style={[body, { color: colors.down }]}>{error}</Text>}
      </ScrollView>
    </Stage>
  );
}

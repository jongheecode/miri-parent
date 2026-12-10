import { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { api, ApiError } from '@/api';
import { SecondaryButton } from '@/components/ui';
import { places } from '@/data';
import { colors, fonts } from '@/theme';

// 우리 동네 (PRD-v2 4-5): 위치 정보 없이 동 이름과 장소의 실제 이름을 직접 적는다.
// 내 화면의 지도 이름표에만 쓰이고, 친구·커뮤니티에는 보이지 않는다
const input = {
  flex: 1,
  minWidth: 0,
  height: 42,
  borderRadius: 12,
  borderWidth: 1,
  borderColor: colors.lineStrong,
  backgroundColor: colors.panel,
  paddingHorizontal: 12,
  fontFamily: fonts.body,
  fontSize: 15,
  color: colors.ink,
} as const;

export function NeighborhoodEdit() {
  const [dong, setDong] = useState('');
  const [names, setNames] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .neighborhood()
      .then((n) => {
        setDong(n.dong ?? '');
        setNames(n.names);
      })
      .catch(() => {});
  }, []);

  const save = async () => {
    setBusy(true);
    setNote('');
    try {
      const n = await api.setNeighborhood({ dong: dong || null, names });
      setNames(n.names);
      setNote('저장했어요. 동네 지도 이름표가 바뀌어요.');
    } catch (e) {
      setNote(
        e instanceof ApiError && e.status === 400
          ? '이름은 20자 안에서 글자와 숫자로만 적어 주세요.'
          : '저장하지 못했어요.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 8 }}>
      <TextInput
        accessibilityLabel="동 이름"
        value={dong}
        onChangeText={setDong}
        placeholder="동 이름 (예: 망원동)"
        placeholderTextColor={colors.ink3}
        maxLength={20}
        style={input}
      />
      {places
        .filter((p) => p.id !== 'home')
        .map((p) => (
          <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ width: 56, fontFamily: fonts.title, fontSize: 14, color: colors.ink2 }}>
              {p.short}
            </Text>
            <TextInput
              accessibilityLabel={`${p.short} 실제 이름`}
              value={names[p.id] ?? ''}
              onChangeText={(t) => setNames({ ...names, [p.id]: t })}
              placeholder={p.short}
              placeholderTextColor={colors.ink3}
              maxLength={20}
              style={input}
            />
          </View>
        ))}
      <SecondaryButton
        label="동네 이름 저장"
        height={42}
        fontSize={15}
        disabled={busy}
        onPress={save}
      />
      <Text style={{ fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: colors.ink2 }}>
        {note ||
          '위치 정보는 받지 않아요. 적은 이름은 우리 가족 화면의 지도에만 쓰이고, 친구 가족에게는 보이지 않아요.'}
      </Text>
    </View>
  );
}

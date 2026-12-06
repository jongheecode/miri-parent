import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { api } from '@/api';
import { PrimaryButton } from '@/components/ui';
import { colors, fonts } from '@/theme';

const MAX_BYTES = 5 * 1024 * 1024;

// 내 얼굴 사진 올리기 (기획서 '실사 얼굴', '개인정보'): 본인 사진만, 따로 동의를 받는다.
// 서버는 이미지인지만 확인하고 원본을 버린다. 지금은 시험 버전이라 사진 대신 그림으로 아이 얼굴을 만든다
export function FaceUpload({ onDone }: { onDone: () => void }) {
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const pick = async () => {
    if (busy) return;
    setError('');
    setBusy(true); // 사진첩이 두 번 열리지 않게 고르는 동안에도 막는다
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.6,
        base64: true,
      });
      if (res.canceled) return;
      const a = res.assets[0];
      const image = a.base64 ?? (a.uri.startsWith('data:') ? a.uri : null);
      if (!image) return setError('사진을 읽지 못했어요. 다른 사진을 골라 주세요.');
      if ((a.fileSize ?? 0) > MAX_BYTES) return setError('5MB보다 작은 사진을 골라 주세요.');
      await api.uploadFace(image);
      onDone();
    } catch {
      setError(
        '사진을 올리지 못했어요. 사진첩 접근을 허용했는지, 사진 파일이 맞는지 확인해 주세요.',
      );
    } finally {
      setBusy(false);
    }
  };

  const body = {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    color: colors.ink2,
  } as const;
  return (
    <View style={{ gap: 10 }}>
      <Text style={body}>
        내 얼굴 사진 한 장으로 아이 얼굴을 만들어요. 두 사람이 각자 자기 사진을 올려요. 사진은 아이
        얼굴을 만드는 데만 쓰고 바로 지워요.
      </Text>
      <Text style={[body, { color: colors.ink3, fontSize: 12 }]}>
        지금은 시험 버전이라 사진 대신 그림으로 그려요.
      </Text>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: agreed }}
        onPress={() => setAgreed(!agreed)}
        hitSlop={6}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
      >
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: 7,
            borderWidth: 2.5,
            borderColor: agreed ? colors.pink : '#E5C9D3',
            backgroundColor: agreed ? colors.pink : '#FFFFFF',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {agreed && (
            <View
              style={{
                width: 10,
                height: 5,
                borderLeftWidth: 2.5,
                borderBottomWidth: 2.5,
                borderColor: '#FFFFFF',
                transform: [{ rotate: '-45deg' }, { translateY: -1 }],
              }}
            />
          )}
        </View>
        <Text style={{ flex: 1, fontFamily: fonts.title, fontSize: 14, color: colors.ink }}>
          내 사진이고, 아이 얼굴을 만드는 데만 쓰는 것에 동의해요
        </Text>
      </Pressable>
      <PrimaryButton
        label={busy ? '올리는 중…' : '내 사진 고르기'}
        height={50}
        fontSize={18}
        disabled={!agreed || busy}
        onPress={pick}
      />
      {error !== '' && (
        <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.down }}>{error}</Text>
      )}
    </View>
  );
}

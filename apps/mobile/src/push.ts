import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { api } from '@/api';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/**
 * 아침 메시지 푸시를 받을 기기를 서버에 등록하고, 알림을 누르면 대화 화면으로 간다.
 * 실기기 + EAS projectId(app.json extra.eas.projectId)가 있어야 토큰이 나온다. 없으면 조용히 넘어간다.
 */
export function useRegisterPush() {
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(() => router.push('/chat'));
    (async () => {
      if (Platform.OS === 'web' || !Device.isDevice) return;
      const projectId = Constants.expoConfig?.extra?.eas?.projectId;
      if (!projectId) return;
      const { status } = await Notifications.requestPermissionsAsync();
      if (status !== 'granted') return;
      const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
      await api.registerDevice(data);
    })().catch(() => {});
    return () => sub.remove();
  }, []);
}

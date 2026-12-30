import '../global.css';

import { useEffect } from 'react';
import { PortalHost } from '@rn-primitives/portal';
import { BlurTargetView } from 'expo-blur';
import { Stack } from 'expo-router';
import { ThemeProvider } from 'expo-router/react-navigation';
import { AppState } from 'react-native';
import { OpeningSplash } from '@/components/common/OpeningSplash';
import { SirenAlert } from '@/components/common/SirenAlert';
import { ToastHost } from '@/components/common/ToastHost';
import { pagesRef } from '@/lib/blurTarget';
import { NAV_THEME } from '@/lib/theme';
import { prepareAlerts } from '@/services/alerts';
import { resumeWork, stopWork } from '@/services/duty';
import { pingStore } from '@/services/pingStore';
import { selectIsLoggedIn, useAuthStore } from '@/store/authStore';

export default function RootLayout() {
  const isLoggedIn = useAuthStore(selectIsLoggedIn);

  useEffect(() => {
    void prepareAlerts();
    void pingStore.removeOld();
  }, []);

  useEffect(() => {
    if (!isLoggedIn) {
      void stopWork();
      return;
    }
    void resumeWork();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void resumeWork();
    });
    return () => listener.remove();
  }, [isLoggedIn]);

  return (
    <ThemeProvider value={NAV_THEME.light}>
      <BlurTargetView ref={pagesRef} style={{ flex: 1 }}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Protected guard={isLoggedIn}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="new-task" />
          </Stack.Protected>
          <Stack.Protected guard={!isLoggedIn}>
            <Stack.Screen name="login" />
          </Stack.Protected>
        </Stack>
      </BlurTargetView>
      <PortalHost />
      <SirenAlert />
      <ToastHost />
      <OpeningSplash />
    </ThemeProvider>
  );
}

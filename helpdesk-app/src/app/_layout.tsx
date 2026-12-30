import '../global.css';

import { useEffect } from 'react';
import { PortalHost } from '@rn-primitives/portal';
import { BlurTargetView } from 'expo-blur';
import { Stack } from 'expo-router';
import { ThemeProvider } from 'expo-router/react-navigation';
import { colorScheme } from 'nativewind';
import { OpeningSplash } from '@/components/common/OpeningSplash';
import { ToastHost } from '@/components/common/ToastHost';
import { pagesRef } from '@/lib/blurTarget';
import { NAV_THEME } from '@/lib/theme';
import { selectIsLoggedIn, useAuthStore } from '@/store/authStore';
import { selectIsIncharge, useHelpdeskStore } from '@/store/helpdeskStore';
import { useThemeStore } from '@/store/themeStore';

export default function RootLayout() {
  const theme = useThemeStore((state) => state.theme);
  const isLoggedIn = useAuthStore(selectIsLoggedIn);
  const isIncharge = useHelpdeskStore(selectIsIncharge);
  const { orders, vendors, assets, consumables } = useHelpdeskStore((state) => state.purchase);

  const mayStockUp = consumables.see && consumables.add;

  useEffect(() => {
    colorScheme.set(theme);
  }, [theme]);

  return (
    <ThemeProvider value={NAV_THEME[theme]}>
      <BlurTargetView ref={pagesRef} style={{ flex: 1 }}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Protected guard={isLoggedIn}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="notifications" />
            <Stack.Screen name="new-ticket" />
            <Stack.Screen name="ticket/[id]" />
            <Stack.Protected guard={orders.see}>
              <Stack.Screen name="my-assets" />
              <Stack.Screen name="po/[id]" />
            </Stack.Protected>
            <Stack.Protected guard={orders.add || orders.edit}>
              <Stack.Screen name="po/form" />
            </Stack.Protected>
            <Stack.Protected guard={vendors.see}>
              <Stack.Screen name="vendors/index" />
            </Stack.Protected>
            <Stack.Protected guard={vendors.see || orders.add || orders.edit}>
              <Stack.Screen name="vendors/form" />
            </Stack.Protected>
            <Stack.Protected guard={assets.see}>
              <Stack.Screen name="stock/index" />
              <Stack.Screen name="stock/assets" />
              <Stack.Screen name="stock/[id]" />
              <Stack.Screen name="stock/employees" />
              <Stack.Screen name="stock/employee" />
              <Stack.Screen name="stock/repairs" />
              <Stack.Screen name="stock/contracts" />
              <Stack.Screen name="stock/renewals" />
              <Stack.Screen name="stock/history" />
              <Stack.Screen name="stock/categories" />
            </Stack.Protected>
            <Stack.Protected guard={assets.see && orders.see}>
              <Stack.Screen name="stock/inward" />
            </Stack.Protected>
            <Stack.Protected guard={assets.add || assets.edit}>
              <Stack.Screen name="stock/action" />
              <Stack.Screen name="stock/form" />
            </Stack.Protected>
            <Stack.Protected guard={assets.add || assets.edit || assets.remove}>
              <Stack.Screen name="stock/contract-form" />
              <Stack.Screen name="stock/category-form" />
            </Stack.Protected>
            <Stack.Protected guard={consumables.see}>
              <Stack.Screen name="consumables/index" />
              <Stack.Screen name="consumables/stock" />
              <Stack.Screen name="consumables/entries" />
              <Stack.Screen name="consumables/ledger" />
              <Stack.Screen name="consumables/consumption" />
              <Stack.Screen name="consumables/items" />
            </Stack.Protected>
            <Stack.Protected guard={mayStockUp}>
              <Stack.Screen name="consumables/slip" />
            </Stack.Protected>
            <Stack.Protected guard={mayStockUp || (consumables.see && consumables.remove)}>
              <Stack.Screen name="consumables/item-form" />
            </Stack.Protected>
            <Stack.Protected guard={consumables.see && consumables.edit}>
              <Stack.Screen name="consumables/low-stock-mail" />
            </Stack.Protected>
            <Stack.Protected guard={mayStockUp && assets.see}>
              <Stack.Screen name="consumables/move" />
            </Stack.Protected>
            <Stack.Protected guard={mayStockUp && assets.see && orders.see}>
              <Stack.Screen name="consumables/receive" />
            </Stack.Protected>
            <Stack.Protected guard={isIncharge}>
              <Stack.Screen name="categories/index" />
              <Stack.Screen name="categories/form" />
              <Stack.Screen name="settings" />
            </Stack.Protected>
          </Stack.Protected>
          <Stack.Protected guard={!isLoggedIn}>
            <Stack.Screen name="login" />
          </Stack.Protected>
        </Stack>
      </BlurTargetView>
      <PortalHost />
      <ToastHost />
      <OpeningSplash />
    </ThemeProvider>
  );
}

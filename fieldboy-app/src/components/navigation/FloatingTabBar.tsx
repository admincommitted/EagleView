import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, View } from 'react-native';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { APP_TABS } from '@/constants/tabs';
import { useBottomInset } from '@/hooks/useBottomInset';
import { cn } from '@/lib/utils';

const BAR_HEIGHT = 56;
const BAR_GAP = 10;
const SPACE_ABOVE = 14;

/** The free space a tab page leaves at its end, so the floating bar never covers its last row. */
export function useTabBarSpace() {
  return useBottomInset() + BAR_GAP + BAR_HEIGHT + SPACE_ABOVE;
}

export function FloatingTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const bottomInset = useBottomInset();

  const openTab = (routeKey: string, isActive: boolean) => {
    const event = emitter.emit({ type: 'tabPress', target: routeKey, canPreventDefault: true });
    if (!isActive && !event.defaultPrevented) navigateToTab(routeKey);
  };

  return (
    <View pointerEvents="box-none" className="absolute inset-x-0 px-4" style={{ bottom: bottomInset + BAR_GAP }}>
      <View
        role="tablist"
        className="w-full max-w-md flex-row items-center self-center rounded-full border border-border bg-card px-2 shadow-lg shadow-black/20"
        style={{ height: BAR_HEIGHT }}
      >
        {state.routes.map((route, index) => {
          const tab = APP_TABS.find((entry) => entry.name === route.name);
          if (!tab) return null;
          const isActive = state.index === index;
          const colour = isActive ? 'text-primary' : 'text-muted-foreground';
          return (
            <Pressable
              key={route.key}
              role="tab"
              aria-selected={isActive}
              accessibilityLabel={tab.title}
              className="h-full flex-1 items-center justify-center gap-0.5 active:opacity-60"
              onPress={() => openTab(route.key, isActive)}
            >
              <Icon as={tab.icon} size={20} className={colour} />
              <Text numberOfLines={1} className={cn('text-[11px] font-medium', colour)}>
                {tab.title}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

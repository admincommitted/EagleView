import { Fragment } from 'react';
import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, View } from 'react-native';
import { AddButton } from '@/components/common/AddButton';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { APP_TABS } from '@/constants/tabs';
import { useBottomInset } from '@/hooks/useBottomInset';
import { cn } from '@/lib/utils';

const BAR_HEIGHT = 56;
const BAR_GAP = 10;
const PLUS_ABOVE_BAR = 18;

/** The free space a tab page leaves at its end, so the floating bar never covers its last row. */
export function useTabBarSpace() {
  return useBottomInset() + BAR_GAP + BAR_HEIGHT + PLUS_ABOVE_BAR;
}

export function FloatingTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const bottomInset = useBottomInset();
  const middle = Math.ceil(state.routes.length / 2);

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
            <Fragment key={route.key}>
              {index === middle && (
                <View
                  className="mx-1 rounded-full border-4 border-background"
                  style={{ marginTop: -PLUS_ABOVE_BAR * 2 }}
                >
                  <AddButton label="New ticket" className="h-14 w-14" onPress={() => router.push('/new-ticket')} />
                </View>
              )}
              <Pressable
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
            </Fragment>
          );
        })}
      </View>
    </View>
  );
}

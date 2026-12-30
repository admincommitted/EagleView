import { Fragment, useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { LogOut } from 'lucide-react-native';
import { ScrollView, View } from 'react-native';
import { LogoutDialog } from '@/components/common/LogoutDialog';
import type { MenuPage } from '@/components/common/MenuCard';
import { MenuRow } from '@/components/common/MenuRow';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { UserAvatar } from '@/components/common/UserAvatar';
import { useTabBarSpace } from '@/components/navigation/FloatingTabBar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useAuthStore } from '@/store/authStore';
import { useHelpdeskStore } from '@/store/helpdeskStore';
import type { DeskMe } from '@/types/helpdesk';

interface ProfilePage extends Omit<MenuPage, 'href'> {
  isShown: boolean;
  open: () => void;
}

const deskRoleOf = (me: DeskMe) => {
  if (me.incharge) return 'Help Desk Incharge';
  if (me.onDesk) return 'Resolver';
  return me.seesAll ? 'Sees all tickets' : 'User';
};

export default function ProfileScreen() {
  const user = useAuthStore((state) => state.user);
  const { me, purchase, loadMe } = useHelpdeskStore();
  const [isAsking, setIsAsking] = useState(false);
  const bottomSpace = useTabBarSpace();

  // rights and categories may have been changed on the web meanwhile
  useFocusEffect(
    useCallback(() => {
      void loadMe();
    }, [loadMe]),
  );

  if (!me || !user) return null;
  const details = [
    { label: 'User ID', value: user.username },
    { label: 'E-mail', value: user.email },
    { label: 'Branch', value: me.branch },
  ].filter((detail) => detail.value);

  const allPages: ProfilePage[] = [
    {
      isShown: purchase.orders.see,
      icon: 'laptop',
      tone: 'blue',
      title: 'My Assets',
      text: 'What you hold, and a ticket about it',
      open: () => router.push('/my-assets'),
    },
    {
      isShown: purchase.assets.see,
      icon: 'assets',
      tone: 'purple',
      title: 'Asset & Stock',
      text: 'All assets: assign, return, repair, renewals',
      open: () => router.push('/stock'),
    },
    {
      isShown: purchase.consumables.see,
      icon: 'box',
      tone: 'orange',
      title: 'Consumable Stock',
      text: 'Paper, toner, pantry: in, issue, count',
      open: () => router.push('/consumables'),
    },
    {
      isShown: purchase.vendors.see,
      icon: 'shop',
      tone: 'teal',
      title: 'Vendor Master',
      text: 'Suppliers for the purchase orders',
      open: () => router.push('/vendors'),
    },
    {
      isShown: me.incharge,
      icon: 'tags',
      tone: 'green',
      title: 'Categories',
      text: `${me.categories.length} categories and who resolves them`,
      open: () => router.push('/categories'),
    },
    {
      isShown: me.incharge,
      icon: 'settings',
      tone: 'grey',
      title: 'Settings',
      text: 'Time limits, auto close, e-mail and WhatsApp',
      open: () => router.push('/settings'),
    },
  ];
  const pages = allPages.filter((page) => page.isShown);

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title="Profile" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: bottomSpace }}>
        <Card className="gap-3 px-3">
          <View className="flex-row items-center gap-3">
            <UserAvatar name={me.name} className="size-12" />
            <View className="flex-1 items-start gap-1">
              <Text numberOfLines={1} className="text-base font-semibold">
                {me.name}
              </Text>
              <Badge variant="info">
                <Text>{deskRoleOf(me)}</Text>
              </Badge>
            </View>
          </View>
          <View className="gap-1.5 border-t border-border pt-2.5">
            {details.map((detail) => (
              <View key={detail.label} className="flex-row gap-3">
                <Text className="w-16 text-[13px] text-muted-foreground">{detail.label}</Text>
                <Text numberOfLines={1} className="flex-1 text-[13px] font-medium">
                  {detail.value}
                </Text>
              </View>
            ))}
          </View>
        </Card>
        {pages.length > 0 && (
          <Card className="gap-0 overflow-hidden py-0">
            {pages.map((page, index) => (
              <Fragment key={page.title}>
                {index > 0 && <View className="h-px bg-border" />}
                <MenuRow icon={page.icon} tone={page.tone} title={page.title} text={page.text} onPress={page.open} />
              </Fragment>
            ))}
          </Card>
        )}
        <Button variant="outline" onPress={() => setIsAsking(true)}>
          <Icon as={LogOut} size={16} className="text-destructive" />
          <Text className="text-destructive">Log out</Text>
        </Button>
      </ScrollView>
      <LogoutDialog isOpen={isAsking} onClose={() => setIsAsking(false)} />
    </View>
  );
}

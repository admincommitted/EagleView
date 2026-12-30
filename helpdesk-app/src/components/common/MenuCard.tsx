import { Fragment } from 'react';
import { router, type Href } from 'expo-router';
import { View } from 'react-native';
import { Card } from '@/components/ui/card';
import type { AppIconName } from '@/constants/appIcons';
import type { Tone } from '@/constants/tones';
import { MenuRow } from './MenuRow';

export interface MenuPage {
  icon: AppIconName;
  tone: Tone;
  title: string;
  text: string;
  href: Href;
}

/** The pages of a module, one below the other. */
export function MenuCard({ pages }: { pages: MenuPage[] }) {
  return (
    <Card className="gap-0 overflow-hidden py-0">
      {pages.map((page, index) => (
        <Fragment key={page.title}>
          {index > 0 && <View className="h-px bg-border" />}
          <MenuRow
            icon={page.icon}
            tone={page.tone}
            title={page.title}
            text={page.text}
            onPress={() => router.push(page.href)}
          />
        </Fragment>
      ))}
    </Card>
  );
}

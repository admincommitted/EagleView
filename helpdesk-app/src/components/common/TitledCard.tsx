import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';

interface TitledCardProps {
  title: string;
  right?: ReactNode;
  children: ReactNode;
}

/** A card with a small heading, for one part of a detail page. */
export function TitledCard({ title, right, children }: TitledCardProps) {
  return (
    <Card className="gap-2.5 px-3">
      <View className="flex-row items-center justify-between gap-2">
        <Text role="heading" className="text-xs font-semibold text-muted-foreground">
          {title}
        </Text>
        {right}
      </View>
      {children}
    </Card>
  );
}

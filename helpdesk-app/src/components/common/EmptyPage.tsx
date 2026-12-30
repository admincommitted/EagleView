import { View } from 'react-native';
import { EmptyMessage, type EmptyIcon } from './EmptyMessage';
import { ScreenHeader } from './ScreenHeader';

interface EmptyPageProps {
  title: string;
  icon: EmptyIcon;
  text: string;
  showBack?: boolean;
}

/** A page with only a message. */
export function EmptyPage({ title, icon, text, showBack }: EmptyPageProps) {
  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title={title} showBack={showBack} />
      <View className="flex-1 justify-center pb-24">
        <EmptyMessage icon={icon} text={text} />
      </View>
    </View>
  );
}

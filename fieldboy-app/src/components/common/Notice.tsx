import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

const TONES = {
  info: 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  error: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300',
  success: 'bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300',
};

export function Notice({ tone, children }: { tone: keyof typeof TONES; children: string }) {
  return (
    <Text role="alert" className={cn('overflow-hidden rounded-lg px-3 py-2 text-[13px] font-medium', TONES[tone])}>
      {children}
    </Text>
  );
}

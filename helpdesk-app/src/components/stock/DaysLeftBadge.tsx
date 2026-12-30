import { ToneBadge } from '@/components/common/ToneBadge';

const SOON_DAYS = 30;

function daysText(daysLeft: number) {
  if (daysLeft === 0) return 'Today';
  const days = Math.abs(daysLeft);
  const text = `${days} day${days === 1 ? '' : 's'}`;
  return daysLeft < 0 ? `${text} over` : `${text} left`;
}

/** Red once the date is past, orange in the last month. */
export function DaysLeftBadge({ daysLeft }: { daysLeft: number }) {
  return (
    <ToneBadge tone={daysLeft < 0 ? 'red' : daysLeft <= SOON_DAYS ? 'orange' : 'green'} text={daysText(daysLeft)} />
  );
}

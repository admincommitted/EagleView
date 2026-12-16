// Month Closing as iCAFFE lays it out: one page - close or open a month (or a whole year), and list the closed months.
import { useMonthClosing } from './MonthClosingParts/hooks/useMonthClosing';
import { MonthClosingScreen } from './MonthClosingParts/sections/MonthClosingScreen';

export const MONTH_CLOSING_DESK = 'monthclose';

export default function MonthClosingDesk() {
  const form = useMonthClosing();
  return <MonthClosingScreen form={form} />;
}

import { HomePage } from '@/components/home/HomePage';
import { homeScopeOf } from '@/constants/ticketViews';
import { useHelpdeskStore } from '@/store/helpdeskStore';

export default function HomeScreen() {
  const me = useHelpdeskStore((state) => state.me);
  if (!me) return null;
  const scope = homeScopeOf(me);
  // a changed right starts Home again
  return <HomePage key={scope} me={me} scope={scope} />;
}

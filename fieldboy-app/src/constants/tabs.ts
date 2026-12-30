import { House, Route, User, type LucideIcon } from 'lucide-react-native';

interface AppTab {
  /** the file name in src/app/(tabs) */
  name: string;
  title: string;
  icon: LucideIcon;
}

export const APP_TABS: AppTab[] = [
  { name: 'index', title: 'Home', icon: House },
  { name: 'today', title: 'Today', icon: Route },
  { name: 'profile', title: 'Profile', icon: User },
];

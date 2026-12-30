import { House, Laptop, ShoppingCart, Ticket, User, type LucideIcon } from 'lucide-react-native';
import type { PurchaseRights } from '@/lib/purchaseRights';

interface AppTab {
  /** the file name in src/app/(tabs) */
  name: string;
  title: string;
  icon: LucideIcon;
  /** without it the tab is for everyone */
  isFor?: (rights: PurchaseRights) => boolean;
}

/**
 * The bottom tabs in order. Everyone gets four of them, two on each side of the round +: who may not see the purchase
 * orders has My Assets in that place, the others find it in Profile.
 */
export const APP_TABS: AppTab[] = [
  { name: 'index', title: 'Home', icon: House },
  { name: 'tickets', title: 'Tickets', icon: Ticket },
  { name: 'po', title: 'PO', icon: ShoppingCart, isFor: ({ orders }) => orders.see },
  { name: 'assets', title: 'My Assets', icon: Laptop, isFor: ({ orders }) => !orders.see },
  { name: 'profile', title: 'Profile', icon: User },
];

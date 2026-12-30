import type { Tone } from '@/constants/tones';
import type { Priority } from '@/types/field';

export const PING_EVERY_MS = 15000;

export const AGENT_ROLES = ['Fleet Driver', 'Doc Collection', 'Customs Clerk', 'Airport Runner', 'Other'];

export const PRIORITIES: Priority[] = ['Low', 'Normal', 'High', 'Urgent'];

export const PRIORITY_TONE: Record<Priority, Tone> = { Low: 'grey', Normal: 'blue', High: 'orange', Urgent: 'red' };

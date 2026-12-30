import { startOfToday } from '@/lib/times';
import type { DayEvent } from '@/types/field';

const MINUTE_MS = 60000;

const msBetween = (from: string, to: string) => new Date(to).getTime() - new Date(from).getTime();

/** 5 min, 1 hr 20 min */
export function durationText(milliseconds: number) {
  const minutes = Math.round(milliseconds / MINUTE_MS);
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest === 0 ? `${minutes / 60} hr` : `${Math.floor(minutes / 60)} hr ${rest} min`;
}

/** One duty or one task of the day, from its beginning to its end. */
export interface WorkItem {
  id: number;
  isDuty: boolean;
  title: string;
  place: string;
  /** null when it began on an earlier day */
  from: string | null;
  to: string | null;
  state: 'running' | 'done' | 'replaced';
}

const itemFrom = (event: DayEvent, isDuty: boolean): WorkItem => ({
  id: event.id,
  isDuty,
  title: event.title,
  place: event.place,
  from: event.at,
  to: null,
  state: 'running',
});

/** The events of today as duties and tasks, with the time on duty until now and the number of tasks done. */
export function toWorkday(events: DayEvent[], runningSince: string | null) {
  const today = startOfToday().toISOString();
  const items: WorkItem[] = [];
  const running = (isDuty: boolean) => items.find((item) => item.isDuty === isDuty && item.state === 'running');

  events.forEach((event) => {
    const isDuty = event.kind === 'dutyStarted' || event.kind === 'dutyEnded';
    const open = running(isDuty);
    if (event.kind === 'dutyStarted' || event.kind === 'taskStarted') {
      if (open) open.state = 'replaced';
      items.push(itemFrom(event, isDuty));
    } else if (open) {
      open.to = event.at;
      open.state = 'done';
    } else items.push({ ...itemFrom(event, isDuty), from: null, to: event.at, state: 'done' });
  });

  // a duty that the office ended by disconnecting the phone has no end of its own
  const openDuty = running(true);
  if (openDuty && !runningSince) openDuty.state = 'replaced';

  const endedMs = items
    .filter((item) => item.isDuty && item.to)
    .reduce((total, item) => total + msBetween(item.from ?? today, item.to ?? today), 0);
  const runningMs = runningSince ? msBetween(runningSince > today ? runningSince : today, new Date().toISOString()) : 0;
  return {
    items,
    dutyMs: endedMs + runningMs,
    tasksDone: items.filter((item) => !item.isDuty && item.state === 'done').length,
  };
}

/** 03:49 PM - 03:55 PM, 6 min */
export function periodText({ from, to, state }: WorkItem, timeText: (iso: string) => string) {
  if (from && to) return `${timeText(from)} - ${timeText(to)}, ${durationText(msBetween(from, to))}`;
  if (to) return `Until ${timeText(to)}`;
  return from ? `${state === 'running' ? 'Since' : 'From'} ${timeText(from)}` : '';
}

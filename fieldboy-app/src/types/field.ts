export interface Agent {
  id: string;
  name: string;
  role: string;
  vehicleNumber: string;
}

export type Priority = 'Low' | 'Normal' | 'High' | 'Urgent';

export interface FieldTask {
  title: string;
  location: string;
  priority: Priority;
  /** the time the office gave it */
  receivedAt: string;
  isOwn: boolean;
}

/** The open task of this field boy as the office has it. */
export interface OfficeTask {
  title: string;
  location?: string | null;
  priority?: string | null;
  assignedAt?: string | null;
}

/** What the field boy did with a task, until the office knows it. */
export interface TaskReport {
  kind: 'started' | 'done';
  task: FieldTask;
  /** the task he had before an own one */
  replaced: FieldTask | null;
}

export interface Siren {
  message: string;
  receivedAt: string;
}

/** One position of the phone, as the server takes it. */
export interface Position {
  lat: number;
  lng: number;
  /** metres */
  accuracy: number | null;
  /** km/h */
  speed: number;
  heading: number | null;
  /** percent */
  battery: number | null;
  recordedAt: string;
}

export interface Ping extends Position {
  id: number;
  isSent: boolean;
}

/** A position on its way to the office; the server keeps the name beside it. */
export interface NamedPing extends Ping {
  locationName?: string;
}

export type DayEventKind = 'dutyStarted' | 'dutyEnded' | 'taskStarted' | 'taskDone';

/** One thing the field boy did, for his list of the day. */
export interface DayEvent {
  id: number;
  kind: DayEventKind;
  /** of the task; empty for a duty */
  title: string;
  place: string;
  at: string;
}

export interface DayTotals {
  sent: number;
  waiting: number;
}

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
  /** the time it came to this phone */
  receivedAt: string;
  isOwn: boolean;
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

export interface DayTotals {
  sent: number;
  waiting: number;
}

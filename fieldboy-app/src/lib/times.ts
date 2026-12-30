/** 03:07 PM */
export const clockTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }).toUpperCase();

/** 03:07:15 PM */
export const exactTime = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour12: true }).toUpperCase();

export function startOfToday() {
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  return day;
}

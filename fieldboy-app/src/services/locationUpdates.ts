import * as Location from 'expo-location';
import { PING_EVERY_MS } from '@/constants/field';

export const LOCATION_TASK = 'field-location';

/**
 * Android keeps giving the location with the screen off or another app open, as long as the notification of this
 * service stands. It may only be started while the app is open.
 */
export const startUpdates = () =>
  Location.startLocationUpdatesAsync(LOCATION_TASK, {
    accuracy: Location.Accuracy.High,
    timeInterval: PING_EVERY_MS,
    distanceInterval: 0,
    foregroundService: {
      notificationTitle: 'You are on duty',
      notificationBody: 'Your location goes to the office. End the duty in the app to stop it.',
      notificationColor: '#1559E0',
      killServiceOnDestroy: false,
    },
  });

export const hasUpdates = () => Location.hasStartedLocationUpdatesAsync(LOCATION_TASK);

export async function stopUpdates() {
  if (await hasUpdates()) await Location.stopLocationUpdatesAsync(LOCATION_TASK);
}

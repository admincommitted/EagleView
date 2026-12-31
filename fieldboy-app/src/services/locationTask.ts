import type { LocationObject } from 'expo-location';
import { defineTask } from 'expo-task-manager';
import { useAuthStore } from '@/store/authStore';
import { useDutyStore } from '@/store/dutyStore';
import { useWorkStore } from '@/store/workStore';
import { LOCATION_TASK, stopUpdates } from './locationUpdates';
import { connectOffice } from './officeSocket';
import { syncTask } from './officeTask';
import { recordLocations } from './pingSender';

defineTask<{ locations: LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
  if (error) {
    useDutyStore.setState({ sendProblem: `No GPS: ${error.message}` });
    return;
  }
  const isWanted = useAuthStore.getState().token && useDutyStore.getState().isOnDuty;
  if (!isWanted) {
    await stopUpdates();
    return;
  }
  // timers sleep while the screen is off, so a lost connection is opened again from here
  void connectOffice();
  if (useWorkStore.getState().reports.length > 0) void syncTask();
  await recordLocations(data.locations);
});

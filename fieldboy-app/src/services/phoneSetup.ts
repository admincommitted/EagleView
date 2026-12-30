import { applicationId } from 'expo-application';
import { isBatteryOptimizationEnabledAsync } from 'expo-battery';
import { ActivityAction, startActivityAsync } from 'expo-intent-launcher';
import * as Location from 'expo-location';
import { Linking, Platform } from 'react-native';
import { askToNotify, mayNotify } from './alerts';

export type SetupStep = 'location' | 'precise' | 'gps' | 'notifications' | 'battery';

const isAndroid = Platform.OS === 'android';

/** What on this phone still keeps the location from reaching the office, or an alert from reaching the field boy. */
export async function missingSteps(): Promise<SetupStep[]> {
  const [permission, isGpsOn, isNotified, isBatterySaved] = await Promise.all([
    Location.getForegroundPermissionsAsync(),
    Location.hasServicesEnabledAsync(),
    mayNotify(),
    isBatteryOptimizationEnabledAsync(),
  ]);
  const steps: SetupStep[] = [];
  if (!permission.granted) steps.push('location');
  if (permission.granted && permission.android?.accuracy === 'coarse') steps.push('precise');
  if (!isGpsOn) steps.push('gps');
  if (!isNotified) steps.push('notifications');
  if (isAndroid && isBatterySaved) steps.push('battery');
  return steps;
}

async function askLocation() {
  const { granted, canAskAgain, android } = await Location.requestForegroundPermissionsAsync();
  const isEnough = granted && android?.accuracy !== 'coarse';
  if (!isEnough && !canAskAgain) await Linking.openSettings();
}

async function turnGpsOn() {
  if (isAndroid) await Location.enableNetworkProviderAsync();
}

async function allowNotifications() {
  if (!(await askToNotify())) await Linking.openSettings();
}

async function freeFromBatterySaving() {
  if (isAndroid)
    await startActivityAsync(ActivityAction.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, { data: `package:${applicationId}` });
}

const FIXES: Record<SetupStep, () => Promise<void>> = {
  location: askLocation,
  precise: askLocation,
  gps: turnGpsOn,
  notifications: allowNotifications,
  battery: freeFromBatterySaving,
};

/** Opens the phone's own question or setting; what was chosen there shows in missingSteps(). */
export async function fixStep(step: SetupStep) {
  try {
    await FIXES[step]();
  } catch (error) {
    console.warn(`${step} was not changed:`, error);
  }
}

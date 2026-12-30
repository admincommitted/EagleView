import {
  AndroidAudioUsage,
  AndroidImportance,
  dismissAllNotificationsAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';

const TASK_CHANNEL = 'tasks';
const SIREN_CHANNEL = 'siren';
const SIREN_SOUND = 'siren.wav';
const SIREN_BUZZ = [0, 800, 300, 800, 300, 800];

setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** Android shows a message only in a channel that exists, and asks for the right only after there is one. */
export async function prepareAlerts() {
  await setNotificationChannelAsync(TASK_CHANNEL, {
    name: 'New tasks',
    importance: AndroidImportance.HIGH,
  });
  await setNotificationChannelAsync(SIREN_CHANNEL, {
    name: 'Office siren',
    importance: AndroidImportance.MAX,
    sound: SIREN_SOUND,
    vibrationPattern: SIREN_BUZZ,
    audioAttributes: { usage: AndroidAudioUsage.ALARM },
  });
}

async function notify(channelId: string, title: string, body: string) {
  try {
    await scheduleNotificationAsync({ content: { title, body }, trigger: { channelId } });
  } catch (error) {
    console.warn('Could not show the alert:', error);
  }
}

export const notifyTask = (task: string, location?: string) =>
  notify(TASK_CHANNEL, 'New task from the office', [task, location].filter(Boolean).join(' - '));

export const notifySiren = (message: string) => notify(SIREN_CHANNEL, 'URGENT: the office is calling', message);

export async function mayNotify() {
  return (await getPermissionsAsync()).granted;
}

export async function askToNotify() {
  return (await requestPermissionsAsync()).granted;
}

export async function clearAlerts() {
  await dismissAllNotificationsAsync();
}

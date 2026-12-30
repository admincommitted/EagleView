import { useAuthStore } from '@/store/authStore';
import { noteEvent, useDayStore } from '@/store/dayStore';
import { useDutyStore } from '@/store/dutyStore';
import { useWorkStore } from '@/store/workStore';
import { fieldApi } from './fieldApi';
import { hasUpdates, startUpdates, stopUpdates } from './locationUpdates';
import { closeOffice, connectOffice } from './officeSocket';
import { fixStep, missingSteps, type SetupStep } from './phoneSetup';
import { sendWaiting } from './pingSender';

const NEEDED_STEPS: SetupStep[] = ['location', 'precise', 'gps'];
const NEEDED_TEXT = 'Turn on the location and allow it for this app, then start the duty again.';

/** Asks for what is missing, then starts sending the location. Throws what the field boy has to do. */
export async function startDuty() {
  for (const step of await missingSteps()) if (step !== 'battery') await fixStep(step);
  const stillMissing = await missingSteps();
  if (NEEDED_STEPS.some((step) => stillMissing.includes(step))) throw new Error(NEEDED_TEXT);
  useDutyStore.getState().begin();
  try {
    await startUpdates();
  } catch (error) {
    useDutyStore.getState().end();
    throw error;
  }
  await noteEvent('dutyStarted');
}

/** Stops the location, sends the rest and tells the office. Without internet the rest goes later. */
export async function endDuty() {
  const { agent } = useAuthStore.getState();
  const wasOnDuty = useDutyStore.getState().isOnDuty;
  await stopUpdates();
  useDutyStore.getState().end();
  if (wasOnDuty) await noteEvent('dutyEnded');
  const sent = await sendWaiting();
  if (!agent || sent > 0) return;
  try {
    await fieldApi.setOffline(agent.id);
  } catch {
    // the office sees Offline by itself some minutes after the last position
  }
}

/** Whenever the app is opened: the live line, what still waits, and a duty that Android has stopped meanwhile. */
export async function resumeWork() {
  void connectOffice();
  const { isOnDuty } = useDutyStore.getState();
  const isRunning = await hasUpdates();
  if (isOnDuty && !isRunning) {
    try {
      await startUpdates();
    } catch (error) {
      console.warn('The duty could not go on:', error);
      useDutyStore.setState({ sendProblem: NEEDED_TEXT });
      return;
    }
  }
  if (!isOnDuty && isRunning) await stopUpdates();
  await sendWaiting();
}

/** After the login has ended, by the field boy or by the office. */
export async function stopWork() {
  closeOffice();
  useWorkStore.getState().clear();
  useDayStore.setState({ events: null });
  useDutyStore.getState().end();
  await stopUpdates();
}

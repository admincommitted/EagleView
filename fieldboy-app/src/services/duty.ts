import { noteEvent, useDayStore } from '@/store/dayStore';
import { useDutyStore } from '@/store/dutyStore';
import { useWorkStore } from '@/store/workStore';
import { hasUpdates, startUpdates, stopUpdates } from './locationUpdates';
import { closeOffice, connectOffice } from './officeSocket';
import { syncTask } from './officeTask';
import { fixStep, missingSteps, type SetupStep } from './phoneSetup';
import { sendWaiting } from './pingSender';

const NEEDED_STEPS: SetupStep[] = ['location', 'precise', 'gps'];
const NEEDED_TEXT = 'Turn on the location and allow it for this app, then start the duty again.';
const STOPPED_TEXT = 'Your location is not recorded now. Turn on the location of this phone and open the app again.';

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

/** Stops the location, sends the rest and tells the office. Without internet both go later. */
export async function endDuty() {
  const wasOnDuty = useDutyStore.getState().isOnDuty;
  await stopUpdates();
  useDutyStore.getState().end();
  if (wasOnDuty) await noteEvent('dutyEnded');
  await sendWaiting();
}

/** Whenever the app is opened: the live line, what still waits, and a duty that Android has stopped meanwhile. */
export async function resumeWork() {
  // a new connection asks for the task by itself
  if (useWorkStore.getState().isConnected) void syncTask();
  void connectOffice();
  const { isOnDuty } = useDutyStore.getState();
  const isRunning = await hasUpdates();
  let problem = '';
  if (isOnDuty && !isRunning) {
    try {
      await startUpdates();
    } catch (error) {
      console.warn('The duty could not go on:', error);
      problem = STOPPED_TEXT;
    }
  }
  if (!isOnDuty && isRunning) await stopUpdates();
  await sendWaiting();
  if (problem) useDutyStore.setState({ sendProblem: problem });
}

/** After the login has ended, by the field boy or by the office. */
export async function stopWork() {
  closeOffice();
  useWorkStore.getState().clear();
  useDayStore.setState({ events: null });
  useDutyStore.getState().end();
  await stopUpdates();
}

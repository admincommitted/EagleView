import { AppState, Vibration } from 'react-native';
import { PRIORITIES } from '@/constants/field';
import { useAuthStore } from '@/store/authStore';
import { noteEvent } from '@/store/dayStore';
import { showToast } from '@/store/toastStore';
import { useWorkStore } from '@/store/workStore';
import type { FieldTask, OfficeTask, Priority, TaskReport } from '@/types/field';
import { notifyTask } from './alerts';
import { isRefused } from './axiosInstance';
import { fieldApi } from './fieldApi';

const SHORT_BUZZ = [0, 200, 100, 200];

const priorityOf = (text?: string | null): Priority => PRIORITIES.find((priority) => priority === text) ?? 'Normal';

/** Puts a task of the office on the phone and tells the field boy. */
export function receiveTask({ title, location, priority, assignedAt }: OfficeTask) {
  useWorkStore.getState().setTask({
    title,
    location: location ?? '',
    priority: priorityOf(priority),
    receivedAt: assignedAt ?? new Date().toISOString(),
    isOwn: false,
  });
  void noteEvent('taskStarted', title, location ?? '');
  if (AppState.currentState === 'active') {
    Vibration.vibrate(SHORT_BUZZ);
    showToast('success', `New task: ${title}`);
  } else void notifyTask(title, location ?? undefined);
}

/** The place of an own task is only on the phone as he typed it, so there the title alone says that it is the same. */
const isSame = (task: FieldTask, officeTask: OfficeTask) =>
  task.title === officeTask.title && (task.isOwn || task.location === (officeTask.location ?? ''));

/** Tells the office one thing, unless it knows it already or has given another task meanwhile, which then counts. */
async function sendReport({ kind, task, replaced }: TaskReport) {
  const { agent } = useAuthStore.getState();
  if (!agent) return;
  const officeTask = await fieldApi.myTask();
  if (kind === 'done') {
    const isOpen = officeTask === undefined || (officeTask !== null && isSame(task, officeTask));
    if (isOpen) await fieldApi.completeTask(agent.id);
    return;
  }
  const isKnown = !officeTask || (replaced !== null && isSame(replaced, officeTask));
  if (isKnown) await fieldApi.reportTask(agent, task.title, task.location, task.priority);
}

/** What was done on the phone goes to the office in its order; what cannot go stays for the next time. */
async function sendReports() {
  for (let [report] = useWorkStore.getState().reports; report; [report] = useWorkStore.getState().reports) {
    try {
      await sendReport(report);
    } catch (error) {
      // the server will never take this one, and it must not hold up the next ones
      if (!isRefused(error)) throw error;
      console.warn('The office refused a report:', error);
    }
    useWorkStore.getState().dropReport(report);
  }
}

/** The live line tells a task only at the moment it is given: this gets what was given or marked done meanwhile. */
async function catchUpTask() {
  const before = useWorkStore.getState().task;
  const officeTask = await fieldApi.myTask();
  const { task, setTask, reports } = useWorkStore.getState();
  // a server without this answer, or a change on the phone while it was asked
  if (officeTask === undefined || task !== before || reports.length > 0) return;
  if (officeTask) {
    if (!task || !isSame(task, officeTask)) receiveTask(officeTask);
  } else if (task) {
    setTask(null);
    void noteEvent('taskDone', task.title, task.location);
    showToast('success', 'The office has marked your task as done.');
  }
}

async function syncOnce() {
  try {
    await sendReports();
    await catchUpTask();
  } catch (error) {
    console.warn('The tasks could not be compared with the office:', error);
  }
}

let running: Promise<void> | null = null;

/** Brings the phone and the office to the same task. Answers whether the office knows everything. */
export async function syncTask() {
  while (running) await running;
  running = syncOnce();
  await running;
  running = null;
  return useWorkStore.getState().reports.length === 0;
}

const reportText = (isSent: boolean) =>
  isSent ? 'The office has been told.' : 'Saved. The office is told when the internet is back.';

export async function finishTask(task: FieldTask) {
  const { setTask, addReport } = useWorkStore.getState();
  setTask(null);
  addReport({ kind: 'done', task, replaced: null });
  void noteEvent('taskDone', task.title, task.location);
  showToast('success', `Task done. ${reportText(await syncTask())}`);
}

export async function startOwnTask(task: FieldTask) {
  const { task: replaced, setTask, addReport } = useWorkStore.getState();
  setTask(task);
  addReport({ kind: 'started', task, replaced });
  void noteEvent('taskStarted', task.title, task.location);
  showToast('success', reportText(await syncTask()));
}

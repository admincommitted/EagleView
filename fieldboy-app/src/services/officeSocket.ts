import { AppState, Vibration } from 'react-native';
import { io, type Socket } from 'socket.io-client';
import { PRIORITIES } from '@/constants/field';
import { useAuthStore } from '@/store/authStore';
import { noteEvent } from '@/store/dayStore';
import { showToast } from '@/store/toastStore';
import { useWorkStore } from '@/store/workStore';
import type { Priority } from '@/types/field';
import { notifySiren, notifyTask } from './alerts';
import { findServer } from './serverAddress';

interface TaskMessage {
  agentId: string;
  task: string;
  location?: string;
  priority?: string;
  isSelfAssigned?: boolean;
}

interface SirenMessage {
  agentId: string;
  message: string;
}

const SHORT_BUZZ = [0, 200, 100, 200];

let socket: Socket | null = null;
let socketAddress = '';

const isMine = (agentId: string) => agentId === useAuthStore.getState().agent?.id;
const isAppOpen = () => AppState.currentState === 'active';
const priorityOf = (text?: string): Priority => PRIORITIES.find((priority) => priority === text) ?? 'Normal';

function onTask({ agentId, task, location, priority, isSelfAssigned }: TaskMessage) {
  if (!isMine(agentId) || isSelfAssigned) return;
  useWorkStore.getState().setTask({
    title: task,
    location: location ?? '',
    priority: priorityOf(priority),
    receivedAt: new Date().toISOString(),
    isOwn: false,
  });
  void noteEvent('taskStarted', task, location);
  if (isAppOpen()) {
    Vibration.vibrate(SHORT_BUZZ);
    showToast('success', `New task: ${task}`);
  } else void notifyTask(task, location);
}

function onSiren({ agentId, message }: SirenMessage) {
  if (!isMine(agentId)) return;
  useWorkStore.getState().setSiren({ message, receivedAt: new Date().toISOString() });
  if (!isAppOpen()) void notifySiren(message);
}

export function closeOffice() {
  socket?.disconnect();
  socket = null;
  useWorkStore.getState().setConnected(false);
}

/** The live line on which the office sends tasks and the siren; opens it again when it was lost. */
export async function connectOffice() {
  if (socket?.connected) return;
  const address = await findServer();
  const { token } = useAuthStore.getState();
  if (!token || !address || socket?.connected) return;
  if (socket && socketAddress === address) {
    socket.disconnect().connect();
    return;
  }
  socket?.disconnect();
  socketAddress = address;
  const { setConnected } = useWorkStore.getState();
  socket = io(address, { transports: ['websocket'], auth: { fieldToken: token } });
  socket.on('connect', () => setConnected(true));
  socket.on('disconnect', () => setConnected(false));
  socket.on('agent_task_updated', onTask);
  socket.on('siren_triggered', onSiren);
}

import { AppState } from 'react-native';
import { io, type Socket } from 'socket.io-client';
import { useAuthStore } from '@/store/authStore';
import { useWorkStore } from '@/store/workStore';
import { notifySiren } from './alerts';
import { receiveTask, syncTask } from './officeTask';
import { sendWaiting } from './pingSender';
import { findServer, forgetServer } from './serverAddress';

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

const RETRY_MS = 10000;

let socket: Socket | null = null;
let socketAddress = '';

const isMine = (agentId: string) => agentId === useAuthStore.getState().agent?.id;
const isAppOpen = () => AppState.currentState === 'active';

function onTask({ agentId, task, location, priority, isSelfAssigned }: TaskMessage) {
  if (!isMine(agentId) || isSelfAssigned) return;
  receiveTask({ title: task, location, priority });
}

function onSiren({ agentId, message }: SirenMessage) {
  if (!isMine(agentId)) return;
  useWorkStore.getState().setSiren({ message, receivedAt: new Date().toISOString() });
  if (!isAppOpen()) void notifySiren(message);
}

/** The phone may have changed between mobile data and the office Wi-Fi, where another address answers. */
async function tryOtherAddress(failed: Socket) {
  forgetServer();
  const address = await findServer();
  if (socket === failed && address !== socketAddress) await connectOffice();
}

/** The library itself tries again after a lost network, but not after the server has closed or refused the line. */
function retryIfClosed(line: Socket) {
  if (line.active) return;
  setTimeout(() => {
    if (socket === line) void connectOffice();
  }, RETRY_MS);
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
  const line = io(address, { transports: ['websocket'], auth: { fieldToken: token } });
  socket = line;
  line.on('connect', () => {
    setConnected(true);
    // what was missed or kept while there was no line
    void syncTask();
    void sendWaiting();
  });
  line.on('connect_error', () => {
    void tryOtherAddress(line);
    retryIfClosed(line);
  });
  line.on('disconnect', () => {
    setConnected(false);
    retryIfClosed(line);
  });
  line.on('agent_task_updated', onTask);
  line.on('siren_triggered', onSiren);
}

import { useCallback, useEffect, useState } from 'react';
import { io as socketIO } from 'socket.io-client';
import toast from 'react-hot-toast';
import askConfirm from '@/components/common/askConfirm';
import { getToken } from '@/services/session';
import { fieldTrackingApi } from './fieldTrackingApi';
import { formatLastSeen, fromServerAgent, isReachable } from './agentStatus';

const EMPTY_TASK = { title: '', location: '', priority: 'Normal' };
const EMPTY_DISPATCH = { agentId: '', title: '', location: '', priority: 'Normal' };
const EMPTY_AGENT = { name: '', role: 'Fleet Driver', phone: '', vehicleNumber: '' };
const OFFLINE_ALERT_PAUSE_MS = 5 * 60 * 1000;
const PRIORITY_EMOJI = { Urgent: '🔴', High: '🟠', Normal: '🔵', Low: '🟢' };

const LAST_SEEN_REFRESH_MS = 30 * 1000;
const URGENT_PRIORITIES = ['Urgent', 'High'];

// +91 98765 43210, 098765 43210 and 9876543210 are the same number; empty when it is not a mobile number
const mobileNumber = (typed) => typed.replace(/\D/g, '').match(/^(?:91|0)?(\d{10})$/)?.[1] ?? '';

// live agent list (socket.io pings), the selected agent, the windows and their forms
export default function useFieldTracking() {
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedAgentId, setSelectedAgentId] = useState(null);
  const [, setClock] = useState(0);
  const [openWindow, setOpenWindow] = useState(null);

  const [sirenMessage, setSirenMessage] = useState('URGENT: Call Operations immediately!');
  const [newTask, setNewTask] = useState(EMPTY_TASK);
  const [dispatchData, setDispatchData] = useState(EMPTY_DISPATCH);
  const [newAgentData, setNewAgentData] = useState(EMPTY_AGENT);
  const [editedAgent, setEditedAgent] = useState(EMPTY_AGENT);
  const [savingAgent, setSavingAgent] = useState(false);
  const [reportDate, setReportDate] = useState(new Date().toISOString().split('T')[0]);
  const [reportData, setReportData] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);

  const updateAgent = useCallback((agentId, changesOf) => {
    setAgents((current) => current.map((agent) => (agent.id === agentId ? { ...agent, ...changesOf(agent) } : agent)));
  }, []);

  const removeAgent = useCallback((agentId) => {
    setAgents((current) => current.filter((agent) => agent.id !== agentId));
    setSelectedAgentId((selectedId) => (selectedId === agentId ? null : selectedId));
  }, []);

  const fetchAgents = useCallback(async () => {
    try {
      const answer = await fieldTrackingApi.agents();
      if (answer.success) setAgents(answer.data.map(fromServerAgent));
    } catch (error) {
      toast.error('Failed to load agents: ' + error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAgents();
    const socket = socketIO(window.location.origin, { transports: ['websocket', 'polling'], auth: { token: getToken() || '' } });

    socket.on('agent_location_update', ({ agentId, lat, lng, speed, battery, locationName, lastSeen }) => {
      updateAgent(agentId, (agent) => ({
        lat,
        lng,
        speed: speed || agent.speed,
        battery: battery ?? agent.battery,
        lastSeenAt: lastSeen,
        status: 'In Transit',
        livePings: [...agent.livePings, { lat, lng, locationName, speed: parseFloat(speed) || 0, recordedAt: lastSeen }],
      }));
    });

    socket.on('agent_task_updated', ({ agentId, task, location, priority, isSelfAssigned }) => {
      const startsTransit = isSelfAssigned || URGENT_PRIORITIES.includes(priority);
      updateAgent(agentId, (agent) => ({ task, taskPlace: location || agent.taskPlace, taskStatus: 'Pending', ...(startsTransit && isReachable(agent.status) && { status: 'In Transit' }) }));
    });

    socket.on('agent_status_updated', ({ agentId, status }) => updateAgent(agentId, () => ({ status })));

    socket.on('agent_added', (newAgent) => {
      setAgents((current) => [...current.filter((agent) => agent.id !== newAgent.id), fromServerAgent(newAgent)]);
      toast.success(`New agent ${newAgent.name} added!`);
    });

    socket.on('agent_removed', ({ agentId }) => removeAgent(agentId));

    socket.on('agent_updated', ({ id, ...changes }) => updateAgent(id, () => changes));

    socket.on('siren_triggered', ({ agentName, message }) => {
      toast(`🚨 Siren sent to ${agentName}: "${message}"`, { duration: 5000 });
    });

    // a field boy reported a task himself
    socket.on('self_task_reported', ({ agentName, task, priority, location }) => {
      const priorityEmoji = PRIORITY_EMOJI[priority] || '🔵';
      toast(`${priorityEmoji} ${agentName} reported a task: "${task}" — ${location || 'Field'}`, {
        duration: 8000,
        style: {
          background: priority === 'Urgent' ? '#7f1d1d' : priority === 'High' ? '#78350f' : '#1e3a5f',
          color: 'white',
          fontWeight: '700',
          border: `1px solid ${priority === 'Urgent' ? '#ef4444' : priority === 'High' ? '#f59e0b' : '#0ea5e9'}`,
        },
        icon: priorityEmoji,
      });
    });

    socket.on('task_completed', ({ agentId, agentName, completedTask }) => {
      toast.success(`✅ ${agentName} completed a task: "${completedTask}"`, { duration: 6000 });
      updateAgent(agentId, () => ({ taskStatus: 'Done' }));
    });

    // no ping for 5+ minutes; one alert per agent every 5 minutes
    socket.on('agent_offline_alert', ({ agentId, agentName, minutesSince }) => {
      const alertKey = `offline_alerted_${agentId}`;
      if (Date.now() - (window[alertKey] || 0) < OFFLINE_ALERT_PAUSE_MS) return;
      window[alertKey] = Date.now();
      toast(`⚠️ ${agentName} — no ping for ${minutesSince} min - please check`, {
        duration: 10000,
        style: { background: '#78350f', color: 'white', fontWeight: '700', border: '1px solid #f59e0b' },
        icon: '⚠️',
      });
    });

    return () => socket.disconnect();
  }, [fetchAgents, removeAgent, updateAgent]);

  // "5 mins ago" is worked out again while the page stays open
  useEffect(() => {
    const timer = setInterval(() => setClock((count) => count + 1), LAST_SEEN_REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  const shownAgents = agents.map((agent) => ({ ...agent, lastSeen: formatLastSeen(agent.lastSeenAt) }));
  const selectedAgent = shownAgents.find((agent) => agent.id === selectedAgentId) ?? null;

  const fetchReport = async () => {
    setReportLoading(true);
    setReportData(null);
    try {
      const answer = await fieldTrackingApi.dailyReport(reportDate);
      setReportData(answer.data);
    } catch (error) {
      toast.error('Could not load the report: ' + error.message);
    } finally {
      setReportLoading(false);
    }
  };

  // toast.promise shows the progress, the success and the server's refusal
  const sendWithToast = async (call, messages) => {
    try {
      await toast.promise(call(), { ...messages, error: (error) => error.message });
      return true;
    } catch {
      return false;
    }
  };

  const handleAssignTask = async () => {
    if (!newTask.title) { toast.error('Please enter a task title'); return; }
    const sent = await sendWithToast(
      () => fieldTrackingApi.assignTask({ agentId: selectedAgent.id, task: newTask.title, location: newTask.location, priority: newTask.priority }),
      { loading: `Assigning task to ${selectedAgent?.name}...`, success: 'Task assigned!' },
    );
    if (!sent) return;
    setOpenWindow(null);
    setNewTask(EMPTY_TASK);
  };

  const handleGlobalDispatch = async () => {
    if (!dispatchData.title || !dispatchData.agentId) { toast.error('Select agent and enter task'); return; }
    const sent = await sendWithToast(
      () => fieldTrackingApi.assignTask({ agentId: dispatchData.agentId, task: dispatchData.title, location: dispatchData.location, priority: dispatchData.priority }),
      { loading: 'Dispatching...', success: 'Task dispatched!' },
    );
    if (!sent) return;
    setOpenWindow(null);
    setDispatchData(EMPTY_DISPATCH);
  };

  const saveAgent = async (agent, save, messages) => {
    if (!agent.name.trim() || !agent.phone) { toast.error('Name and phone required'); return false; }
    const phone = mobileNumber(agent.phone);
    if (!phone) { toast.error('Enter a 10-digit mobile number'); return false; }
    setSavingAgent(true);
    const isSaved = await sendWithToast(() => save({ ...agent, phone }), messages);
    setSavingAgent(false);
    if (isSaved) setOpenWindow(null);
    return isSaved;
  };

  const handleAddAgent = async () => {
    const isSaved = await saveAgent(newAgentData, fieldTrackingApi.addAgent, { loading: 'Adding agent...', success: 'Agent added!' });
    if (isSaved) setNewAgentData(EMPTY_AGENT);
  };

  const startEditAgent = () => {
    const { id, name, role, phone, vehicleNumber } = selectedAgent;
    setEditedAgent({ id, name, role, phone: phone || '', vehicleNumber: vehicleNumber || '' });
    setOpenWindow('editAgent');
  };

  const handleEditAgent = () => saveAgent(editedAgent, async (agent) => {
    const { data } = await fieldTrackingApi.updateAgent(agent);
    updateAgent(agent.id, () => data);
  }, { loading: 'Saving...', success: 'Agent updated!' });

  const handleDeleteAgent = async () => {
    const { id, name } = selectedAgent;
    const isSure = await askConfirm({
      title: `Delete ${name}?`,
      message: 'The agent goes off this screen and the phone is logged out. The old route history stays in the database.',
      okLabel: 'Delete',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!isSure) return;
    const isDeleted = await sendWithToast(() => fieldTrackingApi.deleteAgent(id), { loading: 'Deleting...', success: `${name} deleted` });
    if (isDeleted) removeAgent(id);
  };

  const handlePingSiren = async () => {
    const sent = await sendWithToast(
      () => fieldTrackingApi.siren({ agentId: selectedAgent.id, message: sirenMessage }),
      { loading: `Pinging ${selectedAgent?.name}...`, success: `Emergency siren sent to ${selectedAgent?.name}!` },
    );
    if (sent) setOpenWindow(null);
  };

  const markTaskDone = async () => {
    const done = await sendWithToast(() => fieldTrackingApi.completeTask(selectedAgent.id), { loading: 'Marking done...', success: 'Task complete!' });
    if (done) updateAgent(selectedAgent.id, () => ({ taskStatus: 'Done' }));
  };

  return {
    agents: shownAgents, loading, selectedAgent, setSelectedAgentId, fetchAgents, openWindow, setOpenWindow,
    sirenMessage, setSirenMessage, newTask, setNewTask, dispatchData, setDispatchData, newAgentData, setNewAgentData, editedAgent, setEditedAgent, savingAgent,
    reportDate, setReportDate, reportData, reportLoading,
    fetchReport, handleAssignTask, handleGlobalDispatch, handleAddAgent, startEditAgent, handleEditAgent, handleDeleteAgent, handlePingSiren, markTaskDone,
  };
}

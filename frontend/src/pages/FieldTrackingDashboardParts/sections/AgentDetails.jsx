import { ArrowLeft, Battery, Briefcase, CheckCircle, Clock, Gauge, MapPin, Phone, Plus, ShieldAlert } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { cn } from '@/lib/utils';
import { batteryTextClass, hasOpenTask, hasTask } from '../agentStatus';
import FactTile from './FactTile';
import RouteTimeline from './RouteTimeline';
import StatusBadge from './StatusBadge';

function TaskCard({ agent, onAssignTask, onMarkDone }) {
  const isOpen = hasOpenTask(agent);
  return (
    <section className="tw:rounded-xl tw:border tw:border-border tw:bg-background tw:p-3">
      <div className="tw:flex tw:items-center tw:justify-between tw:gap-2">
        <h4 className="tw:m-0 tw:flex tw:items-center tw:gap-1.5 tw:text-[14px] tw:font-bold"><Briefcase className="tw:size-4 tw:text-primary" /> {isOpen || !hasTask(agent) ? 'Active task' : 'Last task'}</h4>
        {hasTask(agent) && <Badge variant={isOpen ? 'warning' : 'success'}>{isOpen ? 'Pending' : 'Done'}</Badge>}
      </div>
      <p className={cn('tw:m-0 tw:mt-1.5 tw:text-[13px] tw:break-words', isOpen ? 'tw:font-semibold tw:text-foreground' : 'tw:text-muted-foreground')}>
        {hasTask(agent) ? agent.task : 'No task yet.'}
      </p>
      {isOpen && agent.taskPlace && <p className="tw:m-0 tw:mt-1 tw:flex tw:items-center tw:gap-1 tw:text-entry tw:text-muted-foreground"><MapPin className="tw:size-3.5" /> {agent.taskPlace}</p>}
      <div className="tw:mt-2.5 tw:flex tw:flex-wrap tw:gap-2">
        {isOpen && <Button size="lg" variant="success" onClick={onMarkDone}><CheckCircle /> Mark Done</Button>}
        <Button size="lg" variant={isOpen ? 'outline' : 'default'} onClick={onAssignTask}><Plus /> Assign Task</Button>
      </div>
    </section>
  );
}

export default function AgentDetails({ agent, route, onBack, onAssignTask, onMarkDone, onSiren }) {
  return (
    <>
      <div className="tw:flex tw:items-start tw:gap-2 tw:border-b tw:border-border tw:p-3">
        <Button size="lg" variant="ghost" className="tw:px-2" aria-label="Back to all agents" title="Back to all agents" onClick={onBack}><ArrowLeft className="tw:size-4" /></Button>
        <div className="tw:min-w-0 tw:flex-1">
          <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
            <h3 className="tw:m-0 tw:text-[16px] tw:font-extrabold tw:text-foreground">{agent.name}</h3>
            <StatusBadge status={agent.status} />
            {agent.isStale && <Badge variant="warning">No ping</Badge>}
          </div>
          <div className="tw:mt-0.5 tw:text-entry tw:text-muted-foreground">{[agent.id, agent.role, agent.vehicleNumber].filter(Boolean).join(' · ')}</div>
        </div>
        <Button size="lg" variant="destructive" onClick={onSiren}><ShieldAlert /> Siren</Button>
      </div>

      <div className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col tw:gap-3 tw:overflow-y-auto tw:bg-page tw:p-3 tw:pb-16">
        <div className="tw:grid tw:grid-cols-2 tw:gap-2">
          <FactTile label="Last seen" icon={Clock} iconClass="tw:text-primary" value={agent.lastSeen} />
          <FactTile label="Speed" icon={Gauge} iconClass="tw:text-primary" value={agent.speed} />
          <FactTile label="Battery" icon={Battery} iconClass={batteryTextClass(agent.battery)} value={`${agent.battery}%`} />
          <FactTile label="Mobile" icon={Phone} iconClass="tw:text-success" value={agent.phone ? <a href={`tel:${agent.phone}`} className="tw:text-inherit">{agent.phone}</a> : '-'} />
        </div>
        <TaskCard agent={agent} onAssignTask={onAssignTask} onMarkDone={onMarkDone} />
        <RouteTimeline route={route} isOnDuty={agent.status !== 'Offline'} />
      </div>
    </>
  );
}

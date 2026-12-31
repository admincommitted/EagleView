import { ArrowLeft, Battery, Briefcase, CheckCircle, Clock, Gauge, MapPin, Pencil, Phone, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { cn } from '@/lib/utils';
import { batteryTextClass, hasOpenTask, hasTask } from '../agentStatus';
import Fact from './Fact';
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

export default function AgentDetails({ agent, route, onBack, onEdit, onDelete, onAssignTask, onMarkDone, onSiren }) {
  return (
    <>
      <div className="tw:flex tw:flex-wrap tw:items-start tw:gap-2 tw:border-b tw:border-border tw:p-3">
        <Button size="lg" variant="ghost" className="tw:px-2" aria-label="Back to all agents" title="Back to all agents" onClick={onBack}><ArrowLeft className="tw:size-4" /></Button>
        <div className="tw:min-w-[200px] tw:flex-1">
          <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
            <h3 className="tw:m-0 tw:text-[16px] tw:font-extrabold tw:text-foreground">{agent.name}</h3>
            <StatusBadge status={agent.status} />
          </div>
          <div className="tw:mt-0.5 tw:text-entry tw:text-muted-foreground">{[agent.id, agent.role, agent.vehicleNumber].filter(Boolean).join(' · ')}</div>
        </div>
        <div className="tw:flex tw:gap-2 tw:max-sm:w-full">
          <Button size="lg" variant="outline" aria-label="Edit agent" title="Edit agent" onClick={onEdit}><Pencil /> <span className="tw:sm:max-xl:hidden">Edit</span></Button>
          <Button size="lg" variant="outline" aria-label="Delete agent" title="Delete agent" onClick={onDelete}><Trash2 className="tw:text-destructive" /> <span className="tw:sm:max-xl:hidden">Delete</span></Button>
          <Button size="lg" variant="destructive" onClick={onSiren}><ShieldAlert /> Siren</Button>
        </div>
        <div className="tw:flex tw:w-full tw:flex-wrap tw:gap-x-4 tw:gap-y-1.5 tw:pt-1 tw:sm:pl-10">
          <Fact label="Last seen" icon={Clock} value={agent.lastSeen} />
          <Fact label="Speed" icon={Gauge} value={agent.speed} />
          <Fact label="Battery" icon={Battery} iconClass={batteryTextClass(agent.battery)} value={`${agent.battery}%`} />
          {agent.phone && <Fact icon={Phone} iconClass="tw:text-success" value={<a href={`tel:${agent.phone}`} title="Call" className="tw:text-inherit tw:no-underline tw:hover:underline">{agent.phone}</a>} />}
        </div>
      </div>

      <div className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col tw:gap-3 tw:overflow-y-auto tw:bg-page tw:p-3 tw:pb-16">
        <TaskCard agent={agent} onAssignTask={onAssignTask} onMarkDone={onMarkDone} />
        <RouteTimeline route={route} status={agent.status} />
      </div>
    </>
  );
}

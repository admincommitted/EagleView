import { useState } from 'react';
import { Battery, Briefcase, ChevronRight, Clock, Plus, Search, Users } from 'lucide-react';
import { Button, Input } from '@/components/ui';
import { cn } from '@/lib/utils';
import { batteryTextClass, hasOpenTask, NO_SIGNAL, OFFLINE } from '../agentStatus';
import StatusBadge from './StatusBadge';

const ALL = 'All';
const STATUS_FILTERS = [ALL, 'In Transit', 'Idle', NO_SIGNAL, OFFLINE];

function AgentRow({ agent, onSelect }) {
  return (
    <Button variant="outline" size="block" className="tw:gap-3 tw:rounded-xl tw:p-3" onClick={() => onSelect(agent.id)}>
      <span className="tw:flex tw:min-w-0 tw:flex-1 tw:flex-col tw:gap-1.5">
        <span className="tw:flex tw:items-center tw:justify-between tw:gap-2">
          <span className="tw:min-w-0">
            <span className="tw:block tw:truncate tw:text-[14px] tw:font-bold">{agent.name}</span>
            <span className="tw:block tw:text-[11px] tw:text-muted-foreground">{agent.role}</span>
          </span>
          <StatusBadge status={agent.status} />
        </span>
        <span className="tw:flex tw:items-center tw:gap-3 tw:text-entry tw:text-muted-foreground">
          <span className="tw:flex tw:min-w-0 tw:flex-1 tw:items-center tw:gap-1.5">
            <Briefcase className="tw:size-3.5" /> <span className="tw:truncate">{hasOpenTask(agent) ? agent.task : 'No active task'}</span>
          </span>
          <span className={cn('tw:flex tw:shrink-0 tw:items-center tw:gap-1', batteryTextClass(agent.battery))}><Battery className="tw:size-3.5" /> {agent.battery}%</span>
          <span className="tw:flex tw:shrink-0 tw:items-center tw:gap-1"><Clock className="tw:size-3.5" /> {agent.lastSeen}</span>
        </span>
      </span>
      <ChevronRight className="tw:size-4 tw:text-muted-foreground" />
    </Button>
  );
}

function AgentSkeleton() {
  return [0, 1, 2].map((row) => (
    <div key={row} className="tw:flex tw:animate-pulse tw:flex-col tw:gap-2.5 tw:rounded-xl tw:border tw:border-border tw:p-3">
      <div className="tw:h-3.5 tw:w-2/5 tw:rounded tw:bg-muted" />
      <div className="tw:h-2.5 tw:w-1/4 tw:rounded tw:bg-muted" />
      <div className="tw:h-2.5 tw:w-4/5 tw:rounded tw:bg-muted" />
    </div>
  ));
}

function NoAgents({ onAddAgent }) {
  return (
    <div className="tw:flex tw:flex-col tw:items-center tw:gap-2 tw:py-12 tw:text-center tw:text-muted-foreground">
      <Users className="tw:size-8" />
      <span className="tw:text-[13px] tw:font-bold">No field agents yet</span>
      <span className="tw:max-w-[300px] tw:text-entry tw:normal-case">Add an agent here, or let the field boy sign in to the EagleView Field app with his mobile number and the office code.</span>
      <Button size="lg" variant="default" className="tw:mt-2" onClick={onAddAgent}><Plus /> Add Agent</Button>
    </div>
  );
}

export default function AgentList({ loading, agents, onSelect, onAddAgent }) {
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState(ALL);
  const query = searchText.trim().toLowerCase();
  const countOf = (status) => (status === ALL ? agents.length : agents.filter((agent) => agent.status === status).length);
  const shownAgents = agents.filter((agent) =>
    (statusFilter === ALL || agent.status === statusFilter) && `${agent.name} ${agent.role}`.toLowerCase().includes(query));

  return (
    <>
      <div className="tw:flex tw:flex-col tw:gap-3 tw:border-b tw:border-border tw:p-3">
        <Input data-allow-text aria-label="Search agents" leftIcon={Search} className="tw:h-9 tw:rounded-lg tw:text-[13px]" placeholder="Search by name or role..." value={searchText} onChange={(event) => setSearchText(event.target.value)} />
        <div className="tw:flex tw:flex-wrap tw:gap-2">
          {STATUS_FILTERS.map((status) => (
            <Button key={status} size="lg" variant={statusFilter === status ? 'default' : 'outline'} aria-pressed={statusFilter === status} className="tw:rounded-full tw:px-3" onClick={() => setStatusFilter(status)}>
              {status} <b>{loading ? '-' : countOf(status)}</b>
            </Button>
          ))}
        </div>
      </div>
      <div className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col tw:gap-2 tw:overflow-y-auto tw:p-3">
        {loading && <AgentSkeleton />}
        {!loading && agents.length === 0 && <NoAgents onAddAgent={onAddAgent} />}
        {!loading && agents.length > 0 && shownAgents.length === 0 && <p className="tw:m-0 tw:py-10 tw:text-center tw:text-[13px] tw:text-muted-foreground">No agent matches.</p>}
        {!loading && shownAgents.map((agent) => <AgentRow key={agent.id} agent={agent} onSelect={onSelect} />)}
      </div>
    </>
  );
}

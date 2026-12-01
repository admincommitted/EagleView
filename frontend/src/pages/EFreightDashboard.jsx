import { useNavigate } from 'react-router-dom';
import { BookmarkPlus, FileBadge, FileText, LayoutDashboard, Navigation, Package, PackageSearch, PlaneTakeoff } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Page, PageHeader } from '@/components/ui';

const WORKSPACE_LINKS = [
  { title: 'Dashboard', subtitle: 'Overview', icon: LayoutDashboard, colour: '#3b82f6', path: '/e-freight' },
  { title: 'E-AWB', subtitle: 'Air Waybill', icon: PlaneTakeoff, colour: '#0284c7', path: '/e-freight/create-awb' },
  { title: 'MAWB', subtitle: 'Master AWB', icon: FileBadge, colour: '#8b5cf6', path: '/freight/create-mawb' },
  { title: 'HAWB', subtitle: 'House AWB', icon: FileText, colour: '#10b981', path: '/freight/create-hawb' },
  { title: 'Booking', subtitle: 'Flight Booking', icon: BookmarkPlus, colour: '#f59e0b' },
  { title: 'Track', subtitle: 'Live Tracking', icon: Navigation, colour: '#ef4444', path: '/freight/track-shipments' },
];

function WorkspaceLink({ link, onOpen }) {
  const Icon = link.icon;
  return (
    <Button
      onClick={onOpen}
      style={{ '--link-colour': link.colour }}
      className="tw:h-auto tw:min-w-[130px] tw:flex-1 tw:justify-start tw:gap-2 tw:rounded-lg tw:border-input tw:bg-linear-to-b tw:from-white tw:to-page tw:px-3 tw:py-2 tw:transition-all tw:hover:border-(--link-colour) tw:sm:flex-none"
    >
      <Icon className="tw:size-[18px] tw:text-(--link-colour)" />
      <span className="tw:flex tw:flex-col tw:items-start">
        <span className="tw:text-xs tw:font-bold tw:text-foreground">{link.title}</span>
        <span className="tw:text-[10px] tw:font-normal tw:text-muted-foreground">{link.subtitle}</span>
      </span>
    </Button>
  );
}

export default function EFreightDashboard() {
  const navigate = useNavigate();
  const open = (link) => (link.path ? navigate(link.path) : toast('Booking module coming soon!'));

  return (
    <Page className="tw:min-h-full">
      <PageHeader
        icon={Package}
        title="E-Freight Workspace"
        subtitle="Manage Electronic Waybills"
        actions={WORKSPACE_LINKS.map((link) => <WorkspaceLink key={link.title} link={link} onOpen={() => open(link)} />)}
      />

      <div className="tw:flex tw:flex-1 tw:items-center tw:justify-center tw:rounded-lg tw:border tw:border-dashed tw:border-input tw:bg-card tw:p-4 tw:text-muted-foreground/70">
        <div className="tw:text-center">
          <PackageSearch className="tw:mx-auto tw:mb-4 tw:size-12 tw:text-muted-foreground/40" />
          <p>E-Freight Dashboard Content / Tables will appear here.</p>
        </div>
      </div>
    </Page>
  );
}

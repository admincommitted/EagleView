// Page heading of the open master with its search box and Create New
import { Plus, Search } from 'lucide-react';
import { Button, Input, PageHeader } from '@/components/ui';
import { chartTabOf } from '../chartTabs';

export default function ManageYourAccountingSection({ chart }) {
  const { activeTab, handleCreateNew, searchQuery, setSearchQuery, showForm } = chart;
  const tab = chartTabOf(activeTab);
  return (
    <PageHeader
      icon={tab.icon}
      title={tab.label}
      subtitle="Manage your accounting masters and hierarchies."
      actions={!showForm && (
        <>
          <Input
            leftIcon={Search}
            data-allow-text=""
            placeholder={`Search ${activeTab}...`}
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            className="tw:text-[13px] tw:sm:w-[280px]"
          />
          <Button variant="default" onClick={handleCreateNew}><Plus /> Create New</Button>
        </>
      )}
    />
  );
}

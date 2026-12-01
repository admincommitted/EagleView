import { Download, FileText, Plane, Save, Search } from 'lucide-react';
import { Button, FileButton, Input, PageHeader, TabsList, TabsTrigger } from '@/components/ui';
import { TACT_TABS } from '../tactTabs';

export default function TactAndIataSection({ ctx }) {
  const { downloadCsv, uploadCsv, reloadFromSql, search, setSearch } = ctx;
  return (
    <>
      <PageHeader
        icon={Plane}
        title="TACT & IATA Compliance Masters"
        subtitle="Manage Country Rules, Carrier Embargoes, DGR, and Surcharges"
        actions={(
          <>
            <Button variant="warning" onClick={downloadCsv}><Download /> Download Data</Button>
            <FileButton variant="success" accept=".csv" onFiles={uploadCsv}><FileText /> BULK UPLOAD CSV</FileButton>
            <Button variant="default" onClick={reloadFromSql}><Save /> Reload from SQL</Button>
          </>
        )}
      />

      <div className="tw:flex tw:flex-col tw:gap-3 tw:border-b tw:border-border tw:pb-3 tw:lg:flex-row tw:lg:items-end tw:lg:justify-between">
        <TabsList className="tw:h-auto tw:flex-wrap tw:border-b-0">
          {TACT_TABS.map(({ id, label, icon: Icon }) => (
            <TabsTrigger key={id} value={id}><Icon /> {label}</TabsTrigger>
          ))}
        </TabsList>
        <Input leftIcon={Search} placeholder="Search records..." data-allow-text="" value={search}
          onChange={(event) => setSearch(event.target.value)} className="tw:h-8 tw:rounded-full tw:lg:w-[250px]" />
      </div>
    </>
  );
}

import useExportHeaderTab from './ExportHeaderTabParts/useExportHeaderTab';
import { cn } from '@/lib/utils';
import { FieldGrid, partSpan } from '@/components/ui';
import ShipmentModeSection from './ExportHeaderTabParts/sections/ShipmentModeSection';
import ExporterDetailsSection from './ExportHeaderTabParts/sections/ExporterDetailsSection';
import SubAgentSection from './ExportHeaderTabParts/sections/SubAgentSection';
import ConsigneeDetailsSection from './ExportHeaderTabParts/sections/ConsigneeDetailsSection';
import PortDetailsSection from './ExportHeaderTabParts/sections/PortDetailsSection';
import OtherDetailsSection from './ExportHeaderTabParts/sections/OtherDetailsSection';
import Sb2DetailsSection from './ExportHeaderTabParts/sections/Sb2DetailsSection';
import HeaderActionsSection from './ExportHeaderTabParts/sections/HeaderActionsSection';
import PackingDetailsSection from './ExportHeaderTabParts/sections/PackingDetailsSection';
import EtpMasterDetailsSection from './ExportHeaderTabParts/sections/EtpMasterDetailsSection';

const SECTIONS_AFTER_PARTIES = [
  PortDetailsSection, OtherDetailsSection, Sb2DetailsSection, HeaderActionsSection, PackingDetailsSection, EtpMasterDetailsSection,
];

// the exporter on 3 of the 5 columns, the consignee and sub-agent on the other 2: every box keeps the width of one column
// (on a tablet each part takes a full line)

function PartiesSections({ ctx }) {
  return (
    <FieldGrid>
      <div className={partSpan(3)}>
        <ExporterDetailsSection ctx={ctx} />
      </div>
      <div className={cn(partSpan(2), 'tw:flex tw:flex-col tw:gap-1')}>
        <ConsigneeDetailsSection ctx={ctx} />
        <SubAgentSection ctx={ctx} />
      </div>
    </FieldGrid>
  );
}

export default function ExportHeaderTab() {
  const ctx = useExportHeaderTab();
  return (
    <div className="tw:flex tw:h-full tw:flex-col tw:gap-1 tw:overflow-y-auto tw:pr-2 tw:normal-case">
      <ShipmentModeSection ctx={ctx} />
      <PartiesSections ctx={ctx} />
      {SECTIONS_AFTER_PARTIES.map((SectionComponent, position) => <SectionComponent key={position} ctx={ctx} />)}
    </div>
  );
}

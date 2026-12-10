import useExportHeaderTab from './ExportHeaderTabParts/useExportHeaderTab';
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

// 50/50 split: Exporter on the left half, Consignee + SubAgent on the right half
function PartiesSections({ ctx }) {
  return (
    <div className="tw:grid tw:grid-cols-1 tw:items-start tw:gap-x-2 tw:gap-y-1.5 tw:lg:grid-cols-2">
      <div className="tw:min-w-0">
        <ExporterDetailsSection ctx={ctx} />
      </div>
      <div className="tw:flex tw:min-w-0 tw:flex-col tw:gap-1">
        <ConsigneeDetailsSection ctx={ctx} />
        <SubAgentSection ctx={ctx} />
      </div>
    </div>
  );
}

export default function ExportHeaderTab() {
  const ctx = useExportHeaderTab();
  return (
    <div className="tw:flex tw:h-full tw:flex-col tw:gap-2.5 tw:overflow-y-auto tw:pr-2 tw:normal-case">
      <ShipmentModeSection ctx={ctx} />
      <PartiesSections ctx={ctx} />
      {SECTIONS_AFTER_PARTIES.map((SectionComponent, position) => <SectionComponent key={position} ctx={ctx} />)}
    </div>
  );
}

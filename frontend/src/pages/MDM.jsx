import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Activity, Anchor, Briefcase, Building2, Calculator, Coins, Container, Copy, Database, FileBadge, FileText, FileUp, Globe, KeyRound, List, ListChecks, Plane, Receipt, Scale, Ship, Table2, Tag, Ticket, Truck, UserCog, Users, Warehouse,
} from 'lucide-react';
import { Page, PageHeader } from '@/components/ui';
import CountryMasterForm from '../components/MDMForms/CountryMasterForm';
import PortMasterForm from '../components/MDMForms/PortMasterForm';
import CurrencyMasterForm from '../components/MDMForms/CurrencyMasterForm';
import DutyNotifMasterForm from '../components/MDMForms/DutyNotifMasterForm';
import TransporterMasterForm from '../components/MDMForms/TransporterMasterForm';
import VesselMasterForm from '../components/MDMForms/VesselMasterForm';
import WarehouseMasterForm from '../components/MDMForms/WarehouseMasterForm';
import ItemTemplateMasterForm from '../components/MDMForms/ItemTemplateMasterForm';
import PartyMasterForm from '../components/MDMForms/PartyMasterForm';
import AirwayBillChargesMaster from '../components/MDMForms/AirwayBillChargesMaster';
import RspMasterForm from '../components/MDMForms/RspMasterForm';
import DutyListsMasterForm from '../components/MDMForms/DutyListsMasterForm';
import UqcMasterForm from '../components/MDMForms/UqcMasterForm';
import BondMasterForm from '../components/MDMForms/BondMasterForm';
import ShippingLineMasterForm from '../components/MDMForms/ShippingLineMasterForm';
import IcaffePartyDirectoryForm from '../components/MDMForms/IcaffePartyDirectoryForm';
import AirlineMasterForm from '../components/MDMForms/AirlineMasterForm';
import LicenseMasterForm from '../components/MDMForms/LicenseMasterForm';
import DrawbackMasterForm from '../components/MDMForms/DrawbackMasterForm';
import RodtepMasterForm from '../components/MDMForms/RodtepMasterForm';
import RosctlMasterForm from '../components/MDMForms/RosctlMasterForm';
import ExportPolicyMasterForm from '../components/MDMForms/ExportPolicyMasterForm';
import SchemeCodeMasterForm from '../components/MDMForms/SchemeCodeMasterForm';
import HsnRitcMasterForm from '../components/MDMForms/HsnRitcMasterForm';
import AirwayBillStockForm from '../components/MDMForms/AirwayBillStockForm';
import IataAgentMasterForm from '../components/MDMForms/IataAgentMasterForm';
import SphMasterForm from '../components/MDMForms/SphMasterForm';
import ESanchitMasterForm from '../components/MDMForms/ESanchitMasterForm';
import StatusMasterForm from '../components/MDMForms/StatusMasterForm';
import UserManagementForm from '../components/MDMForms/UserManagementForm';
import DepartmentMasterForm from '../components/MDMForms/DepartmentMasterForm';
import TactMasterForm from '../components/MDMForms/TactMasterForm';
import PenaltyRulesMasterForm from '../components/MDMForms/PenaltyRulesMasterForm';
import IcegateCredentialsNotice from './MastersParts/IcegateCredentialsNotice';

// each master: its form and the page heading the hub shows above it (the menu's name for it).
// ownHeader - the form draws its own PageHeader because it has page buttons of its own
const MASTER_FORMS = {
  'tact-compliance': { Form: TactMasterForm, ownHeader: true },
  'penalty-rules': { Form: PenaltyRulesMasterForm, ownHeader: true },
  party: { Form: PartyMasterForm, title: 'Unified Party Master', icon: Users },
  department: { Form: DepartmentMasterForm, title: 'Department Master', icon: Building2 },
  users: { Form: UserManagementForm, title: 'User Management', icon: UserCog },
  country: { Form: CountryMasterForm, title: 'Country Master', icon: Globe },
  port: { Form: PortMasterForm, title: 'Unified Port & CHA Master', icon: Anchor },
  currency: { Form: CurrencyMasterForm, title: 'Currency & Exchange Rates', icon: Coins },
  uqc: { Form: UqcMasterForm, title: 'UQC (Unit of Measurement)', icon: Scale },
  'hsn-ritc': { Form: HsnRitcMasterForm, title: 'Unified HSN / Tariff Master', icon: Table2 },
  bond: { Form: BondMasterForm, title: 'BE Bond Code Master (Import)', icon: Briefcase },
  license: { Form: LicenseMasterForm, title: 'Importer License Master (Import)', icon: FileBadge },
  rsp: { Form: RspMasterForm, title: 'RSP & Abatement Master (Import)', icon: Calculator },
  'duty-lists': { Form: DutyListsMasterForm, title: 'Customs Duty Lists (ADD / CVD / Cess / Tariff Value)', icon: List },
  duty: { Form: DutyNotifMasterForm, title: 'Exemption Notifications (Import)', icon: FileText },
  drawback: { Form: DrawbackMasterForm, title: 'Drawback Schedule (Export)', icon: Activity },
  rodtep: { Form: RodtepMasterForm, title: 'RoDTEP Schedule (Export)', icon: Activity },
  rosctl: { Form: RosctlMasterForm, title: 'RoSCTL Schedule (Export)', icon: Activity },
  'export-policy': { Form: ExportPolicyMasterForm, title: 'Export Tariff & Policy', icon: Activity },
  schemecodes: { Form: SchemeCodeMasterForm, title: 'Export Scheme Codes', icon: Tag },
  transporter: { Form: TransporterMasterForm, title: 'Transporter Master', icon: Truck },
  vessel: { Form: VesselMasterForm, title: 'Vessel / Flight Master', icon: Ship },
  'shipping-line': { Form: ShippingLineMasterForm, title: 'Shipping Line Master (Sea)', icon: Container },
  'icaffe-parties': { Form: IcaffePartyDirectoryForm, title: 'iCAFFE Party Directory', icon: Database },
  airline: { Form: AirlineMasterForm, title: 'Airline Master', icon: Plane },
  'airway-bill-stock': { Form: AirwayBillStockForm, title: 'AirWayBill Stock', icon: Ticket },
  awbcharges: { Form: AirwayBillChargesMaster, title: 'Airway Bill Charges Master', icon: Receipt },
  'sph-master': { Form: SphMasterForm, title: 'SPH Codes Master', icon: Tag },
  'status-master': { Form: StatusMasterForm, title: 'Status Master', icon: ListChecks },
  'iata-agent': { Form: IataAgentMasterForm, title: 'IATA Agent Master', icon: Building2 },
  warehouse: { Form: WarehouseMasterForm, title: 'Warehouse Master', icon: Warehouse },
  'item-template': { Form: ItemTemplateMasterForm, title: 'JSON Item Templates', icon: Copy },
  icegate: { Form: IcegateCredentialsNotice, title: 'ICEGATE Credentials', icon: KeyRound },
  esanchit: { Form: ESanchitMasterForm, title: 'e-Sanchit Document Codes', icon: FileUp },
};

const HUB_SEGMENTS = ['master', 'mdm'];

const lastSegment = (pathname) => pathname.split('/').pop();

export default function MDM() {
  const { pathname } = useLocation();
  const [activeTab, setActiveTab] = useState(() => {
    const segment = lastSegment(pathname) || 'party';
    return HUB_SEGMENTS.includes(segment) ? 'party' : segment;
  });

  useEffect(() => {
    const segment = lastSegment(pathname);
    if (segment && !HUB_SEGMENTS.includes(segment)) setActiveTab(segment);
  }, [pathname]);

  const { Form: ActiveForm, title, icon, ownHeader } = MASTER_FORMS[activeTab] || MASTER_FORMS.party;

  return (
    // master-screens: their field grids show at most 4 boxes per line (styles/tailwind.css)
    <Page className="master-screens tw:w-full tw:lg:h-[calc(100vh-120px)] tw:lg:overflow-hidden">
      {!ownHeader && <PageHeader icon={icon} title={title} />}
      <div className="tw:min-h-0 tw:flex-1 tw:lg:overflow-y-auto">
        <ActiveForm />
      </div>
    </Page>
  );
}

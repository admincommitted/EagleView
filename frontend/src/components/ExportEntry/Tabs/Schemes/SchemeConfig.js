import DrawbackTab from './DrawbackTab';
import LicenseTab from './LicenseTab';
import RodtepTab from './RodtepTab';
import RosctlTab from './RosctlTab';
import Ar4Tab from './Ar4Tab';
import MoowrTab from './MoowrTab';
import EouTab from './EouTab';
import JobWorkTab from './JobWorkTab';
import StrTab from './StrTab';
import { claimsStr, eouRowsFor, isEouRowTyped, isJobWorkRowTyped, jobWorkRowsFor } from '../../../../utils/exportSchemeParts';
import { isDbkItem, isLicenceItem, isRodtepItem, isRosctlItem, schemeCodeOf } from './schemeUtils';

// iCAFFE shows EOU Detail and Job Work only for a job that has them (its scheme list of the job), not for every job:
// EOU for the EOU / EPZ / SEZ schemes (21, 49 Drawback and EOU), Job Work for the jobbing schemes (20 JBG, 47, 52, 73);
// a job that already has rows typed (or read from the Excel) keeps its tab, so nothing typed is hidden
const EOU_SCHEMES = ['21', '49'];
const JOB_WORK_SCHEMES = ['20', '47', '52', '73'];
const hasScheme = (items, codes) => (items || []).some((item) => codes.includes(schemeCodeOf(item)));
const hasEouRows = (exportData) => eouRowsFor(exportData && exportData.eouRows, []).some(isEouRowTyped);
const hasJobWorkRows = (exportData) => jobWorkRowsFor(exportData && exportData.jobWorkRows, []).some(isJobWorkRowTyped);

// Sub-tabs of Scheme and when each one shows. Scheme 60 (Drawback + RoSCTL) shows Dbk and RoSCTL; RoDTEP also shows
// for items whose SW info has DTY / RDT (set on the Items tab).
export const SCHEME_CONFIG = [
  { key: 'dbk', label: 'Dbk', component: DrawbackTab, condition: (items) => (items || []).some(isDbkItem) },
  { key: 'rosctl', label: 'RoSCTL', component: RosctlTab, condition: (items) => (items || []).some(isRosctlItem) },
  { key: 'rodtep', label: 'RoDTEP', component: RodtepTab, condition: (items) => (items || []).some(isRodtepItem) },
  { key: 'license', label: 'License', component: LicenseTab, condition: (items) => (items || []).some(isLicenceItem) },
  { key: 'ar4', label: 'AR4', component: Ar4Tab, condition: (items) => (items || []).some((item) => String(item.ar4 || '').toUpperCase() === 'Y') },
  { key: 'str', label: 'STR', component: StrTab, condition: (items) => (items || []).some(claimsStr) },
  { key: 'moowr', label: 'MOOWR Details', component: MoowrTab, condition: (items, exportData) => !!exportData && exportData.autoField_31 === 'Yes' },
  { key: 'eou', label: 'EOU', component: EouTab, condition: (items, exportData) => hasScheme(items, EOU_SCHEMES) || hasEouRows(exportData) },
  { key: 'jobwork', label: 'Job Work', component: JobWorkTab, condition: (items, exportData) => hasScheme(items, JOB_WORK_SCHEMES) || hasJobWorkRows(exportData) },
];

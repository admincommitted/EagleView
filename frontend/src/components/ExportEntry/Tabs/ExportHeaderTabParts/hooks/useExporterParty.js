import { useEffect } from 'react';
import toast from 'react-hot-toast';
import { useExportContext } from '../../../ExportContext';
import { addressInTwoLines, addressLostMessage, onlyAdCode } from '@/utils/partyBranch';
import { gstnFieldsOf, normalized, partyClass, partyMerc } from './partyCodes';

// the two address lines hold 35 characters each on the Shipping Bill: a longer one is written over both lines
const branchAddress = (branch) => {
  const lines = addressInTwoLines(branch.address1, branch.address2);
  return {
    shipperAddress1: lines.address1,
    shipperAddress2: lines.address2,
    shipperCity: branch.city || '',
    shipperState: branch.state || '',
    shipperPin: branch.pinCode || '',
    shipperDistrictCode: branch.districtCode || '',
  };
};

const tellAddressLost = (branch) => {
  const message = addressLostMessage(addressInTwoLines(branch.address1, branch.address2).lost);
  if (message) toast(message, { icon: '⚠️', duration: 12000 });
};

// the exporter of the job in the party master: by id, else by IEC, else by name (jobs read from a file / Excel or
// typed by hand have no shipperId)
function findShipper(parties, exportData) {
  return parties.find((party) => party.id === parseInt(exportData.shipperId, 10))
    || (exportData.shipperIec ? parties.find((party) => party.isShipper !== false && normalized(party.taxId) === normalized(exportData.shipperIec)) : null)
    || (exportData.shipperName ? parties.find((party) => party.isShipper && normalized(party.name) === normalized(exportData.shipperName)) : null);
}

function branchOfJob(branches, exportData, force) {
  const gstin = normalized(exportData.shipperGstin);
  return branches.find((branch) => String(branch.branchSrNo) === String(exportData.shipperBranchSrNo))
    || (gstin ? branches.find((branch) => normalized(branch.gstin || branch.regNo) === gstin) : null)
    || (branches.length === 1 ? branches[0] : null)
    || (force ? branches[0] : null);
}

function partyValues(previous, party, branch, force) {
  const next = { ...previous, shipperId: party.id };
  const put = (key, value) => { if (value !== undefined && value !== null && value !== '' && (force || !previous[key])) next[key] = value; };
  put('mercManuf', partyMerc(party.mercManuf));
  put('shipperClass', partyClass(party.classType));
  put('shipperIec', party.taxId);
  if (branch) {
    put('shipperBranchSrNo', branch.branchSrNo);
    if (force || !previous.shipperAddress1) Object.assign(next, branchAddress(branch));
    // on opening a job only the branch's own number is filled in; the button also takes the PAN of a branch without one
    const gstn = gstnFieldsOf(branch, force ? party : null);
    if (gstn.shipperGstin && (force || !previous.shipperGstin)) Object.assign(next, gstn);
  }
  put('adCode', onlyAdCode(party.adCodes));
  put('autoField_12', party.panNumber);
  put('panNo', party.panNumber);
  return next;
}

export default function useExporterParty(parties) {
  const { exportData, setExportData } = useExportContext();
  const selectedShipper = findShipper(parties, exportData);
  const shipperBranches = selectedShipper?.branches || [];
  const shipperAdCodes = selectedShipper?.adCodes || [];

  const selectShipperBranch = (branchSrNo) => {
    const branch = shipperBranches.find((row) => String(row.branchSrNo) === String(branchSrNo));
    if (branch) tellAddressLost(branch);
    setExportData((prev) => (branch
      ? { ...prev, shipperBranchSrNo: branchSrNo, ...branchAddress(branch), ...gstnFieldsOf(branch, selectedShipper) }
      : { ...prev, shipperBranchSrNo: branchSrNo }));
  };

  // On opening a job only empty boxes are filled; "Party Master" (force) takes everything again from the master.
  const fromParty = (force) => {
    const party = selectedShipper;
    if (!party) { if (force) toast.error('Exporter not found in the Party Master (check the name / IEC)'); return; }
    const branch = branchOfJob(party.branches || [], exportData, force);
    setExportData((prev) => partyValues(prev, party, branch, force));
    if (!force) return;
    if (branch) tellAddressLost(branch);
    toast.success(`Exporter details taken from the Party Master${branch ? ` (branch ${branch.branchSrNo})` : ''}`);
    if (party.classType && !partyClass(party.classType)) toast(`Class "${party.classType}" in the Party Master has no ICEGATE code - choose the class on screen`, { icon: 'ℹ️' });
  };

  const selectedShipperId = selectedShipper?.id;
  useEffect(() => {
    if (selectedShipperId) fromParty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fills the empty boxes once per exporter / opened job
  }, [selectedShipperId, exportData.id]);

  return { selectedShipper, shipperBranches, shipperAdCodes, selectShipperBranch, fromParty };
}

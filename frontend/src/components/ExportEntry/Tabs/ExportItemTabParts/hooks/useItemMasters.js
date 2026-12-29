import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { errorMessage } from '@/services/axiosInstance';
import { getMaster } from '@/utils/masterCache';
import { exportEntryApi } from '../../../exportEntryApi';

const arrayOnly = (data) => (Array.isArray(data) ? data : null);
const arrayOrData = (data) => (Array.isArray(data) ? data : data?.data);

async function loadList(read, setList, what, rowsOf = arrayOnly) {
  try {
    const rows = rowsOf(await read());
    if (rows) setList(rows);
  } catch (error) {
    console.error(`Error fetching ${what}:`, error);
  }
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The state list serves the Source State box and the SW Info window. One failed read (the server restarting, the
// network dropping for a moment) left both empty until the page was loaded again, without a word. It is now read
// again a few times, and if it still does not come the screen says so, with the reason.
async function loadStates(setStates, tries = 3) {
  let reason = '';
  for (let attempt = 1; attempt <= tries; attempt += 1) {
    try {
      const answer = await getMaster('/masters/states');
      if (Array.isArray(answer) && answer.length) {
        setStates(answer);
        return;
      }
      reason = answer?.error || answer?.message || 'the server gave no states';
    } catch (error) {
      reason = errorMessage(error);
    }
    if (attempt < tries) await wait(2000 * attempt);
  }
  console.error('Error fetching states:', reason);
  toast.error(`The state list could not be read (${reason}). Press Ctrl+F5 to load the page again.`, { id: 'state-list', duration: 10000 });
}

// masters of the Items tab (tariff lines are not loaded here: they are asked for when needed, see tariffLines.js);
// the ICEGATE profile marked default (else the first) is the one documents are signed for
export default function useItemMasters() {
  const [states, setStates] = useState([]);
  const [drawbacksMaster, setDrawbacksMaster] = useState([]);
  const [rodtepsMaster, setRodtepsMaster] = useState([]);
  const [exportPoliciesMaster, setExportPoliciesMaster] = useState([]);
  const [esanchitMasters, setEsanchitMasters] = useState([]);
  const [schemesList, setSchemesList] = useState([]);
  const [unitsMaster, setUnitsMaster] = useState([]);
  const [icegateProfiles, setIcegateProfiles] = useState([]);
  const [defaultIcegateId, setDefaultIcegateId] = useState('');
  const [selectedIcegateProfile, setSelectedIcegateProfile] = useState('');

  useEffect(() => {
    loadStates(setStates);
    loadList(() => getMaster('/masters/schemecodes'), setSchemesList, 'scheme codes', arrayOrData);
    loadList(() => getMaster('/masters/uqcs'), setUnitsMaster, 'units', arrayOrData);
    loadList(exportEntryApi.itemDrawbacks, setDrawbacksMaster, 'drawbacks');
    loadList(exportEntryApi.itemRodteps, setRodtepsMaster, 'RoDTEP rates');
    loadList(exportEntryApi.itemExportPolicies, setExportPoliciesMaster, 'export policies');
    loadList(exportEntryApi.itemEsanchitMasters, setEsanchitMasters, 'esanchits');

    const loadIcegateProfiles = async () => {
      try {
        const answer = await exportEntryApi.itemIcegateProfiles();
        if (!answer.success || !answer.data) return;
        setIcegateProfiles(answer.data);
        const defaultProfile = answer.data.find((profile) => profile.isDefault) || answer.data[0];
        if (!defaultProfile) return;
        setSelectedIcegateProfile(defaultProfile.id);
        setDefaultIcegateId(defaultProfile.loginId);
      } catch (error) {
        console.error('Error fetching icegate profiles:', error);
      }
    };
    loadIcegateProfiles();
  }, []);

  return {
    states, drawbacksMaster, rodtepsMaster, exportPoliciesMaster, esanchitMasters, schemesList, unitsMaster,
    icegateProfiles, defaultIcegateId, selectedIcegateProfile, setSelectedIcegateProfile,
  };
}

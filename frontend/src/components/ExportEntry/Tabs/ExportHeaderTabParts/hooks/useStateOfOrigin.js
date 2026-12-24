import { useEffect, useRef } from 'react';
import { stateOfExporter, withStateOfOrigin } from '@/utils/partyBranch';
import { useExportContext } from '../../../ExportContext';

// Keeps the state of origin of the goods with the exporter's state (the rule is in withStateOfOrigin).
export default function useStateOfOrigin(states) {
  const { exportData, setExportData } = useExportContext();
  const state = stateOfExporter(states, exportData.shipperState, exportData.shipperGstin);
  const jobId = exportData.id;
  const taxCode = state?.taxCode;
  const stateName = state?.stateName;
  const lastSeen = useRef({ jobId: undefined, taxCode: undefined });

  useEffect(() => {
    // another job came on the screen: its state of origin has nothing to do with the exporter shown before
    const lastTaxCode = lastSeen.current.jobId === jobId ? lastSeen.current.taxCode : undefined;
    lastSeen.current = { jobId, taxCode };
    setExportData((prev) => withStateOfOrigin(prev, lastTaxCode, { taxCode, stateName }));
  }, [jobId, taxCode, stateName, setExportData]);
}

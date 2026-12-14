import { useEffect, useState } from 'react';
import { loadUnitCodes } from '../../../../utils/unitCodes';

const NOT_READ_YET = new Set();

// The unit codes of the UQC master for the Scheme sub-tabs. Empty until the master is read (and when it cannot be):
// a check then uses its plain rule.
export default function useUnitCodes() {
  const [unitCodes, setUnitCodes] = useState(NOT_READ_YET);
  useEffect(() => {
    let isCurrent = true;
    loadUnitCodes().then((codes) => { if (isCurrent) setUnitCodes(codes); });
    return () => { isCurrent = false; };
  }, []);
  return unitCodes;
}

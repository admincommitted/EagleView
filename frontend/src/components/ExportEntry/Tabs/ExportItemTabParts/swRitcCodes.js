// The long code lists of the rows some RITCs carry (utils/swInfoRitcRows.js): the Ayurvedic, Unani, Siddha and
// homoeopathic formulations of the eight Ayush medicine RITCs and the botanical names of the medicinal plants, as
// iCAFFE lists them (read on 25-Dec-2026, kept in swRitcCodeLists.json). Some 5,300 lines, so the file is fetched only
// when a SW Info window opens on an item of such a RITC.
import { useEffect, useMemo, useState } from 'react';
import { hasLongCodeList, ritcCodesFrom } from '@/utils/swInfoRitcRows';

let asked = null;
const listsFile = () => {
  if (!asked) asked = import('./swRitcCodeLists.json').then((file) => file.default || file);
  return asked;
};

/** [[code, name]] for the row of this RITC: [] for any other RITC, and until the file has arrived. */
export function useRitcCodes(ritc) {
  const wanted = hasLongCodeList(ritc);
  const [file, setFile] = useState(null);
  useEffect(() => {
    if (!wanted || file) return undefined;
    let isCurrent = true;
    listsFile().then((loaded) => { if (isCurrent) setFile(loaded); }).catch(() => { asked = null; });
    return () => { isCurrent = false; };
  }, [wanted, file]);
  return useMemo(() => (wanted ? ritcCodesFrom(file, ritc) : []), [wanted, file, ritc]);
}

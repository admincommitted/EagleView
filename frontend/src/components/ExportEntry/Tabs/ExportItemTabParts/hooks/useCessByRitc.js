import { useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { cessFlagForRitc } from '@/utils/exportCessRitcs';

const digitsOf = (value) => String(value || '').replace(/\D/g, '');

/**
 * Cess [Y/N] of a new item follows its RITC, as in iCAFFE: Y when the RITC is in the cess list, N when it is not,
 * each time a complete RITC is typed or picked. An item opened from the list keeps the flag it was saved with,
 * whatever is done to its RITC - iCAFFE leaves those alone too. A flag that arrives together with the RITC (an item
 * template) is left as it came.
 */
export default function useCessByRitc({ formData, setFormData, selectedRowId }) {
  const last = useRef({ row: undefined, ritc: undefined, cess: undefined });
  useEffect(() => {
    const ritc = digitsOf(formData.ritc);
    const before = last.current;
    last.current = { row: selectedRowId, ritc, cess: formData.cess };
    if (selectedRowId != null) return;
    if (before.ritc === undefined || before.row !== selectedRowId || before.ritc === ritc) return;
    if (before.cess !== formData.cess) return;
    const flag = cessFlagForRitc(ritc);
    if (!flag || flag === formData.cess) return;
    last.current.cess = flag;
    setFormData((form) => ({ ...form, cess: flag }));
    if (flag === 'Y') toast(`Cess set to Y: RITC ${ritc} is in the cess list - fill Export Cess, or set it to N when no cess is due`, { icon: 'ℹ️', duration: 7000 });
  }, [formData.ritc, formData.cess, selectedRowId]); // eslint-disable-line react-hooks/exhaustive-deps
}

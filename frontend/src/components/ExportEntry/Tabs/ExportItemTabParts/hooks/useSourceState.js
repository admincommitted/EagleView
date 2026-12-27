import { useEffect, useRef } from 'react';
import { stateByCode, withBranchDistrict, withHeaderState } from '@/utils/exportItemForm';
import { districtsOf } from '../districtCodes';

// a new item takes the State of Origin of the SB Header (the rule is in withHeaderState) and, while it has no
// district, the one set on the exporter's branch in the Party Master; an opened item keeps its own
export default function useSourceState({ states, exportData, selectedRowId, setFormData, formData }) {
  const headerCode = String(exportData?.stateOriginCode || '');
  const lastHeaderCode = useRef('');

  useEffect(() => {
    const headerState = stateByCode(states, headerCode);
    if (!headerState) return; // no state on the header (or it is being typed, or the state list is still loading)
    const previousCode = lastHeaderCode.current;
    lastHeaderCode.current = headerCode;
    if (selectedRowId == null) setFormData((form) => withHeaderState(form, headerState, previousCode, districtsOf));
  }, [states, headerCode, selectedRowId, setFormData]);

  const branchDistrict = String(exportData?.shipperDistrictCode || '');
  const formState = String(formData?.stateCode || '');
  const formDistrict = String(formData?.districtCode || '');
  useEffect(() => {
    if (selectedRowId != null || !branchDistrict || !formState || formDistrict) return;
    setFormData((form) => withBranchDistrict(form, branchDistrict, districtsOf(form.stateCode)));
  }, [branchDistrict, formState, formDistrict, selectedRowId, setFormData]);
}

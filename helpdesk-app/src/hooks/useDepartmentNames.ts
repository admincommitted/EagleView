import { useEffect, useState } from 'react';
import { mastersApi } from '@/services/mastersApi';

/** The active departments; empty until they come, and when they cannot be loaded: a name can be typed too. */
export function useDepartmentNames() {
  const [departmentNames, setDepartmentNames] = useState<string[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        setDepartmentNames((await mastersApi.departments()).map((department) => department.name));
      } catch {
        // the form works without the list too
      }
    };
    void load();
  }, []);

  return departmentNames;
}

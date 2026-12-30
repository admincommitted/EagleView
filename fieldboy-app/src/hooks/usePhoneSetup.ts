import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { fixStep, missingSteps, type SetupStep } from '@/services/phoneSetup';

/** What this phone still has to allow; looked at again whenever the app comes back from the phone's settings. */
export function usePhoneSetup() {
  const [steps, setSteps] = useState<SetupStep[]>([]);

  useEffect(() => {
    let isCurrent = true;
    const load = async () => {
      const found = await missingSteps();
      if (isCurrent) setSteps(found);
    };
    void load();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void load();
    });
    return () => {
      isCurrent = false;
      listener.remove();
    };
  }, []);

  const check = async () => setSteps(await missingSteps());

  const fix = async (step: SetupStep) => {
    await fixStep(step);
    await check();
  };

  return { steps, fix, check };
}

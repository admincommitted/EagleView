import { createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';

// The one "Save Changes" button in the Settings heading. Every block of the open tab that has something to save
// hands its save function over with useSettingsSave(); the button runs them one after the other. A save function
// returns true when it saved and shows only its errors; the button then shows ONE "saved" message for the whole tab.
// Switching the tab unmounts its blocks, so only the open tab's savers are kept.

export const SettingsSaveContext = createContext(null);

const sameState = (a, b) => Boolean(a) && a.busy === b.busy && a.disabled === b.disabled;

/** For SettingsLayout: the list of savers, and what the heading button needs. */
export function useSettingsSaveHost() {
  const savers = useRef(new Map());
  const [states, setStates] = useState({});
  const [running, setRunning] = useState(false);

  const registry = useMemo(() => ({
    set(id, save, state) {
      savers.current.set(id, save);
      setStates((current) => (sameState(current[id], state) ? current : { ...current, [id]: state }));
    },
    remove(id) {
      savers.current.delete(id);
      setStates(({ [id]: _removed, ...rest }) => rest);
    },
  }), []);

  const list = Object.values(states);
  // savedText: the one message when every block saved, e.g. "Email settings saved"
  const saveAll = async (savedText = 'Settings saved') => {
    setRunning(true);
    let allSaved = true;
    try {
      for (const [id, save] of savers.current) {
        if (states[id]?.disabled) continue;
        try {
          if ((await save()) !== true) allSaved = false; // that block showed why
        } catch (error) {
          allSaved = false;
          console.error('Settings save failed', error);
          toast.error('Not saved: ' + (error.response?.data?.error || error.message));
        }
      }
      if (allSaved) toast.success(savedText);
    } finally {
      setRunning(false);
    }
  };

  return {
    registry,
    hasSavers: list.length > 0,
    busy: running || list.some((state) => state.busy),
    disabled: list.length === 0 || list.every((state) => state.disabled),
    saveAll,
  };
}

/**
 * In a settings tab (or a block of it): the heading's Save Changes button runs save, which returns true when it saved
 * (it shows no "saved" message itself - the button shows one for the tab - only its errors). busy shows "Saving...";
 * disabled leaves this block out (nothing to save, e.g. no branch picked or nothing changed).
 */
export function useSettingsSave(save, { busy = false, disabled = false } = {}) {
  const registry = useContext(SettingsSaveContext);
  const id = useId();
  const latestSave = useRef(save);
  useLayoutEffect(() => { latestSave.current = save; });
  useEffect(() => {
    if (registry) registry.set(id, () => latestSave.current(), { busy, disabled });
  }, [registry, id, busy, disabled]);
  useEffect(() => () => registry?.remove(id), [registry, id]);
}

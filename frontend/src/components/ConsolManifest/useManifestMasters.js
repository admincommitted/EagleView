// The master lists the consol manifest picks from: custom houses (each with the office's consol agent ID there) from
// the Port & CHA Master, airports from the Airport master, ICEGATE IDs from Settings > ICEGATE profiles. The boxes stay
// typeable - a value that is not in its master is pointed out, not refused, because a master can be behind and customs
// has the last word.
import { useEffect, useMemo, useState } from 'react';
import { getMaster } from '@/utils/masterCache';

const listFrom = (answer) => (Array.isArray(answer) ? answer : Array.isArray(answer?.data) ? answer.data : []);
const upper = (value) => String(value || '').trim().toUpperCase();
// an Indian custom house code: IN + place + number (INDEL4, INBOM4, INTKD6)
const CUSTOM_HOUSE_CODE = /^IN[A-Z0-9]{4}$/;
const AIR_FIRST = (one, other) => Number(other.isAir) - Number(one.isAir) || one.value.localeCompare(other.value);

export const customHouseOptionsFrom = (ports) => {
  const seen = new Set();
  return listFrom(ports)
    .map((port) => ({ value: upper(port.portCode), label: [port.portName, port.category].filter(Boolean).join(' - '), isAir: upper(port.category) === 'AIR', consolAgentId: upper(port.consolAgentId) }))
    .filter((option) => CUSTOM_HOUSE_CODE.test(option.value) && !seen.has(option.value) && seen.add(option.value))
    .sort(AIR_FIRST);
};

export const airportOptionsFrom = (airports) => {
  const seen = new Set();
  return listFrom(airports)
    .map((airport) => ({ value: upper(airport.code), label: [airport.name, airport.countryCode].filter(Boolean).join(' - ') }))
    .filter((option) => /^[A-Z]{3}$/.test(option.value) && !seen.has(option.value) && seen.add(option.value))
    .sort((one, other) => one.value.localeCompare(other.value));
};

// the login IDs of the ICEGATE profiles, the default one first; an ICEGATE ID is kept as it is written (no upper case)
export const icegateIdOptionsFrom = (profiles) => {
  const seen = new Set();
  return listFrom(profiles)
    .map((profile) => ({ value: String(profile.loginId || '').trim(), label: [profile.profileName, profile.isDefault ? 'default' : ''].filter(Boolean).join(' - '), isDefault: Boolean(profile.isDefault) }))
    .filter((option) => option.value && !seen.has(option.value) && seen.add(option.value))
    .sort((one, other) => Number(other.isDefault) - Number(one.isDefault));
};

/** '' when the code is fine or cannot be judged (box not complete, master empty or not loaded); else what to tell. */
export const notInMaster = (code, options, length, masterName) => {
  const text = upper(code);
  if (text.length !== length || !options.length || options.some((option) => option.value === text)) return '';
  return `${text} is not in the ${masterName}`;
};

export default function useManifestMasters() {
  const [customHouses, setCustomHouses] = useState([]);
  const [airports, setAirports] = useState([]);
  const [icegateIds, setIcegateIds] = useState([]);

  useEffect(() => {
    let isCurrent = true;
    const load = async (path, toOptions, setList) => {
      try {
        const options = toOptions(await getMaster(path));
        if (isCurrent) setList(options);
      } catch (error) {
        console.error(error); // the boxes still work as plain boxes
      }
    };
    load('/masters/ports', customHouseOptionsFrom, setCustomHouses);
    load('/masters/airports', airportOptionsFrom, setAirports);
    load('/icegate-profiles', icegateIdOptionsFrom, setIcegateIds);
    return () => { isCurrent = false; };
  }, []);

  return useMemo(() => ({
    customHouses,
    airports,
    icegateIds,
    // the consol agent ID (CARN) the Port & CHA Master holds for this custom house, or ''
    agentIdOf: (customHouse) => customHouses.find((option) => option.value === upper(customHouse))?.consolAgentId || '',
    icegateIdProblem: (icegateId) => {
      const text = String(icegateId || '').trim();
      return !text || !icegateIds.length || icegateIds.some((option) => option.value === text) ? '' : `${text} is not in Settings > ICEGATE profiles`;
    },
    customHouseProblem: (code) => notInMaster(code, customHouses, 6, 'Port & CHA Master'),
    airportProblem: (code) => notInMaster(code, airports, 3, 'Airport master'),
    nameOf: (code, options) => options.find((option) => option.value === upper(code))?.label || '',
  }), [customHouses, airports, icegateIds]);
}

// Port codes of an export job. A shipping bill by air names a foreign port by its 3-letter airport code, one by sea
// by its 5-letter UN/LOCODE. That is what the office's own files carry: iCAFFE job 33401 of 28-Dec-2026 has IND for
// Indianapolis in the flat file and in the ICEGATE JSON alike, and all 31 air jobs filed that day carry three
// letters (PAR, FRA, GOT, NYC ...). The 5-letter form of the same place is its country + those three letters.

const upper = (value) => String(value ?? '').trim().toUpperCase();
const FIVE_LETTERS = /^[A-Z]{5}$/;

export const isAirJob = (shipmentMode) => /^A/.test(upper(shipmentMode));

/** A 5-letter foreign code of that country (US + IND) as an air job files it: IND. Anything else stays as it is. */
export function airPortCode(code, countryCode) {
  const typed = upper(code);
  const country = upper(countryCode);
  if (FIVE_LETTERS.test(typed) && country.length === 2 && country !== 'IN' && typed.startsWith(country)) return typed.slice(2);
  return typed;
}

/** The code as the file and the checklist carry it: the airport code on an air job, else what the job holds. */
export const filedPortCode = (code, countryCode, shipmentMode) => (isAirJob(shipmentMode) ? airPortCode(code, countryCode) : String(code ?? '').trim());

/** A foreign airport of the Airport master as an entry of the port list: its code is the IATA code. */
export function airportAsPort(airport) {
  return {
    portCode: upper(airport.iataCode),
    iataCode: airport.iataCode,
    countryCode: upper(airport.countryCode),
    portName: airport.cityName + (airport.airportName ? ` - ${airport.airportName}` : ''),
    category: 'AIR',
  };
}

// a port of the port lists (5 letters, country first) under the code an air job files, with its country beside it
function asAirPort(port) {
  const code = upper(port.portCode);
  const countryCode = upper(port.countryCode) || (FIVE_LETTERS.test(code) ? code.slice(0, 2) : '');
  return countryCode ? { ...port, portCode: airPortCode(code, countryCode), countryCode } : port;
}

/**
 * The foreign ports offered on a job. An air job gets the airports first and then the other foreign ports, every
 * one under its 3-letter code, so what the operator picks is what the file carries; a place is offered once (the
 * same code in the same country). A sea or land job gets the ports as they are.
 */
export function foreignPortList(foreignPorts, airports, shipmentMode) {
  const isAir = isAirJob(shipmentMode);
  const listed = isAir ? [...(airports || []), ...(foreignPorts || []).map(asAirPort)] : (foreignPorts || []);
  const seen = new Set();
  return listed.filter((port) => {
    const key = `${upper(port.portCode)}|${isAir ? upper(port.countryCode) : ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

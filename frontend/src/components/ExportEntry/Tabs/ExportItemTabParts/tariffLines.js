// Tariff lines (RITC, description, unit) for the Items tab, asked from the server when they are needed.
//
// The tariff has some 12,000 lines. The tab used to load "all" of them once and search that list, but the server sends
// at most the first 5,000 (RITC 0101... upwards), so a RITC of a later chapter - 85177990, say - was never found: the
// search window stayed empty and the description and unit did not come. Now the server is asked for what was typed.
import { useEffect, useState } from 'react';
import { exportEntryApi } from '../../exportEntryApi';

const SEARCH_ROWS = 100;
const SEARCH_DELAY_MS = 300;
export const MIN_SEARCH_LENGTH = 2;

const digitsOf = (value) => String(value || '').replace(/\D/g, '');
const rowsOf = (answer) => (Array.isArray(answer) ? answer : Array.isArray(answer?.data) ? answer.data : []);
// only what the Items tab reads; the duty lines that come along are not kept.
// isOld: the code is marked old in the Tariff master - it has left the customs tariff, old jobs still carry it
const lineOf = (row) => ({ id: row.id, hsnCode: String(row.hsnCode || ''), description: row.description || '', uqc: row.uqc || '', isOld: row.isActive === false });

/** Tariff lines whose RITC begins with the digits typed, or whose description holds the words typed. Old codes are not offered. */
export async function searchTariffLines(text) {
  const query = String(text || '').trim();
  if (query.length < MIN_SEARCH_LENGTH) return [];
  return rowsOf(await exportEntryApi.itemTariffSearch(query, SEARCH_ROWS)).map(lineOf);
}

// lines already asked for, by RITC (null = not in the tariff master); kept while the page is open
const knownLines = new Map();

/**
 * The tariff line of a complete RITC (8 digits), or null when the Tariff master has none. A code marked old is found
 * too (isOld), so an item of an earlier job still gets its unit; the caller says so where a code is newly typed.
 */
export async function tariffLineOf(ritc) {
  const code = digitsOf(ritc);
  if (code.length !== 8) return null;
  if (!knownLines.has(code)) {
    const lines = rowsOf(await exportEntryApi.itemTariffSearch(code, 5, true)).map(lineOf);
    knownLines.set(code, lines.find((line) => line.hsnCode === code) || null);
  }
  return knownLines.get(code);
}

/**
 * What a newly typed RITC brings into the item form from its tariff line. The description is filled only when there
 * is none, and the units only while no quantity is entered: an item that is already filled in keeps what was typed.
 */
export function fieldsFromTariffLine(form, line) {
  if (!line) return {};
  const changes = {};
  if (!String(form.desc || '').trim() && line.description) changes.desc = line.description;
  const isUnfilled = !String(form.qty || '').trim() || !String(form.unit || '').trim();
  if (line.uqc && isUnfilled) {
    changes.unit = line.uqc;
    changes.rateUnit = line.uqc;
  }
  return changes;
}

/** The lines for the text in the RITC search window: { rows, loading, failed }. Asks a moment after typing stops. */
export function useTariffSearch(text, active) {
  const [state, setState] = useState({ rows: [], loading: false, failed: '' });
  const query = String(text || '').trim();
  useEffect(() => {
    if (!active || query.length < MIN_SEARCH_LENGTH) {
      setState({ rows: [], loading: false, failed: '' });
      return undefined;
    }
    let isCurrent = true;
    setState((previous) => ({ ...previous, loading: true, failed: '' }));
    const timer = setTimeout(async () => {
      try {
        const rows = await searchTariffLines(query);
        if (isCurrent) setState({ rows, loading: false, failed: '' });
      } catch (error) {
        if (isCurrent) setState({ rows: [], loading: false, failed: error.message });
      }
    }, SEARCH_DELAY_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [query, active]);
  return state;
}

/** The tariff line of this RITC once the server has answered (null until then, and when there is none). */
export function useTariffLine(ritc) {
  const code = digitsOf(ritc);
  const [line, setLine] = useState(null);
  useEffect(() => {
    let isCurrent = true;
    setLine(null);
    tariffLineOf(code)
      .then((found) => { if (isCurrent) setLine(found); })
      .catch(() => { if (isCurrent) setLine(null); });
    return () => { isCurrent = false; };
  }, [code]);
  return line;
}

const unitOfLine = (line) => String(line?.uqc || '').trim().toUpperCase();

/**
 * The unit the Tariff master counts this RITC in (NOS, KGS, PRS ...): undefined while the server is being asked,
 * '' when the master has no line for the RITC or could not be read.
 */
export function useTariffUnit(ritc) {
  const code = digitsOf(ritc);
  const [answer, setAnswer] = useState({ code: null, unit: '' });
  useEffect(() => {
    let isCurrent = true;
    tariffLineOf(code)
      .then((line) => { if (isCurrent) setAnswer({ code, unit: unitOfLine(line) }); })
      .catch(() => { if (isCurrent) setAnswer({ code, unit: '' }); });
    return () => { isCurrent = false; };
  }, [code]);
  return answer.code === code ? answer.unit : undefined;
}

/** The tariff units of several RITCs at once, as { ritc: unit }; a RITC is in it once the server has answered. */
export function useTariffUnits(ritcs) {
  const codes = [...new Set((ritcs || []).map(digitsOf).filter((code) => code.length === 8))].sort().join(',');
  const [units, setUnits] = useState({});
  useEffect(() => {
    let isCurrent = true;
    codes.split(',').filter(Boolean).forEach((code) => {
      tariffLineOf(code)
        .then((line) => { if (isCurrent) setUnits((known) => (known[code] === unitOfLine(line) ? known : { ...known, [code]: unitOfLine(line) })); })
        .catch(() => {});
    });
    return () => { isCurrent = false; };
  }, [codes]);
  return units;
}


import { useEffect, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import { asList } from '@/utils/asList';
import { asNfeiItem, isExBondJob, isNfeiJob, rodtepFlagFor, schemeCodeOf } from '@/utils/exportSchemeParts';
import { STANDING_KINDS, measureUnitOf } from '@/utils/swInfoRules';
import { listedRitcs, rodtepEnded, rodtepEndedText, showsRodtepRow } from '@/utils/rodtepDue';
import { ritcInfoRowOf } from '@/utils/swInfoRitcRows';
import { useTariffUnit } from '../tariffLines';

const MOOWR_KEY = 'DIR/MOOWR';

const infoKey = (type, qualifier) => `${String(type || '').toUpperCase()}/${String(qualifier || '').toUpperCase()}`;
const rowKey = (row) => infoKey(row.swInfoField1 || row.type, row.swInfoField2 || row.qual);
const firstPart = (value) => String(value || '').split('|')[0].trim();
const isScheme19 = (scheme) => /19/.test(String(scheme || ''));
const signature = (rows) => JSON.stringify(rows.map((row) => [row.swInfoField1, row.swInfoField2, row.swInfoField3, row.swInfoField4, row.swInfoField5, row.swInfoField6]));

/**
 * SW info rows that every item of the production SB files carries: ORC/STO (state code), ORC/DOO (district code),
 * ORC/EPT NCPTI, DTY/GCESS 0 INR, CHR/SQC, and DTY/RDT RODTEPY / RODTEPN - every item says whether it claims RoDTEP,
 * and the file leaves out the RODTEPN of an item that claims RoSCTL (its claim is statement RS001); DIR/MOOWR
 * MOOWRY when the SB Header says MOOWR = Yes (ICES Exports message format 3.3 / 3.7). Codes the user changed and rows
 * of other types typed in the SW Info window are kept.
 *
 * DTY/RDT is made only while the Shipping Bill carries it (utils/rodtepDue.js): once RoDTEP has ended, or for a RITC
 * the RoDTEP schedule does not have, an item that does not claim it has no such row. schemeDays: what the server
 * told about the scheme's last day (useSchemeDays) - undefined while it has not answered.
 */
export default function useSwInfoRows({ formData, setFormData, selectedRowId, exportData, rodtepsMaster, schemeDays }) {
  const tariffUnit = useTariffUnit(formData.ritc);
  const ended = rodtepEnded(schemeDays, exportData);
  const listed = useMemo(() => listedRitcs(rodtepsMaster), [rodtepsMaster]);
  // an NFEI job has scheme 99 on every item: the form takes it by itself, as iCAFFE's does
  const nfei = isNfeiJob(exportData);
  useEffect(() => {
    if (nfei && schemeCodeOf(formData.scheme) !== '99') setFormData((form) => asNfeiItem(form));
  }, [nfei, formData.scheme, setFormData]);

  // RoDTEP is set the way iCAFFE sets it, only when the RITC or the scheme of the same item is changed (an item just
  // opened keeps its flag, and so does a flag typed by hand until the RITC or scheme changes again): N for scheme 60,
  // 61, 64, 65, 98, 99 and on an Ex-Bond job, else Y / N by the RoDTEP schedule. Without the schedule, a change to a
  // 19 scheme still switches it on.
  const lastPick = useRef({ row: undefined, scheme: undefined, ritc: undefined });
  useEffect(() => {
    const scheme = String(formData.scheme || '');
    const ritc = String(formData.ritc || '').replace(/\D/g, '');
    const previous = lastPick.current;
    lastPick.current = { row: selectedRowId, scheme, ritc };
    if (previous.scheme === undefined || previous.row !== selectedRowId) return;
    if (previous.scheme === scheme && previous.ritc === ritc) return;
    // an Ex-Bond job sends out goods of a Bill of Entry: iCAFFE turns Re-Export to Y as soon as the scheme code of
    // an item is keyed, and the item then needs its Re-Export details
    if (isExBondJob(exportData) && previous.scheme !== scheme && schemeCodeOf(scheme) && !/^y/i.test(String(formData.reExport || ''))) {
      setFormData((form) => ({ ...form, reExport: 'Y' }));
      toast('Re-Export set to Y: this is an Ex-Bond job - give the Bill of Entry in Re-Export', { icon: 'ℹ️', duration: 6000 });
    }
    // and 99 typed on any other job is taken out again
    if (!nfei && schemeCodeOf(scheme) === '99' && schemeCodeOf(previous.scheme) !== '99') {
      setFormData((form) => ({ ...form, scheme: '' }));
      toast.error('Scheme 99 is only for an NFEI job - set NFEI to Yes on the SB Header first');
      return;
    }
    let flag = rodtepFlagFor(formData, exportData, rodtepsMaster, { ended });
    if (!flag && previous.scheme !== scheme && isScheme19(scheme) && !isScheme19(previous.scheme)) flag = 'Y';
    if (!flag || flag === formData.rodtep) return;
    setFormData((form) => ({ ...form, rodtep: flag }));
    if (flag === 'N' && formData.rodtep === 'Y') {
      if (isExBondJob(exportData)) toast('RoDTEP set to N: it does not apply to an Ex-Bond job', { icon: 'ℹ️' });
      else if (['60', '61', '64', '65', '98', '99'].includes(schemeCodeOf(scheme))) toast(`RoDTEP set to N: it does not apply to scheme ${schemeCodeOf(scheme)}`, { icon: 'ℹ️' });
      else if (ended) toast(rodtepEndedText(schemeDays), { icon: 'ℹ️', duration: 6000 });
      else toast('RoDTEP set to N: this RITC is not in the RoDTEP schedule', { icon: 'ℹ️' });
    }
  }, [formData.scheme, formData.ritc, selectedRowId]); // eslint-disable-line react-hooks/exhaustive-deps

  const lastUnits = useRef({ row: undefined, isItemUnit: undefined });
  const lastRitcRow = useRef({ row: undefined, kind: '', code: '' });
  useEffect(() => {
    // the unit of SQC / RDT comes from the Tariff master: wait for its answer, so that a quantity keyed in that unit
    // is not replaced by the item's own for a moment. The same for the scheme's last day: the RoDTEP row is not put
    // in for a moment and taken out again
    if (tariffUnit === undefined || schemeDays === undefined) return;
    const qty = formData.qty || '';
    const uqc = formData.unit || '';
    const stateCode = firstPart(formData.stateCode || exportData?.stateOriginCode);
    const districtCode = String(formData.districtCode || '').trim();
    const oldRows = asList(formData.swInfos);
    const oldRow = (type, qualifier) => oldRows.find((row) => rowKey(row) === infoKey(type, qualifier));

    const generated = [];
    // both rows are there from the start, as in iCAFFE's window, and stay empty until the item has its Source State
    // and District (an empty one is not written to the Shipping Bill)
    generated.push({ type: 'ORC', qual: 'STO', code: stateCode, msr: '', uqc: '' });
    generated.push({ type: 'ORC', qual: 'DOO', code: districtCode, msr: '', uqc: '' });
    const preference = oldRow('ORC', 'EPT');
    generated.push({ type: 'ORC', qual: 'EPT', code: firstPart(preference && (preference.swInfoField3 || preference.code)) || 'NCPTI', msr: '', uqc: '' });
    const cess = oldRow('DTY', 'GCESS');
    generated.push({
      type: 'DTY', qual: 'GCESS', code: (cess && (cess.swInfoField3 || cess.code)) || '',
      msr: (cess && (cess.swInfoField5 || cess.msr)) || (formData.cessAmount > 0 ? String(formData.cessAmount) : '0'), uqc: 'INR',
    });

    // SQC / RDT are in the standard unit of the RITC, from the Tariff master as in iCAFFE (11 NOS of 83071000 ->
    // 139.7 KGS, blouses sold in PCS -> NOS); the RoDTEP schedule's unit only for a RITC the Tariff master does not
    // have. The item qty goes in only when the item is in that unit (or in PCS where the tariff says NOS: the same
    // count); otherwise the measurement keyed in SW info (or kept with the job) stays, and an empty one is left for
    // the operator
    const schedule = rodtepsMaster.find((row) => String(row.tariffItem || '') === String(formData.ritc || '').replace(/\D/g, ''));
    const standard = measureUnitOf({ tariffUnit, scheduleUnit: schedule?.uqc, itemUnit: uqc });
    // while the item was in the tariff's unit the rows simply carried the item qty. Once its unit (or its RITC) is
    // changed away from that, the figure is no longer a quantity in the tariff's unit - 11 typed while the unit box
    // still said KGS is not 11 KGS of an item sold in NOS - so it is emptied rather than kept as if it had been keyed
    const unitsBefore = lastUnits.current;
    lastUnits.current = { row: selectedRowId, isItemUnit: standard.isItemUnit };
    const wasItemQty = unitsBefore.row === selectedRowId && unitsBefore.isItemUnit === true && !standard.isItemUnit;
    const jobRow = (type, qualifier) => asList(exportData?._infoTypes).find((row) => String(row.infoType || '').toUpperCase() === type
      && String(row.infoQualifier || '').toUpperCase() === qualifier
      && String(parseInt(row.invoiceSerialNumber, 10) || 1) === String(parseInt(formData.invSr, 10) || 1)
      && String(parseInt(row.itemSerialNumber, 10) || 0) === String(parseInt(formData.itemSr, 10) || 0));
    const keptMeasure = (type, qualifier) => {
      if (wasItemQty) return '';
      const own = oldRow(type, qualifier);
      if (own && String(own.swInfoField6 || own.uqc || '').toUpperCase() === standard.unit) return own.swInfoField5 || own.msr || '';
      const kept = jobRow(type, qualifier);
      return kept && String(kept.infouqc || '').toUpperCase() === standard.unit ? String(kept.infoMeasure || '') : '';
    };
    // both rows state the same quantity in the same unit: keyed on one of them (here, or on Scheme > RoDTEP) it
    // serves the other too
    const keyedSqc = keptMeasure('CHR', 'SQC');
    const keyedRdt = keptMeasure('DTY', 'RDT');
    const sqcMeasure = standard.isItemUnit ? qty : (keyedSqc || keyedRdt);
    const rdtMeasure = standard.isItemUnit ? qty : (keyedRdt || keyedSqc);
    const measureUnit = standard.unit;
    generated.push({ type: 'CHR', qual: 'SQC', code: '', msr: sqcMeasure, uqc: measureUnit });
    // shown from the start and under every scheme, as on iCAFFE's screen - but only while the Shipping Bill carries
    // it: "RoDTEP: no" is not said for a tariff line customs takes no RoDTEP row for
    if (showsRodtepRow({ claims: formData.rodtep === 'Y', ended, listed, ritc: formData.ritc })) {
      generated.push({ type: 'DTY', qual: 'RDT', code: formData.rodtep === 'Y' ? 'RODTEPY' : 'RODTEPN', msr: rdtMeasure, uqc: measureUnit });
    }

    const moowr = /^Y/i.test(String(exportData?.autoField_31 || ''));
    if (moowr) {
      const moowrRow = oldRow('DIR', 'MOOWR');
      generated.push({ type: 'DIR', qual: 'MOOWR', code: (moowrRow && (moowrRow.swInfoField3 || moowrRow.code)) || 'MOOWRY', msr: '', uqc: '' });
    }

    // the row iCAFFE's master puts on an item of this RITC (an Ayush medicine, a medicinal plant, some machinery):
    // it comes with a starting code, which the operator changes to the code of the goods. When the RITC of the open
    // item is changed, the row of the RITC it had goes, and a starting code nobody changed gives way to the new one
    const ritcRow = ritcInfoRowOf(formData.ritc);
    const ritcRowBefore = lastRitcRow.current.row === selectedRowId ? lastRitcRow.current : { kind: '', code: '' };
    lastRitcRow.current = { row: selectedRowId, kind: ritcRow?.kind || '', code: ritcRow?.code || '' };
    const leftKind = ritcRowBefore.kind && ritcRowBefore.kind !== ritcRow?.kind ? ritcRowBefore.kind : '';
    if (ritcRow) {
      const own = oldRow(ritcRow.type, ritcRow.qualifier);
      const ownCode = String((own && (own.swInfoField3 || own.code)) || '').trim();
      const isOldStart = ownCode && ownCode === ritcRowBefore.code && ritcRowBefore.code !== ritcRow.code;
      generated.push({
        type: ritcRow.type, qual: ritcRow.qualifier, code: ownCode && !isOldStart ? ownCode : ritcRow.code,
        msr: (own && (own.swInfoField5 || own.msr)) || '', uqc: (own && (own.swInfoField6 || own.uqc)) || '',
      });
    }

    const generatedKeys = new Set([...STANDING_KINDS, ...(moowr ? [MOOWR_KEY] : []), ...(ritcRow ? [ritcRow.kind] : []), ...(leftKind ? [leftKind] : [])]);
    const typedRows = oldRows.filter((row) => !generatedKeys.has(rowKey(row)));
    const swInfos = [
      ...generated.map((row, index) => {
        const old = oldRow(row.type, row.qual);
        return {
          id: old?.id || Date.now() + index, type: row.type, qual: row.qual, code: row.code, msr: row.msr, uqc: row.uqc,
          swInfoField1: row.type, swInfoField2: row.qual, swInfoField3: row.code, swInfoField4: old?.swInfoField4 || '', swInfoField5: row.msr, swInfoField6: row.uqc,
        };
      }),
      ...typedRows,
    ];
    if (signature(oldRows) !== signature(swInfos)) setFormData((form) => ({ ...form, swInfos }));
  }, [formData.qty, formData.unit, formData.rodtep, formData.scheme, formData.cessAmount, formData.stateCode, formData.districtCode, formData.swInfos, exportData?.stateOriginCode, exportData?.autoField_31, formData.ritc, rodtepsMaster, tariffUnit, schemeDays, ended]); // eslint-disable-line react-hooks/exhaustive-deps
}

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import toast from 'react-hot-toast';
import askConfirm from '@/components/common/askConfirm';
import { Button, Checkbox, DataTable, Field, Input, Modal } from '@/components/ui';
import { isNfeiJob, schemeCodeOf } from '@/utils/exportSchemeParts';
import { isF7 } from '@/utils/f7Lookups';
import { CHANGE_BOTH, CHANGE_RITC, bulkChangeProblem, withSchemeRitc } from '@/utils/itemBulkChange';
import { invoiceSerialOf } from '../itemForm';
import { tariffLineOf } from '../tariffLines';

// iCAFFE's window "Select Item to Change Scheme/RITC Code" (Items tab > Change Scheme/RITC Code): the items of the
// invoice open in the form, to be ticked; a new scheme code and a new RITC, each with F7 for its search; and the
// buttons "Update Scheme/RITC Code" (puts whatever of the two is given) and "Update RITC Code" (the RITC alone).
// Only the scheme and the RITC of the ticked items change. Their RoDTEP flag, SW Info and scheme rows stay as they
// were: Validate Job says what no longer fits the new code.
function ChangeWindow({ ctx }) {
  const { items, putItems, exportData, formData, schemesList, openSchemeSearch, openRitcSearch, setIsChangeCodeOpen, selectedRowId, clearForm } = ctx;
  const invSr = parseInt(formData.invSr, 10) || 1;
  const ofInvoice = useMemo(() => items.filter((item) => invoiceSerialOf(item) === invSr), [items, invSr]);
  const [picked, setPicked] = useState(() => new Set());
  const [scheme, setScheme] = useState('');
  const [ritc, setRitc] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const close = () => setIsChangeCodeOpen(false);

  const isAllPicked = ofInvoice.length > 0 && picked.size === ofInvoice.length;
  const pickAll = (isOn) => setPicked(isOn ? new Set(ofInvoice.map((item) => item.id)) : new Set());
  const pickOne = (id, isOn) => setPicked((previous) => {
    const next = new Set(previous);
    if (isOn) next.add(id);
    else next.delete(id);
    return next;
  });
  // F7 (or the search button) on a box opens its search; the line picked comes back into the box
  const searchScheme = () => openSchemeSearch((code) => setScheme(code));
  const searchRitc = () => {
    if (ritc.length < 2) { toast.error('Please enter at least 2 digits to search RITC'); return; }
    openRitcSearch((code) => setRitc(String(code).replace(/\D/g, '')), ritc);
  };
  const onF7 = (openSearch) => (event) => {
    if (!isF7(event)) return;
    event.preventDefault();
    openSearch();
  };

  const change = async (kind) => {
    const schemeCodes = new Set(schemesList.map((row) => String(row.code)));
    const problem = bulkChangeProblem({ kind, scheme, ritc, pickedCount: picked.size, schemeCodes, isNfei: isNfeiJob(exportData) });
    if (problem) { toast.error(problem); return; }
    const newScheme = kind === CHANGE_RITC ? null : schemesList.find((row) => String(row.code) === scheme.trim());
    const schemeText = newScheme ? `${newScheme.code} - ${newScheme.desc}` : (kind === CHANGE_RITC ? '' : scheme.trim());
    setIsBusy(true);
    try {
      // a RITC that the Tariff master does not have is not put on the items
      const line = ritc ? await tariffLineOf(ritc) : null;
      if (ritc && !line) { toast.error(`RITC ${ritc} is not in the Tariff master - check the code`); return; }
      // a code that has left the customs tariff is not put on items afresh
      if (line?.isOld) { toast.error(`RITC ${ritc} is marked as an old code in the Tariff master - it has left the customs tariff`); return; }
    } catch (error) {
      toast.error(`The Tariff master could not be read: ${error.message}`);
      return;
    } finally {
      setIsBusy(false);
    }
    const what = [schemeText && `scheme ${schemeCodeOf(schemeText)}`, ritc && `RITC ${ritc}`].filter(Boolean).join(' and ');
    const goAhead = await askConfirm({
      title: 'Change Scheme/RITC Code', message: `Are you sure? The ${picked.size} selected item(s) of invoice ${invSr} get ${what}.`, okLabel: 'Change', cancelLabel: 'Keep as they are',
    });
    if (!goAhead) return;
    putItems(items.map((item) => (picked.has(item.id) ? withSchemeRitc(item, { kind, schemeText, ritc }) : item)));
    // the item open in the form would put its old codes back at Modify: the form is emptied
    if (selectedRowId != null && picked.has(selectedRowId)) clearForm(invSr);
    toast.success(`${picked.size} item(s) changed to ${what}. Their RoDTEP, SW Info and scheme rows are as before - run Validate Job.`, { duration: 8000 });
    close();
  };

  const columns = [
    {
      key: 'pick', header: 'Select', align: 'center', width: 60,
      cell: (item) => <Checkbox checked={picked.has(item.id)} onCheckedChange={(checked) => pickOne(item.id, checked === true)} aria-label={`Select item ${item.itemSr}`} />,
    },
    { key: 'invSr', header: 'Invoice', align: 'center', width: 70, cell: (item) => invoiceSerialOf(item) },
    { key: 'itemSr', header: 'Serial', align: 'center', width: 60 },
    { key: 'scheme', header: 'Scheme Code', align: 'center', width: 100, cell: (item) => schemeCodeOf(item.scheme) },
    { key: 'ritc', header: 'RITC', width: 100 },
    { key: 'desc', header: 'Description', className: 'tw:whitespace-normal' },
    { key: 'qty', header: 'Qty', align: 'right', width: 80 },
    { key: 'total', header: 'Total Value', align: 'right', width: 110, cell: totalValueOf },
  ];

  return (
    <Modal
      open title="Select Item to Change Scheme/RITC Code" description={`Items of invoice ${invSr}`} width={900} closeOnOutside={false} onClose={close}
      footer={(
        <>
          <Button variant="warning" disabled={isBusy} onClick={() => change(CHANGE_BOTH)}>Update Scheme/RITC Code</Button>
          <Button variant="warning" disabled={isBusy} onClick={() => change(CHANGE_RITC)}>Update RITC Code</Button>
          <Button onClick={close}>Cancel</Button>
        </>
      )}
    >
      <div className="tw:grid tw:grid-cols-1 tw:gap-3 tw:sm:grid-cols-2">
        <Field label="New Scheme Code" labelWidth="120px">
          <Input data-allow-text="" maxLength={2} placeholder="F7" title="F7: search the scheme codes" value={scheme} onChange={(event) => setScheme(event.target.value.toUpperCase().trim())} onKeyDown={onF7(searchScheme)} />
          <Button variant="ghost" size="icon-sm" title="Search scheme codes" aria-label="Search scheme codes" onClick={searchScheme}><Search /></Button>
        </Field>
        <Field label="New RITC Code" labelWidth="120px">
          <Input maxLength={8} placeholder="F7" title="F7: search the RITC codes (type at least 2 digits first)" value={ritc} onChange={(event) => setRitc(event.target.value.replace(/\D/g, ''))} onKeyDown={onF7(searchRitc)} />
          <Button variant="ghost" size="icon-sm" title="Search RITC" aria-label="Search RITC" onClick={searchRitc}><Search /></Button>
        </Field>
      </div>
      <label className="tw:flex tw:w-fit tw:cursor-pointer tw:items-center tw:gap-1.5 tw:text-entry tw:font-semibold">
        <Checkbox checked={isAllPicked} onCheckedChange={(checked) => pickAll(checked === true)} aria-label="Select all items" /> Select all ({picked.size} of {ofInvoice.length} selected)
      </label>
      <DataTable columns={columns} rows={ofInvoice} rowKey="id" emptyText={`Invoice ${invSr} has no item yet.`} mobileCards={false}
        containerClassName="tw:max-h-[320px] tw:rounded-sm tw:border tw:border-border" />
    </Modal>
  );
}

// the value of an item as the list of the Items tab shows it: its total, else quantity x rate / per
const numberOf = (value) => parseFloat(String(value ?? '').replace(/,/g, '')) || 0;
function totalValueOf(item) {
  const value = numberOf(item.totalFc || item.total) || (numberOf(item.qty) * numberOf(item.price ?? item.rate)) / (numberOf(item.per) || 1);
  return value ? value.toFixed(2) : '';
}

// mounted only while it is open, so every opening starts with nothing ticked and both boxes empty
export default function ChangeSchemeRitcWindow({ ctx }) {
  return ctx.isChangeCodeOpen ? <ChangeWindow ctx={ctx} /> : null;
}

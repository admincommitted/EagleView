import { CheckCircle } from 'lucide-react';
import { Button, DataTable, Field, Input, Modal } from '@/components/ui';
import { MIN_SEARCH_LENGTH, useTariffSearch } from '../tariffLines';

const DEFAULT_UNIT = 'KGS';

const pickColumn = { key: 'pick', header: '', align: 'center', width: 40, cell: () => <CheckCircle className="tw:inline tw:size-3.5 tw:text-success" /> };

function CodeSearchModal({ open, title, width, filter, onFilterChange, rows, rowKey, columns, onPick, onClose, emptyText }) {
  return (
    <Modal open={open} title={title} width={width} onClose={onClose} footer={<Button onClick={onClose}>CANCEL</Button>}>
      <Field label="Find" labelWidth="40px">
        <Input data-allow-text="" placeholder="ENTER FILTER" value={filter} onChange={(event) => onFilterChange(event.target.value)} />
      </Field>
      <DataTable columns={columns} rows={rows} rowKey={rowKey} onRowClick={onPick} emptyText={emptyText} containerClassName="tw:max-h-[320px] tw:rounded-sm tw:border tw:border-border" />
    </Modal>
  );
}

const includesText = (value, text) => String(value || '').toLowerCase().includes(String(text || '').toLowerCase());

export default function CodeSearchModals({ ctx }) {
  const {
    schemesList, isSchemeModalOpen, setIsSchemeModalOpen, schemeFilter, setSchemeFilter, handleSchemeSelect,
    isRitcModalOpen, setIsRitcModalOpen, ritcFilter, setRitcFilter, handleRitcSelect,
  } = ctx;
  const schemes = schemesList.filter((scheme) => scheme.code?.includes(schemeFilter) || includesText(scheme.desc, schemeFilter));
  // the tariff is searched on the server while the window is open: by the first digits of the RITC, or by a word
  const ritcSearch = useTariffSearch(ritcFilter, isRitcModalOpen);
  const ritcEmptyText = (() => {
    if (String(ritcFilter || '').trim().length < MIN_SEARCH_LENGTH) return 'Type the first digits of the RITC, or a word of the description';
    if (ritcSearch.loading) return 'Searching the tariff...';
    if (ritcSearch.failed) return `The Tariff master could not be read: ${ritcSearch.failed}`;
    return 'No tariff line matches - check the RITC, or add it in Masters > HSN / RITC';
  })();

  return (
    <>
      <CodeSearchModal
        open={isSchemeModalOpen} title="Search Scheme Code" width={600} filter={schemeFilter} onFilterChange={setSchemeFilter}
        rows={schemes} rowKey="code" onClose={() => setIsSchemeModalOpen(false)} onPick={(scheme) => handleSchemeSelect(scheme.code, scheme.desc)}
        columns={[pickColumn, { key: 'code', header: 'CODE', width: 60, className: 'tw:font-semibold' }, { key: 'desc', header: 'DESCRIPTION', className: 'tw:whitespace-normal' }]}
      />
      <CodeSearchModal
        open={isRitcModalOpen} title="Search RITC Code" width={700} filter={ritcFilter} onFilterChange={setRitcFilter}
        rows={ritcSearch.rows} emptyText={ritcEmptyText} rowKey={(tariff, index) => tariff.id ?? index} onClose={() => setIsRitcModalOpen(false)}
        onPick={(tariff) => handleRitcSelect(tariff.hsnCode, tariff.description, tariff.uqc || DEFAULT_UNIT)}
        columns={[
          pickColumn,
          { key: 'hsnCode', header: 'CODE', width: 80, className: 'tw:font-semibold' },
          { key: 'description', header: 'DESCRIPTION', className: 'tw:whitespace-normal' },
          { key: 'uqc', header: 'UNIT', width: 60, className: 'tw:font-semibold tw:text-muted-foreground', cell: (tariff) => tariff.uqc || DEFAULT_UNIT },
        ]}
      />
    </>
  );
}

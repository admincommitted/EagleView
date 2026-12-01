import { RefreshCw, Search } from 'lucide-react';
import { Button, Field, fieldGridClass, Input, SelectBox } from '@/components/ui';
import { activePersons, pairOptions } from './salesFormat';

/** Search box, status / service / sales person filters and Refresh above the enquiry and quotation lists, on the field grid;
 *  children (e.g. "New enquiry") go beside the Search / Refresh buttons. */
export default function DealFilters({ meta, filters, placeholder, statusLabel, statusOptions, onQueryChange, onSearch, onFilter, children }) {
  const persons = activePersons(meta);
  const filterBox = (field, allLabel, options) => (
    <SelectBox
      className="tw:w-full"
      clearable
      clearLabel={allLabel}
      placeholder={allLabel}
      value={filters[field]}
      onValueChange={(value) => onFilter(field, value)}
      options={options}
    />
  );
  return (
    <form onSubmit={(event) => { event.preventDefault(); onSearch(); }} className={fieldGridClass()}>
      <Field label="Search">
        <Input leftIcon={Search} data-allow-text="" placeholder={placeholder} value={filters.q} onChange={(event) => onQueryChange(event.target.value)} />
      </Field>
      <Field label="Status">{filterBox('status', statusLabel, statusOptions)}</Field>
      <Field label="Service">{filterBox('service', 'All services', pairOptions(meta.services))}</Field>
      {persons.length > 1 && (
        <Field label="Sales person">{filterBox('spId', 'All sales persons', persons.map((person) => ({ value: person.id, label: person.name })))}</Field>
      )}
      <div className="tw:flex tw:flex-wrap tw:items-end tw:gap-2 tw:pt-2">
        <Button type="submit">Search</Button>
        <Button onClick={onSearch} title="Refresh" aria-label="Refresh"><RefreshCw /> Refresh</Button>
        {children}
      </div>
    </form>
  );
}

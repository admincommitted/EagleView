import { FieldPair, FilterPanel, PeriodFields } from '@/components/common/FilterPanel';
import { SelectField } from '@/components/common/SelectField';
import { ANY } from '@/constants/assets';
import { namesOn, type AssetFilters } from '@/lib/assetText';
import type { Asset } from '@/types/asset';

interface AssetFilterPanelProps {
  assets: Asset[];
  filters: AssetFilters;
  onChange: (changes: Partial<AssetFilters>) => void;
}

/** Category, department, branch and the inward dates; the names are the ones found on the assets. */
export function AssetFilterPanel({ assets, filters, onChange }: AssetFilterPanelProps) {
  const optionsOf = (field: Parameters<typeof namesOn>[1], allLabel: string) => [
    { value: ANY, label: allLabel },
    ...namesOn(assets, field).map((name) => ({ value: name, label: name })),
  ];
  return (
    <FilterPanel>
      <SelectField
        label="Category"
        placeholder="All categories"
        options={optionsOf('category', 'All categories')}
        value={filters.category}
        onChange={(category) => onChange({ category })}
      />
      <FieldPair>
        <SelectField
          label="Department"
          placeholder="All"
          options={optionsOf('assignedDepartment', 'All')}
          value={filters.department}
          onChange={(department) => onChange({ department })}
        />
        <SelectField
          label="Branch"
          placeholder="All"
          options={optionsOf('branch', 'All')}
          value={filters.branch}
          onChange={(branch) => onChange({ branch })}
        />
      </FieldPair>
      <PeriodFields from={filters.from} to={filters.to} onChange={onChange} />
    </FilterPanel>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Building2, Pencil, Power, RefreshCw, Save, Search, Trash2, X } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import {
  Badge, Button, Card, CardContent, CardHeader, CardTitle, DataTable, Field, Input, Label, SelectBox, Switch,
} from '@/components/ui';
import { askConfirm } from '../common/askConfirm';
import { mastersFormApi } from './masterKit/masterRecordsApi';

const EMPTY_FORM = {
  id: '',
  code: '',
  name: '',
  desc: '',
  head_name: '',
  head_email: '',
  head_number: '',
  isactive: true,
};

const STATUS_FILTER_OPTIONS = [
  { value: 'ALL', label: 'All Status' },
  { value: 'ACTIVE', label: 'Active Only' },
  { value: 'INACTIVE', label: 'Inactive Only' },
];

const FORM_ROW =
  'tw:grid tw:grid-cols-2 tw:items-end tw:gap-x-1.5 tw:gap-y-1.5 tw:sm:grid-cols-4 tw:lg:grid-cols-[68px_minmax(105px,1.15fr)_minmax(95px,1fr)_minmax(125px,1.25fr)_minmax(90px,0.9fr)_minmax(105px,1.1fr)_92px_auto]';

const isRowActive = (row) => row.isactive === true || row.isactive === 1 || row.isActive === true || row.isActive === 1;

const toForm = (row) => ({
  id: row.id ?? '',
  code: row.code || '',
  name: row.name || '',
  desc: row.desc || '',
  head_name: row.head_name || '',
  head_email: row.head_email || '',
  head_number: row.head_number || '',
  isactive: isRowActive(row),
});

export default function DepartmentMasterForm() {
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const codeRef = useRef(null);

  const loadDepartments = useCallback(async () => {
    setLoading(true);
    try {
      const list = await mastersFormApi.departments({ all: 1 });
      setDepartments(Array.isArray(list) ? list : []);
    } catch (error) {
      toast.error(errorMessage(error) || 'Failed to load departments');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDepartments();
  }, [loadDepartments]);

  const setField = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));
  const clearForm = () => {
    setForm(EMPTY_FORM);
    setTimeout(() => codeRef.current?.focus(), 0);
  };

  const submitForm = async (event) => {
    event.preventDefault();
    if (!form.name.trim()) {
      toast.error('Department Name is required');
      return;
    }
    setSaving(true);
    const payload = {
      code: form.code.trim().toUpperCase(),
      name: form.name.trim(),
      desc: form.desc.trim(),
      head_name: form.head_name.trim(),
      head_email: form.head_email.trim(),
      head_number: form.head_number.trim(),
      isactive: Boolean(form.isactive),
    };
    try {
      if (form.id) {
        await mastersFormApi.updateDepartment(form.id, payload);
        toast.success('Department updated');
      } else {
        await mastersFormApi.createDepartment(payload);
        toast.success('Department created');
      }
      clearForm();
      await loadDepartments();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not save department');
    } finally {
      setSaving(false);
    }
  };

  const editRow = (row) => {
    setForm(toForm(row));
    setTimeout(() => codeRef.current?.focus(), 0);
  };

  const toggleActive = async (row) => {
    const nextActive = !isRowActive(row);
    if (!nextActive) {
      const ok = await askConfirm({
        title: 'Deactivate department?',
        message: `Mark "${row.name}" as Inactive?`,
        note: 'Inactive departments will not appear in new PO dropdowns, while existing POs keep their history.',
        okLabel: 'Deactivate',
        cancelLabel: 'Keep Active',
      });
      if (!ok) return;
    }
    try {
      await mastersFormApi.updateDepartment(row.id, { isactive: nextActive });
      toast.success(nextActive ? `"${row.name}" activated` : `"${row.name}" marked inactive`);
      if (String(form.id) === String(row.id)) {
        setForm((current) => ({ ...current, isactive: nextActive }));
      }
      await loadDepartments();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not update status');
    }
  };

  const removeRow = async (row) => {
    const ok = await askConfirm({
      title: 'Delete department?',
      message: `Delete "${row.name}" permanently?`,
      note: 'If this department is already used in Purchase Orders, mark it Inactive instead.',
      okLabel: 'Delete',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await mastersFormApi.deleteDepartment(row.id);
      toast.success('Department deleted');
      if (String(form.id) === String(row.id)) clearForm();
      await loadDepartments();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not delete department');
    }
  };

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return departments.filter((row) => {
      const active = isRowActive(row);
      if (statusFilter === 'ACTIVE' && !active) return false;
      if (statusFilter === 'INACTIVE' && active) return false;
      if (!term) return true;
      return [row.id, row.code, row.name, row.desc, row.head_name, row.head_email, row.head_number]
        .some((val) => String(val ?? '').toLowerCase().includes(term));
    });
  }, [departments, search, statusFilter]);

  const columns = [
    { key: 'id', header: 'ID', align: 'right', width: 55 },
    {
      key: 'code',
      header: 'Code',
      width: 90,
      cell: (row) => (row.code ? <Badge variant="info">{row.code}</Badge> : <span className="tw:text-muted-foreground">-</span>),
    },
    { key: 'name', header: 'Department Name', className: 'tw:font-semibold' },
    {
      key: 'desc',
      header: 'Description',
      className: 'tw:max-w-[220px] tw:whitespace-normal tw:text-muted-foreground',
      cell: (row) => row.desc || '-',
    },
    { key: 'head_name', header: 'Head Name', cell: (row) => row.head_name || '-' },
    {
      key: 'head_email',
      header: 'Head Email',
      className: 'tw:normal-case',
      cell: (row) => row.head_email || '-',
    },
    { key: 'head_number', header: 'Head Number', cell: (row) => row.head_number || '-' },
    {
      key: 'isactive',
      header: 'Status',
      align: 'center',
      width: 90,
      cell: (row) => (
        <Badge variant={isRowActive(row) ? 'success' : 'danger'}>
          {isRowActive(row) ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'center',
      className: 'tw:whitespace-nowrap',
      cell: (row) => {
        const active = isRowActive(row);
        return (
          <span className="tw:inline-flex tw:flex-nowrap tw:gap-1">
            <Button size="sm" title={`Edit ${row.name}`} onClick={() => editRow(row)}>
              <Pencil /> Edit
            </Button>
            <Button
              size="sm"
              variant={active ? 'warning' : 'success'}
              title={active ? 'Deactivate' : 'Activate'}
              onClick={() => toggleActive(row)}
            >
              <Power /> {active ? 'Inactive' : 'Active'}
            </Button>
            <Button size="sm" variant="destructive" title={`Delete ${row.name}`} onClick={() => removeRow(row)}>
              <Trash2 /> Delete
            </Button>
          </span>
        );
      },
    },
  ];

  const isEditing = Boolean(form.id);

  return (
    <div className="tw:flex tw:min-w-0 tw:flex-col tw:gap-3 tw:normal-case">
      {/* Compact On-page Department form */}
      <Card>
        <CardHeader className="tw:flex-row tw:items-center tw:justify-between tw:pb-1">
          <CardTitle className="tw:flex tw:items-center tw:gap-2 tw:text-sm">
            <Building2 className="tw:size-4 text-primary" />
            {isEditing ? `Edit Department #${form.id}` : 'Add New Department'}
          </CardTitle>
          {isEditing && (
            <Button size="sm" onClick={clearForm}>
              <X /> Cancel Edit
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <form onSubmit={submitForm}>
            <div className={FORM_ROW}>
              <Field label="Code">
                <Input
                  ref={codeRef}
                  maxLength={30}
                  placeholder="IT, OPS"
                  className="tw:uppercase"
                  data-allow-text=""
                  value={form.code}
                  onChange={(event) => setField('code')(event.target.value.toUpperCase())}
                />
              </Field>
              <Field label="Department Name" required>
                <Input
                  required
                  maxLength={120}
                  placeholder="e.g. IT & Systems"
                  data-allow-text=""
                  value={form.name}
                  onChange={(event) => setField('name')(event.target.value)}
                />
              </Field>
              <Field label="Head Name">
                <Input
                  maxLength={120}
                  placeholder="Head name"
                  data-allow-text=""
                  value={form.head_name}
                  onChange={(event) => setField('head_name')(event.target.value)}
                />
              </Field>
              <Field label="Head Email">
                <Input
                  maxLength={255}
                  placeholder="head@company.com"
                  className="tw:normal-case"
                  data-allow-text=""
                  value={form.head_email}
                  onChange={(event) => setField('head_email')(event.target.value)}
                />
              </Field>
              <Field label="Head Number">
                <Input
                  maxLength={120}
                  placeholder="98XXXXXXXX"
                  data-allow-text=""
                  value={form.head_number}
                  onChange={(event) => setField('head_number')(event.target.value)}
                />
              </Field>
              <Field label="Description">
                <Input
                  maxLength={500}
                  placeholder="Short description..."
                  data-allow-text=""
                  value={form.desc}
                  onChange={(event) => setField('desc')(event.target.value)}
                />
              </Field>
              <div className="tw:flex tw:items-center tw:pt-2">
                <Label className="tw:h-[26px] tw:cursor-pointer tw:gap-1.5 tw:px-0.5 tw:font-medium tw:normal-case">
                  <Switch
                    checked={Boolean(form.isactive)}
                    onCheckedChange={(checked) => setField('isactive')(Boolean(checked))}
                  />
                  <span>{form.isactive ? 'Active' : 'Inactive'}</span>
                </Label>
              </div>
              <div className="tw:col-span-2 tw:flex tw:flex-nowrap tw:items-center tw:justify-end tw:gap-1 tw:pt-2 tw:sm:col-span-4 tw:lg:col-span-1 tw:lg:justify-start">
                <Button type="button" onClick={clearForm} disabled={saving}>
                  <RefreshCw /> Clear
                </Button>
                <Button type="submit" variant="default" disabled={saving}>
                  <Save /> {saving ? 'Saving...' : isEditing ? 'Update' : 'Submit'}
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Searchable & Filterable Departments Table */}
      <Card>
        <CardHeader className="tw:flex-col tw:gap-2 tw:pb-2 tw:sm:flex-row tw:sm:items-center tw:sm:justify-between">
          <CardTitle className="tw:flex tw:items-center tw:gap-2 tw:text-sm">
            Departments
            <Badge variant="info">{filtered.length}</Badge>
          </CardTitle>
          <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
            <Input
              leftIcon={Search}
              placeholder="Search code, name, head, email, number..."
              data-allow-text=""
              className="tw:w-64"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <SelectBox
              className="tw:w-36"
              options={STATUS_FILTER_OPTIONS}
              value={statusFilter}
              onValueChange={setStatusFilter}
            />
          </div>
        </CardHeader>
        <CardContent>
          <DataTable
            columns={columns}
            rows={filtered}
            rowKey={(row) => row.id}
            selectedKey={form.id || undefined}
            rowClassName={(row) => (isRowActive(row) ? '' : 'tw:opacity-60')}
            onRowDoubleClick={editRow}
            emptyText={loading ? 'Loading departments...' : 'No departments found.'}
            className="tw:text-entry"
          />
        </CardContent>
      </Card>
    </div>
  );
}

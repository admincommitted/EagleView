import { Briefcase, User } from 'lucide-react';
import { Field, Input, NumberInput, Section, SelectBox, Switch, fieldGridClass } from '@/components/ui';

const ACCOUNT_FIELDS = [
  { field: 'username', label: 'User ID', required: true, placeholder: 'e.g. jdoe123' },
  { field: 'fullName', label: 'Full Name', required: true, placeholder: 'e.g. John Doe' },
  { field: 'contactNumber', label: 'Contact Number', placeholder: '+91 98765 43210' },
  { field: 'email', label: 'Email Address', type: 'email', placeholder: 'john@example.com' },
];
const ORGANIZATION_FIELDS = [
  { field: 'designation', label: 'Designation', placeholder: 'e.g. Manager' },
  { field: 'department', label: 'Department', placeholder: 'e.g. IT & Admin' },
];
const MANAGER_FIELDS = [
  { field: 'reportingTo1', label: 'Reporting Manager 1', placeholder: 'Manager Name' },
  { field: 'reportingTo2', label: 'Reporting Manager 2', placeholder: 'Optional Manager Name' },
];

const SectionTitle = ({ icon: Icon, children }) => <span className="tw:flex tw:items-center tw:gap-1.5"><Icon className="tw:size-3.5" /> {children}</span>;

export default function UserDetailsSection({ ctx }) {
  const { formData, setField, branches, handleAdminToggle, handleDirectorToggle } = ctx;
  // a branch made Inactive in the Branch Master is not offered (it stays if this user already has it)
  const branchOptions = branches
    .filter((branch) => String(branch.status || '').toLowerCase() !== 'inactive' || branch.branchCode === formData.branch)
    .map((branch) => ({ value: branch.branchCode, label: `${branch.branchName} (${branch.branchCode})` }));

  const textField = ({ field, label, required, placeholder, type }) => (
    <Field key={field} label={label} required={required}>
      <Input data-allow-text="" type={type} required={required} placeholder={placeholder} value={formData[field]} onChange={(event) => setField(field, event.target.value)} />
    </Field>
  );

  return (
    <>
      <Section title={<SectionTitle icon={User}>Account Credentials</SectionTitle>} bodyClassName={fieldGridClass()}>
        {ACCOUNT_FIELDS.map(textField)}
        <Field label="Admin Privileges">
          <Switch checked={formData.role === 'admin'} onCheckedChange={handleAdminToggle} />
        </Field>
        <Field label="Director (PO approval)" hint="Approves, rejects or holds purchase orders after logging in">
          <Switch checked={formData.role === 'director'} onCheckedChange={handleDirectorToggle} />
        </Field>
      </Section>

      <Section title={<SectionTitle icon={Briefcase}>Organization Details</SectionTitle>} bodyClassName={fieldGridClass()}>
        {ORGANIZATION_FIELDS.map(textField)}
        <Field label="Branch">
          <SelectBox options={branchOptions} value={formData.branch} onValueChange={(value) => setField('branch', value)} placeholder="Select Branch" clearable clearLabel="Select Branch" />
        </Field>
        {MANAGER_FIELDS.map(textField)}
        <Field label="Approval Limit (Min)">
          <NumberInput placeholder="Min" value={formData.limitMin} onValueChange={(value) => setField('limitMin', value)} />
        </Field>
        <Field label="Approval Limit (Max)">
          <NumberInput placeholder="Max" value={formData.limitMax} onValueChange={(value) => setField('limitMax', value)} />
        </Field>
      </Section>
    </>
  );
}

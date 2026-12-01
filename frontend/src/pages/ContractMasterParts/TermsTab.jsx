import { Checkbox, Field, Section, Textarea, fieldGridClass } from '@/components/ui';

const BILLING_SWITCHES = [
  {
    key: 'splitInvoicing',
    title: 'Require Split Invoicing',
    note: 'System will automatically force separation of Freight bills and Local/Customs bills for this client to comply with TDS/Tax rules.',
  },
  {
    key: 'consolidatedBilling',
    title: 'Fortnightly / Consolidated Billing',
    note: 'Block single job invoicing. Push all shipments to the Bulk Billing engine automatically.',
  },
  {
    key: 'autoEmailInvoices',
    title: 'Auto-Email Invoices',
    note: "Automatically dispatch the finalized PDF invoice to the client's registered email.",
  },
];

const plainNote = (text) => <span className="tw:normal-case">{text}</span>;

export default function TermsTab({ terms, onTermsChange, prefs, onPrefChange }) {
  return (
    <div className="tw:flex tw:flex-col tw:gap-4 tw:p-3 tw:md:p-5">
      <Section title="Standard Terms & Conditions" bodyClassName={fieldGridClass()}>
        <Field label="Standard Terms & Conditions" span={5} note={plainNote('These terms will be printed on the final quotation and job invoices.')}>
          <Textarea data-allow-text="" className="tw:h-[200px] tw:leading-normal" value={terms} onChange={(event) => onTermsChange(event.target.value)} />
        </Field>
      </Section>

      <Section title="Billing & Automation Preferences" bodyClassName={fieldGridClass()}>
        {BILLING_SWITCHES.map((option) => (
          <Field key={option.key} label={option.title} note={plainNote(option.note)}>
            <Checkbox checked={!!prefs[option.key]} onCheckedChange={(checked) => onPrefChange(option.key, checked === true)} />
          </Field>
        ))}
        <Field label="Special Billing Instructions (Internal)" span={2}
          note={plainNote('Notes for the Accounts team (e.g. "Courier physical copy to HQ", "Deduct TDS before paying duty").')}>
          <Textarea data-allow-text="" className="tw:h-20" placeholder="Enter any custom rules or special instructions here..."
            value={prefs.billingNotes} onChange={(event) => onPrefChange('billingNotes', event.target.value)} />
        </Field>
      </Section>
    </div>
  );
}

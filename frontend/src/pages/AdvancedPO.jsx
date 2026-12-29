import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FileText, LifeBuoy, Pencil, Plus, Send, X } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Badge, Button, Field, fieldGridClass, gridSpan, Section, SelectBox, Textarea } from '@/components/ui';
import { purchaseApi } from './PurchaseParts/purchaseApi';
import FilePicker from './PurchaseParts/FilePicker';
import Notice from './PurchaseParts/Notice';
import POItemsEditor, { newItemDraft } from './PurchaseParts/POItemsEditor';
import { canEditPo } from './PurchaseParts/poRowActions';
import QuickVendorModal from './PurchaseParts/QuickVendorModal';
import { branchRows, CATEGORY_OPTIONS, itemsTotals, poBranches, poItemProblem, rupees } from './PurchaseParts/purchaseFormat';
import { helpdeskApi } from './HelpDeskParts/helpdeskApi';
import { poFormForTicket } from './HelpDeskParts/helpdeskText';

const PO_LABEL_WIDTH = '64px';

const DEFAULT_BRANCH = 'Head Office';
const PRIORITY_OPTIONS = ['Normal', 'Urgent'];

// an edited PO keeps its branch / category even when the list no longer offers it
const withCurrent = (options, value) => (value && !options.includes(value) ? [...options, value] : options);

/** A saved PO's item lines in the shape the item editor and the create request use. */
const editableItems = (po) => (po.items || []).map((item) => ({
  itemName: item.itemName,
  departmentId: item.departmentId ? String(item.departmentId) : '',
  department: item.department || item.Department?.name || '',
  employeeName: item.employeeName || '',
  quantity: Number(item.quantity) || 0,
  unitPrice: Number(item.unitPrice) || 0,
  gstRate: Number(item.gstRate) || 0,
}));

const PO_TERMS = [
  ['GST & INVOICING', 'VALID GSTIN AND PROPER HSN/SAC CODES ARE MANDATORY ON THE FINAL INVOICE.'],
  ['DELIVERY', 'MATERIALS MUST BE DELIVERED TO THE COMMITTED CARGO CARE LIMITED, MAHIPALPUR OFFICE DURING STANDARD WORKING HOURS.'],
  ['PAYMENT TERMS', 'PAYMENT WILL BE PROCESSED UPON SUCCESSFUL MATERIAL VERIFICATION AND INVOICE SUBMISSION, SUBJECT TO AGREED CREDIT TERMS.'],
  ['REJECTIONS', 'DEFECTIVE OR NON-COMPLIANT ITEMS WILL BE REJECTED; RETURN FREIGHT WILL BE BORNE BY THE VENDOR.'],
];

function poProblem(formData, items, draft) {
  if (!formData.vendorId) return 'Select the vendor';
  if (draft.item.itemName) return 'Add the item in the entry line to the list (Add Item / Update Item) or clear it';
  if (!items.length) return 'Add at least one item';
  const itemMessage = items.map((item, index) => {
    const problem = poItemProblem(item);
    return problem && `Item ${index + 1}: ${problem}`;
  }).find(Boolean);
  if (itemMessage) return itemMessage;
  return formData.justification ? '' : 'Remarks are required';
}

function PoTerms() {
  return (
    <Notice tone="warning" title="TERMS & CONDITIONS" className="tw:text-foreground">
      <ul className="tw:m-0 tw:pl-5 tw:text-[11px] tw:leading-normal tw:text-muted-foreground">
        {PO_TERMS.map(([heading, text]) => <li key={heading}><b>{heading}:</b> {text}</li>)}
      </ul>
      <i className="tw:text-[11px] tw:font-medium tw:text-muted-foreground">* NOTE: ALL DISPUTES ARE SUBJECT TO DELHI JURISDICTION ONLY.</i>
    </Notice>
  );
}

const NEW_PO_FORM = { vendorId: '', branch: DEFAULT_BRANCH, category: 'IT Assets', priority: 'Normal', justification: '' };

/**
 * The Create New PO form. With editPo ({ id, poNumber }) it loads that PO, fills every field and saves the changes
 * with "Modify PO" instead (the server then sends a new approval request); onEditSaved / onCancelEdit leave edit mode.
 * With forTicketId (opened from a Help Desk ticket) a new PO starts with the ticket's branch, a fitting category
 * and remarks naming the ticket; once it is saved the PO is put on the ticket and onTicketPoSaved(ticketId) is called.
 */
export default function AdvancedPO({ editPo = null, forTicketId = null, onEditSaved, onCancelEdit, onTicketPoSaved, onLeaveTicket }) {
  const editing = Boolean(editPo);
  const [vendors, setVendors] = useState([]);
  const [showVendorModal, setShowVendorModal] = useState(false);
  const [formData, setFormData] = useState(NEW_PO_FORM);
  const [items, setItems] = useState([]);
  const [itemDraft, setItemDraft] = useState(newItemDraft);
  const [quoteFile, setQuoteFile] = useState(null);
  const [currentQuotePath, setCurrentQuotePath] = useState('');
  const [loadingPo, setLoadingPo] = useState(editing);
  const [saving, setSaving] = useState(false);
  const [branches, setBranches] = useState([]);
  const [departments, setDepartments] = useState([]);
  // the Help Desk ticket this PO is for, once it is read
  const [ticket, setTicket] = useState(null);

  useEffect(() => {
    if (!forTicketId) return;
    helpdeskApi.ticket(forTicketId)
      .then((found) => {
        setTicket(found);
        const start = poFormForTicket(found);
        setFormData((current) => ({ ...current, ...start, branch: start.branch || current.branch }));
      })
      .catch((error) => toast.error(errorMessage(error) || 'Could not read the ticket this PO is for'));
  }, [forTicketId]);

  const loadVendors = async () => {
    try {
      setVendors(await purchaseApi.vendors());
    } catch (error) {
      console.error(errorMessage(error));
    }
  };

  useEffect(() => {
    const loadBranches = async () => {
      try {
        const list = poBranches(branchRows(await purchaseApi.companyBranches()));
        setBranches(list);
        // an edited PO keeps its own branch
        if (list.length && !editing) setFormData((current) => (current.branch === DEFAULT_BRANCH ? { ...current, branch: list[0].branchName } : current));
      } catch (error) {
        console.error('Failed to fetch branches', errorMessage(error));
      }
    };
    const loadDepartments = async () => {
      try {
        const list = await purchaseApi.departments();
        setDepartments(Array.isArray(list) ? list : []);
      } catch (error) {
        console.error('Failed to fetch departments', errorMessage(error));
      }
    };
    loadVendors();
    loadBranches();
    loadDepartments();
  }, []);

  useEffect(() => {
    if (!editing) return;
    const loadPoToEdit = async () => {
      try {
        const po = await purchaseApi.purchaseOrder(editPo.id);
        if (!canEditPo(po)) {
          toast.error(`${po.poNumber || 'This PO'} is ${po.status} and can no longer be changed`);
          onCancelEdit?.();
          return;
        }
        setFormData({
          vendorId: String(po.VendorID ?? po.Vendor?.id ?? ''),
          branch: po.branch || DEFAULT_BRANCH,
          category: po.category || NEW_PO_FORM.category,
          priority: po.priority || NEW_PO_FORM.priority,
          justification: po.justification || '',
        });
        setItems(editableItems(po));
        setCurrentQuotePath(po.quoteFilePath || '');
        setLoadingPo(false);
      } catch (error) {
        toast.error(errorMessage(error) || 'Could not load the PO to edit');
        onCancelEdit?.();
      }
    };
    loadPoToEdit();
  }, []);

  const setField = (name) => (value) => setFormData((current) => ({ ...current, [name]: value }));

  const poFormData = () => {
    const data = new FormData();
    ['vendorId', 'branch', 'category', 'priority', 'justification'].forEach((key) => data.append(key, formData[key]));
    data.append('items', JSON.stringify(items));
    if (quoteFile) data.append('quote', quoteFile);
    return data;
  };

  const createPo = async () => {
    setSaving(true);
    try {
      const reply = await purchaseApi.createPurchaseOrder(poFormData());
      toast.success('PO Created successfully and sent to Director!');
      // made for a Help Desk ticket: the ticket keeps the PO, and the screen goes back to it
      if (ticket && reply && reply.poId) {
        try {
          await helpdeskApi.linkPurchase(ticket.id, reply.poId);
          toast.success(`${reply.poNumber || 'The PO'} is put on ticket ${ticket.ticketNo}`);
          onTicketPoSaved?.(ticket.id);
          return;
        } catch (error) {
          toast.error(`The PO is made, but it could not be put on ticket ${ticket.ticketNo}: ${errorMessage(error) || 'try from the ticket again'}`);
        }
      }
      setFormData((current) => ({ ...current, justification: '' }));
      setItems([]);
      setItemDraft(newItemDraft());
      setQuoteFile(null);
    } catch {
      toast.error('Error creating PO');
    }
    setSaving(false);
  };

  // no new file keeps the old quotation; the server sends a new approval request and the old mail's links stop working
  const modifyPo = async () => {
    setSaving(true);
    try {
      const reply = await purchaseApi.updatePurchaseOrder(editPo.id, poFormData());
      if (reply?.success === false) {
        toast.error(reply.message || 'The PO was not changed');
        setSaving(false);
        return;
      }
      toast.success(reply?.message || 'PO modified and sent for approval again');
      setSaving(false);
      onEditSaved?.();
    } catch (error) {
      // 409: the PO was approved / rejected meanwhile - the server says why
      toast.error(errorMessage(error) || 'Error modifying PO');
      setSaving(false);
    }
  };

  const submitPo = async (event) => {
    event.preventDefault();
    const problem = poProblem(formData, items, itemDraft);
    if (problem) { toast.error(problem); return; }
    if (editing) await modifyPo();
    else await createPo();
  };

  const branchOptions = withCurrent(branches.length ? branches.map((branch) => branch.branchName) : [DEFAULT_BRANCH], formData.branch);
  const categoryOptions = withCurrent(CATEGORY_OPTIONS, formData.category);
  const vendorOptions = vendors.map((vendor) => ({ value: vendor.id, label: vendor.vendorName }));

  const grandTotal = itemsTotals(items).total;
  const poNumber = editPo?.poNumber || '';
  const submitLabel = editing ? 'Modify PO & Send for Approval' : 'Generate PO & Send for Approval';

  return (
    <>
      <form onSubmit={submitPo} className="tw:flex tw:min-w-0 tw:flex-col tw:gap-4">
        {/* action bar, like the job entry screens: what is being made on the left, its actions on the right */}
        <div className="tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:gap-2">
          <div className="tw:flex tw:min-w-0 tw:flex-col tw:gap-0.5">
            <h3 className="tw:m-0 tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:text-sm tw:font-semibold tw:text-foreground">
              {editing
                ? <><Pencil className="tw:size-3.5 tw:text-primary" /> Edit Purchase Order {poNumber}</>
                : <><FileText className="tw:size-3.5 tw:text-primary" /> New Purchase Order</>}
              <Badge variant="info" className="tw:text-[11px]">{items.length} item{items.length === 1 ? '' : 's'} | {rupees(grandTotal)}</Badge>
            </h3>
            {editing && (
              <span className="tw:text-[11px] tw:text-muted-foreground">
                Saving sends a new approval request to the Director; the links in the earlier e-mail stop working.
              </span>
            )}
          </div>
          <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
            {editing && (
              <Button size="lg" title="Stop editing - the PO stays as it was" disabled={saving} onClick={() => onCancelEdit?.()}><X /> Cancel Edit</Button>
            )}
            <Button variant="secondary" size="lg" title="Add a vendor without leaving the PO" onClick={() => setShowVendorModal(true)}><Plus /> New Vendor</Button>
            <Button type="submit" variant="default" size="lg" disabled={saving || loadingPo}><Send /> {saving ? 'Processing...' : submitLabel}</Button>
          </div>
        </div>

        {loadingPo && <Notice title={`Loading ${poNumber || 'the PO'}...`} />}
        {ticket && !editing && (
          <Notice icon={LifeBuoy} title={`This PO is for Help Desk ticket ${ticket.ticketNo}: ${ticket.subject}`}>
            <span>Once it is saved, the PO is shown on the ticket and the one who raised the ticket is told.
              {' '}<button type="button" className="tw:text-primary tw:underline" onClick={() => { setTicket(null); onLeaveTicket?.(); }}>Make a PO that is not for this ticket</button>
            </span>
          </Notice>
        )}

        {/* four short boxes: each label right beside its box (the 5-column field grid left a wide gap after the labels) */}
        <Section title="PO Details" bodyClassName="tw:grid tw:grid-cols-1 tw:gap-x-6 tw:gap-y-2 tw:md:grid-cols-2 tw:xl:grid-cols-4">
          <Field label="Vendor" required labelWidth={PO_LABEL_WIDTH}>
            <SelectBox required className="tw:w-full" placeholder="-- Select --" value={formData.vendorId} options={vendorOptions} onValueChange={setField('vendorId')} />
          </Field>
          <Field label="Branch" labelWidth={PO_LABEL_WIDTH}><SelectBox className="tw:w-full" value={formData.branch} options={branchOptions} onValueChange={setField('branch')} /></Field>
          <Field label="Category" labelWidth={PO_LABEL_WIDTH}><SelectBox className="tw:w-full" value={formData.category} options={categoryOptions} onValueChange={setField('category')} /></Field>
          <Field label="Priority" labelWidth={PO_LABEL_WIDTH}><SelectBox className="tw:w-full" value={formData.priority} options={PRIORITY_OPTIONS} onValueChange={setField('priority')} /></Field>
        </Section>

        <Section title="Items *">
          <POItemsEditor items={items} onItemsChange={setItems} draft={itemDraft} onDraftChange={setItemDraft} departments={departments} />
        </Section>

        <Section title="Quotation & Remarks" bodyClassName={fieldGridClass()}>
          <div className="tw:flex tw:min-w-0 tw:flex-col tw:justify-end tw:gap-1 tw:pt-2">
            <FilePicker file={quoteFile} onFile={setQuoteFile} buttonLabel="Quotation (PDF / Image)"
              emptyText={currentQuotePath ? 'Keeping the current quotation' : 'No quotation attached'} />
            {currentQuotePath && (
              <span className="tw:text-[11px] tw:text-muted-foreground">
                <a href={currentQuotePath} target="_blank" rel="noreferrer" className="tw:text-primary tw:underline">View current quotation</a>
                {quoteFile ? ' - the new file replaces it' : ''}
              </span>
            )}
          </div>
          <Field label="Remarks" required className={gridSpan(4)}>
            <Textarea required rows={3} data-allow-text="" value={formData.justification} onChange={(event) => setField('justification')(event.target.value)} />
          </Field>
        </Section>

        <PoTerms />
      </form>

      <QuickVendorModal open={showVendorModal} onClose={() => setShowVendorModal(false)}
        onAdded={() => { loadVendors(); setShowVendorModal(false); }} />
    </>
  );
}

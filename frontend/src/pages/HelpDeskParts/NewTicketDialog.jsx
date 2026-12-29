// Raising a ticket: IT or Admin, the category, how urgent, what the problem is, a photo or screenshot and, when it
// is about a machine, the asset.
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Paperclip, Search, X } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Button, Field, FileButton, Input, Modal, SelectBox, Textarea } from '@/components/ui';
import { BranchInput } from '../PurchaseParts/AssetMoreDialogs';
import { helpdeskApi } from './helpdeskApi';
import { PRIORITY_OPTIONS, TYPE_OPTIONS, categoryOptions } from './helpdeskText';

const MAX_FILES = 6;
const assetOption = (asset) => ({ value: String(asset.id), label: `${asset.tag} - ${asset.name}${asset.assignedTo ? ` (${asset.assignedTo})` : ''}` });

// presetAsset: the asset the ticket is about, when it is raised from the My Assets tab
export default function NewTicketDialog({ categories, defaultBranch, presetAsset, onClose, onSaved }) {
  const [form, setForm] = useState({ type: 'IT', categoryId: '', priority: 'NORMAL', subject: '', description: '', assetId: presetAsset ? String(presetAsset.id) : '', branch: defaultBranch || '' });
  const [files, setFiles] = useState([]);
  const [assets, setAssets] = useState([]);
  const [assetSearch, setAssetSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));

  // the user's own assets first: the laptop or printer he sits at is the likely one
  // the asset already chosen stays in the list whatever the search finds
  const withPreset = (list) => (presetAsset && !list.some((asset) => asset.id === presetAsset.id) ? [presetAsset, ...list] : list);
  const findAssets = (search) => helpdeskApi.assets(search).then((list) => setAssets(withPreset(list))).catch(() => setAssets(withPreset([])));
  useEffect(() => { findAssets(''); }, []);

  const addFiles = (picked) => {
    const next = [...files, ...picked].slice(0, MAX_FILES);
    if (files.length + picked.length > MAX_FILES) toast.error(`Only ${MAX_FILES} files can go on one ticket`);
    setFiles(next);
  };
  const save = async () => {
    if (!form.categoryId) { toast.error('Choose the category'); return; }
    if (!form.subject.trim()) { toast.error('Write in one line what the problem is'); return; }
    setSaving(true);
    try {
      const ticket = await helpdeskApi.create(form, files);
      toast.success(`${ticket.ticketNo} raised`);
      onSaved(ticket);
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not raise the ticket');
      setSaving(false);
    }
  };

  return (
    <Modal open title="New Ticket" description="Tell the IT or Admin team what is wrong - they are told at once." width={620} closeOnOutside={false} onClose={onClose}
      footer={<Button variant="default" className="tw:w-full" disabled={saving} onClick={save}>{saving ? 'Raising...' : 'Raise Ticket'}</Button>}>
      <div className="tw:flex tw:flex-col tw:gap-3">
        <div className="tw:grid tw:grid-cols-1 tw:gap-3 tw:sm:grid-cols-3">
          <Field label="For" layout="col">
            <SelectBox options={TYPE_OPTIONS} value={form.type} onValueChange={(value) => setForm((current) => ({ ...current, type: value || 'IT', categoryId: '' }))} />
          </Field>
          <Field label="Category" layout="col" required>
            <SelectBox options={categoryOptions(categories, form.type)} value={form.categoryId} onValueChange={set('categoryId')} placeholder="Choose..." required />
          </Field>
          <Field label="Priority" layout="col">
            <SelectBox options={PRIORITY_OPTIONS} value={form.priority} onValueChange={(value) => set('priority')(value || 'NORMAL')} />
          </Field>
        </div>
        <Field label="Problem in one line" layout="col" required>
          <Input required maxLength={200} placeholder="PRINTER NOT PRINTING, AC NOT COOLING ..." value={form.subject} onChange={(event) => set('subject')(event.target.value.toUpperCase())} />
        </Field>
        <Field label="Details (optional)" layout="col">
          <Textarea className="tw:min-h-[90px]" placeholder="What happens, since when, what you already tried" value={form.description} onChange={(event) => set('description')(event.target.value.toUpperCase())} />
        </Field>
        <div className="tw:grid tw:grid-cols-1 tw:gap-3 tw:sm:grid-cols-2">
          <Field label="Asset (optional)" layout="col" hint="Your own assets are listed; search for any other">
            <SelectBox clearable options={assets.map(assetOption)} value={form.assetId} onValueChange={set('assetId')} placeholder="No asset" emptyText="No asset found - search for it" />
          </Field>
          <Field label="Find another asset" layout="col">
            <div className="tw:flex tw:gap-1.5">
              <Input placeholder="TAG, NAME, SERIAL OR PERSON" value={assetSearch} onChange={(event) => setAssetSearch(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); findAssets(assetSearch.trim()); } }} />
              <Button title="Search the assets" aria-label="Search the assets" onClick={() => findAssets(assetSearch.trim())}><Search /></Button>
            </div>
          </Field>
        </div>
        <Field label="Branch" layout="col"><BranchInput value={form.branch} onValueChange={set('branch')} /></Field>
        <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
          <FileButton accept="image/*,application/pdf" multiple onFiles={addFiles}><Paperclip /> Add photo / screenshot / PDF</FileButton>
          {files.map((file, index) => (
            <span key={`${file.name}-${index}`} className="tw:flex tw:items-center tw:gap-1 tw:rounded-sm tw:border tw:border-border tw:bg-background tw:px-1.5 tw:py-0.5 tw:text-[11px] tw:normal-case">
              {file.name}
              <button type="button" aria-label={`Remove ${file.name}`} className="tw:text-muted-foreground tw:hover:text-destructive" onClick={() => setFiles(files.filter((one, at) => at !== index))}><X className="tw:size-3" /></button>
            </span>
          ))}
        </div>
      </div>
    </Modal>
  );
}

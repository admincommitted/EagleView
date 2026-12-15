// Groups the way iCAFFE has it: one tree of account groups. Right-click a group (or press Space on it) for Add, Edit,
// Cut, Paste, Delete; F2 or a double-click renames it in place; a group can be dragged onto another one. Add and Edit
// open the "Node Details" window. A group under another one always carries its parent's Group Type and Sub Type.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, RotateCcw, Save } from 'lucide-react';
import { cn } from '@/lib/utils';
import { errorMessage } from '@/services/axiosInstance';
import { askConfirm } from '@/components/common/askConfirm';
import { Button, Checkbox, Input, Label, Modal, SelectBox } from '@/components/ui';
import { ActionBar, Box, Btn, Field, lookup } from '../../ui';
import { accountsApi } from '../../accountsApi';

const INDENT_PX = 18;
const ROOT = { id: 0, name: 'Root' };
// [value kept with the group, name on the screen]
const GROUP_TYPES = [{ value: 'Assets', label: 'Asset' }, { value: 'Liabilities', label: 'Liabilities' }, { value: 'Income', label: 'Income' }, { value: 'Expenses', label: 'Expense' }];
const SUB_TYPES = ['None', 'Airline', 'OtherIata', 'SubAgent', 'Shipper', 'Tieup', 'Employee', 'OtherParty', 'Shipline', 'Bank', 'Cash', 'Journal', 'Others', 'Expense', 'Income', 'UnderBalSheet'];
const ADD_ORDERS = [{ value: 'begin', label: 'At Beginning' }, { value: 'end', label: 'At End' }];
const TICKS = [['isPrimary', 'Is Primary'], ['isEditable', 'Editable'], ['affectsProfit', 'Affects Profit'], ['toTally', 'To Tally'], ['tallyAlter', 'Tally(Alter)']];
const MENU = ['Add', 'Edit', 'Cut', 'Paste', 'Delete', 'Cancel'];
const isOn = (value) => Boolean(Number(value));

// ---------------------------------------------------------------- Node Details (Add / Edit)
function NodeDetails({ details, onChange, onOk, onClose, message }) {
  const underParent = Boolean(details.parentId);
  const set = (key, value) => onChange({ ...details, [key]: value });
  return (
    <Modal
      open onClose={onClose} width={520} title="Node Details" closeOnOutside={false}
      footer={<><Button variant="success" onClick={onOk}>OK</Button><Button onClick={onClose}>Close</Button></>}
    >
      <div className="tw:grid tw:grid-cols-1 tw:gap-3 tw:sm:grid-cols-2">
        <Field label="Group Name" required span={2}>
          <Input id="gd-name" data-allow-text="" autoFocus value={details.name} onChange={(event) => set('name', event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') onOk(); }} />
        </Field>
        <Field label="Parent Group"><Input id="gd-parent" readOnly tabIndex={-1} value={details.parentName} className="tw:bg-muted" /></Field>
        <Field label="Add Order">
          <SelectBox id="gd-order" options={ADD_ORDERS} value={details.addOrder} onValueChange={(value) => set('addOrder', value)} disabled={Boolean(details.id)} />
        </Field>
        <Field label="Group Type">
          <SelectBox id="gd-type" options={GROUP_TYPES} value={details.nature} onValueChange={(value) => set('nature', value)} disabled={underParent} />
        </Field>
        <Field label="Sub Type">
          <SelectBox id="gd-subtype" options={SUB_TYPES} value={details.subType} onValueChange={(value) => set('subType', value)} disabled={underParent} />
        </Field>
        <div className="tw:flex tw:flex-wrap tw:gap-x-4 tw:gap-y-1.5 tw:sm:col-span-2">
          {TICKS.map(([key, label]) => (
            <Label key={key} className="tw:cursor-pointer">
              <Checkbox id={'gd-' + key} checked={isOn(details[key])} onCheckedChange={(checked) => set(key, checked === true ? 1 : 0)} /> {label}
            </Label>
          ))}
        </div>
        {message && <div className="tw:text-entry tw:font-bold tw:text-destructive tw:sm:col-span-2">{message}</div>}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- the tree
function GroupNode({ group, depth, tree }) {
  const children = tree.childrenOf(group.id);
  const isOpen = tree.open[group.id];
  const isRoot = group.id === ROOT.id;
  const selected = tree.selectedId === group.id;
  return (
    <>
      <div
        role="treeitem" aria-selected={selected} aria-level={depth + 1} aria-expanded={children.length ? Boolean(isOpen) : undefined}
        draggable={!isRoot && tree.renamingId !== group.id}
        onDragStart={(event) => { event.dataTransfer.setData('text/plain', String(group.id)); tree.setDraggedId(group.id); }}
        onDragOver={(event) => { if (tree.draggedId && tree.draggedId !== group.id) event.preventDefault(); }}
        onDrop={(event) => { event.preventDefault(); tree.moveUnder(tree.draggedId, group); tree.setDraggedId(null); }}
        onClick={() => tree.select(group.id)}
        onDoubleClick={() => { if (!isRoot) tree.startRename(group); }}
        onContextMenu={(event) => { event.preventDefault(); tree.openMenu(group, event.clientX, event.clientY); }}
        style={{ '--indent': 6 + depth * INDENT_PX + 'px' }}
        className={cn('tw:flex tw:cursor-pointer tw:items-center tw:gap-1 tw:py-1 tw:pr-2 tw:pl-(--indent) tw:text-[11.5px]', selected ? 'tw:bg-accent tw:font-bold' : 'tw:hover:bg-accent/50', tree.cutId === group.id && 'tw:opacity-50')}
      >
        <span onClick={(event) => { event.stopPropagation(); tree.toggle(group.id); }} className="tw:inline-flex tw:w-3.5 tw:text-muted-foreground">
          {children.length ? (isOpen ? <ChevronDown className="tw:size-3" /> : <ChevronRight className="tw:size-3" />) : null}
        </span>
        {tree.renamingId === group.id ? (
          <Input
            aria-label="Rename group" data-allow-text="" autoFocus value={tree.renameText} className="tw:max-w-[320px]"
            onChange={(event) => tree.setRenameText(event.target.value)} onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => { event.stopPropagation(); if (event.key === 'Enter') tree.finishRename(); if (event.key === 'Escape') tree.dropRename(); }}
            onBlur={tree.leaveRename}
          />
        ) : (
          <span className={cn('tw:truncate', depth <= 1 && !isRoot && 'tw:font-extrabold tw:text-head')}>{group.name}</span>
        )}
      </div>
      {isOpen && children.map((child) => <GroupNode key={child.id} group={child} depth={depth + 1} tree={tree} />)}
    </>
  );
}

export function GroupsScreen() {
  const [groups, setGroups] = useState([]);
  const [open, setOpen] = useState({ [ROOT.id]: true });
  const [selectedId, setSelectedId] = useState(null);
  const [menu, setMenu] = useState(null);
  const [details, setDetails] = useState(null);
  const [detailsMessage, setDetailsMessage] = useState('');
  const [cutId, setCutId] = useState(null);
  const [draggedId, setDraggedId] = useState(null);
  const [renamingId, setRenamingId] = useState(null);
  const [renameText, setRenameText] = useState('');
  const [message, setMessage] = useState('');
  const treeRef = useRef(null);

  const load = async () => {
    try {
      setGroups(await accountsApi.mastersGroupsTree());
    } catch (error) {
      setMessage('Not loaded: ' + errorMessage(error));
    }
  };
  useEffect(() => { load(); }, []);

  const byId = useMemo(() => new Map(groups.map((group) => [group.id, group])), [groups]);
  const childrenOf = (id) => groups.filter((group) => (group.parentId || ROOT.id) === id);
  const isUnder = (group, ancestorId) => { let current = group; let depth = 0; while (current && depth++ < 30) { if (current.id === ancestorId) return true; current = byId.get(current.parentId); } return false; };
  const changed = async (note) => { setMessage(note); lookup('groups', true); lookup('ledgers', true); await load(); };
  const failed = (error) => setMessage('Not saved: ' + errorMessage(error));

  // ---- Node Details
  const addUnder = (parent) => {
    const top = parent.id === ROOT.id;
    setDetailsMessage('');
    setDetails({ name: '', parentId: top ? '' : parent.id, parentName: parent.name, addOrder: 'end', nature: top ? 'Assets' : parent.nature, subType: top ? 'None' : parent.subType || 'None', isPrimary: top ? 1 : 0, isEditable: 1, affectsProfit: 0, toTally: 0, tallyAlter: 0 });
  };
  const edit = (group) => {
    const parent = byId.get(group.parentId);
    setDetailsMessage('');
    setDetails({ ...Object.fromEntries(TICKS.map(([key]) => [key, isOn(group[key]) ? 1 : 0])), id: group.id, name: group.name, parentId: group.parentId || '', parentName: parent ? parent.name : ROOT.name, addOrder: 'end', nature: group.nature, subType: group.subType || 'None' });
  };
  const saveDetails = async () => {
    if (!details.name.trim()) { setDetailsMessage('Enter Group Name.'); return; }
    try {
      if (details.id) await accountsApi.mastersUpdateGroup(details.id, details); else await accountsApi.mastersCreateGroup(details);
      if (details.parentId) setOpen((current) => ({ ...current, [details.parentId]: true }));
      setDetails(null);
      await changed(details.id ? 'Updated' : 'Saved');
    } catch (error) {
      setDetailsMessage(errorMessage(error));
    }
  };

  // ---- rename in place: Enter keeps, Esc drops
  const startRename = (group) => { setRenamingId(group.id); setRenameText(group.name); };
  // the keys go on working on the tree after a rename ends (F2 again, Space for the menu)
  const backToTree = () => { if (treeRef.current) treeRef.current.focus(); };
  const leaveRename = () => setRenamingId(null);
  const dropRename = () => { setRenamingId(null); backToTree(); };
  const finishRename = async () => {
    const group = byId.get(renamingId);
    setRenamingId(null);
    backToTree();
    if (!group || !renameText.trim() || renameText.trim() === group.name) return;
    try { await accountsApi.mastersUpdateGroup(group.id, { name: renameText.trim() }); await changed('Updated'); } catch (error) { failed(error); }
  };

  // ---- move (drag, or Cut and Paste) and delete
  const moveUnder = async (groupId, target) => {
    const group = byId.get(groupId);
    if (!group || group.id === target.id) return;
    if (isUnder(target, group.id)) { setMessage('Cannot move a node to a sub node.'); return; }
    try {
      await accountsApi.mastersUpdateGroup(group.id, { parentId: target.id === ROOT.id ? '' : target.id });
      setOpen((current) => ({ ...current, [target.id]: true }));
      setCutId(null);
      await changed('Updated');
    } catch (error) {
      failed(error);
    }
  };
  const remove = async (group) => {
    if (!(await askConfirm({ title: 'Delete group', message: 'Delete group "' + group.name + '"?', okLabel: 'Delete', tone: 'danger' }))) return;
    try { await accountsApi.mastersDeleteGroup(group.id); setSelectedId(null); await changed('Deleted'); } catch (error) { setMessage('Not deleted: ' + errorMessage(error)); }
  };

  const choose = (action, group) => {
    setMenu(null);
    const isRoot = group.id === ROOT.id;
    if (action === 'Add') addUnder(group);
    if (action === 'Edit' && !isRoot) edit(group);
    if (action === 'Cut' && !isRoot) { setCutId(group.id); setMessage(''); }
    if (action === 'Paste' && cutId) moveUnder(cutId, group);
    if (action === 'Delete' && !isRoot) remove(group);
  };
  const menuAllows = (action, group) => {
    if (action === 'Paste') return Boolean(cutId) && cutId !== group.id;
    return group.id !== ROOT.id || ['Add', 'Cancel'].includes(action);
  };

  // the tree top to bottom, as "Save" sends it
  const orderedIds = () => { const ids = []; const walk = (id) => childrenOf(id).forEach((group) => { ids.push(group.id); walk(group.id); }); walk(ROOT.id); return ids; };
  const saveOrder = async () => {
    try { await accountsApi.mastersSaveGroupOrder(orderedIds()); await changed('Saved'); } catch (error) { failed(error); }
  };
  const clear = () => { setSelectedId(null); setCutId(null); setMenu(null); setRenamingId(null); setMessage(''); load(); };

  const onTreeKey = (event) => {
    const group = selectedId === ROOT.id ? ROOT : byId.get(selectedId);
    if (!group || renamingId) return;
    const control = event.ctrlKey || event.metaKey;
    if (event.key === 'F2' && group.id !== ROOT.id) { event.preventDefault(); startRename(group); }
    else if (event.key === ' ') { event.preventDefault(); const box = treeRef.current.getBoundingClientRect(); setMenu({ group, x: box.left + 60, y: box.top + 40 }); }
    else if (control && event.key.toLowerCase() === 'x' && group.id !== ROOT.id) { event.preventDefault(); setCutId(group.id); }
    else if (control && event.key.toLowerCase() === 'v' && cutId) { event.preventDefault(); moveUnder(cutId, group); }
  };

  const tree = {
    open, selectedId, cutId, draggedId, setDraggedId, renamingId, renameText, setRenameText, childrenOf, moveUnder, startRename, finishRename, dropRename, leaveRename,
    select: (id) => { setSelectedId(id); setMenu(null); },
    toggle: (id) => setOpen((current) => ({ ...current, [id]: !current[id] })),
    openMenu: (group, x, y) => { setSelectedId(group.id); setMenu({ group, x, y }); },
  };

  return (
    <div className="tw:flex tw:min-w-0 tw:flex-col tw:gap-2.5">
      <Box title="Groups" pad={0} className="tw:bg-card">
        <div ref={treeRef} role="tree" aria-label="Account groups" tabIndex={0} onKeyDown={onTreeKey} className="tw:max-h-[calc(100vh-250px)] tw:min-h-[220px] tw:overflow-auto tw:py-1 tw:outline-none">
          <GroupNode group={ROOT} depth={0} tree={tree} />
        </div>
      </Box>
      <ActionBar note={message}>
        <Btn kind="save" onClick={saveOrder} disabled={!groups.length}><Save /> Save</Btn>
        <Btn kind="clear" onClick={clear}><RotateCcw /> Clear</Btn>
      </ActionBar>
      {menu && (
        <div role="menu" aria-label={'Group ' + menu.group.name} style={{ left: menu.x, top: menu.y }} className="tw:fixed tw:z-50 tw:min-w-[120px] tw:rounded-md tw:border tw:border-border tw:bg-card tw:py-1 tw:shadow-lg">
          {MENU.map((action) => (
            <button
              key={action} type="button" role="menuitem" disabled={!menuAllows(action, menu.group)} onClick={() => choose(action, menu.group)}
              className="tw:block tw:w-full tw:px-3 tw:py-1 tw:text-left tw:text-[11.5px] tw:hover:bg-accent tw:disabled:cursor-not-allowed tw:disabled:opacity-40"
            >
              {action}
            </button>
          ))}
        </div>
      )}
      {details && <NodeDetails details={details} onChange={setDetails} onOk={saveDetails} onClose={() => setDetails(null)} message={detailsMessage} />}
    </div>
  );
}

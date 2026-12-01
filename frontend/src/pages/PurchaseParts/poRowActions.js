import { Eye, Pencil, Send, Trash2 } from 'lucide-react';
import { decisionActions, PO_DECISIONS } from './poDecisions';

export const poViewPath = (po) => `/po-view/${po.id}`;

// the server sends the approval request again only for a PO that is still waiting (it refuses Approved / Rejected / Draft)
const canResend = (po) => po.status === 'Pending Approval';
const canDelete = (po) => po.status === 'Pending Approval' || po.status === 'Draft';
// a PO can be changed until the Director approves or rejects it (the server refuses the rest)
export const canEditPo = (po) => ['Pending Approval', 'Hold', 'Draft'].includes(po.status);

const MENU_TONES = { success: 'success', destructive: 'danger' };

/**
 * What can be done with one PO row besides viewing it. Each action: { key, label (short, for a button),
 * menuLabel (for a menu), title (tooltip), icon, variant (button), tone (menu), onSelect }.
 * An admin or a Director decides (approve / reject / hold); everyone else edits, resends or deletes his own waiting PO.
 * The Director does not make POs, so he gets no Edit.
 */
export function poRowActions(po, { canDecide, isDirector, onDecide, onEdit, onResend, onDelete }) {
  const actions = [];
  if (!isDirector && onEdit && canEditPo(po)) {
    actions.push({
      key: 'edit', label: 'Edit', menuLabel: 'Edit', icon: Pencil, variant: 'secondary',
      title: 'Change this PO before the director decides', onSelect: () => onEdit(po),
    });
  }
  if (canDecide) {
    actions.push(...decisionActions(po, (decision) => decision.verb).map((decision) => ({
      ...decision,
      menuLabel: PO_DECISIONS[decision.key].buttonLabel,
      title: `${PO_DECISIONS[decision.key].buttonLabel} ${po.poNumber}`,
      tone: MENU_TONES[decision.variant],
      onSelect: () => onDecide(po, decision.key),
    })));
  }
  if (!isDirector && canResend(po)) {
    actions.push({
      key: 'resend', label: 'Resend', menuLabel: 'Resend to Director', icon: Send, variant: 'success', tone: 'success',
      title: 'Send the approval request to the Director again (e-mail & WhatsApp)', onSelect: () => onResend(po),
    });
  }
  if (!isDirector && canDelete(po)) {
    actions.push({
      key: 'delete', label: 'Delete', menuLabel: 'Delete PO', icon: Trash2, variant: 'destructive', tone: 'danger',
      title: `Delete ${po.poNumber}`, onSelect: () => onDelete(po),
    });
  }
  return actions;
}

/** The labelled items of a row's menu (Actions button / right-click): View and Edit, the decisions, then resend, then delete. */
export function poMenuItems(po, actions, { onView } = {}) {
  const items = [{ heading: `PO ${po.poNumber || ''}` }];
  if (onView) items.push({ label: 'View PO', icon: Eye, onSelect: () => onView(po) });
  actions.forEach((action, index) => {
    const startsGroup = index === 0
      ? Boolean(onView) && action.key !== 'edit'
      : actions[index - 1].key === 'edit' || action.key === 'resend' || action.key === 'delete';
    if (startsGroup) items.push({ separator: true });
    items.push({ label: action.menuLabel, icon: action.icon, tone: action.tone, title: action.title, onSelect: action.onSelect });
  });
  return items;
}

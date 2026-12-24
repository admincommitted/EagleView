import toast from 'react-hot-toast';
import { Check, Plus, Star } from 'lucide-react';
import { ActionMenu, Button } from '@/components/ui';
import { MARKS_LIMIT, MARKS_TEXTS, addMarksText, hasMarksText, removeMarksText } from '@/utils/exportMarks';
import { claimsRodtep, isRosctlItem } from '../Schemes/schemeUtils';

/** What the items of the job claim; null while there are none. */
export const claimsOf = (items) => ((items || []).length
  ? { rodtep: items.some(claimsRodtep), rosctl: items.some(isRosctlItem) }
  : null);

// The list of ready texts beside the Marks & Numbers box. A star marks what fits the items of this job, a tick what the
// box already has (picking it again takes it out). The list stays open, so both can be picked.
export default function MarksTextMenu({ exportData, items, setMarks }) {
  const marks = exportData.autoField_16 || '';
  const claims = claimsOf(items);

  const pick = (entry) => (event) => {
    event.preventDefault();
    if (hasMarksText(marks, entry)) {
      const without = removeMarksText(marks, entry);
      if (without === null) toast('This text was typed by hand - change it in the box', { icon: 'ℹ️' });
      else setMarks(without);
      return;
    }
    const next = addMarksText(marks, entry);
    if (next === null) toast.error(`No room: the Shipping Bill takes ${MARKS_LIMIT} characters, the box has ${marks.length}`);
    else setMarks(next);
  };

  const menuItems = MARKS_TEXTS.map((entry) => {
    const isIn = hasMarksText(marks, entry);
    const isSuggested = Boolean(claims?.[entry.key]);
    return {
      label: entry.label, description: entry.text, onSelect: pick(entry), tone: isIn ? 'success' : 'accent',
      icon: isIn ? Check : isSuggested ? Star : Plus, note: isIn ? 'added' : isSuggested ? 'suggested' : '',
    };
  });

  return (
    <ActionMenu align="end" className="tw:max-w-[min(92vw,620px)]" items={menuItems}
      trigger={<Button title="Pick a ready text (RoDTEP, RoSCTL) for the Marks & Numbers"><Plus /> Add text</Button>} />
  );
}

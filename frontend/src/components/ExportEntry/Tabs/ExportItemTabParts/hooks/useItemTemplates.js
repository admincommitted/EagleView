import toast from 'react-hot-toast';
import { askText } from '@/components/common/askConfirm';
import { errorMessage } from '@/services/axiosInstance';
import { fieldsFromTemplate, templateFromItem } from '@/utils/exportItemForm';
import { exportEntryApi } from '../../../exportEntryApi';

const NAME_LENGTH = 120;
const nameOf = (template) => String(template.templateName || '').trim();

async function exportTemplates() {
  const answer = await exportEntryApi.itemTemplates();
  const list = Array.isArray(answer) ? answer : answer?.data || [];
  return list.filter((template) => template.jobType === 'SB').sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
}

// Masters > Item Template from the Items form: "Add In Template" keeps the item under its description when it is saved,
// "Templates" fills the form from a kept one
export default function useItemTemplates({ setFormData, markFormTouched }) {
  const keepAsTemplate = async (item) => {
    const templateName = String(item.desc || item.ritc || '').trim().slice(0, NAME_LENGTH);
    const template = { templateName, jobType: 'SB', jsonPayload: JSON.stringify(templateFromItem(item)) };
    try {
      const same = (await exportTemplates()).find((saved) => nameOf(saved).toUpperCase() === templateName.toUpperCase());
      if (same) await exportEntryApi.updateItemTemplate(same.id, template);
      else await exportEntryApi.addItemTemplate(template);
      toast.success(`Item template "${templateName}" ${same ? 'updated' : 'saved'}`);
    } catch (error) {
      toast.error(`The item is saved, but not its template: ${errorMessage(error)}`);
    }
  };

  const fillFromTemplate = async () => {
    try {
      const templates = await exportTemplates();
      if (!templates.length) {
        toast('No item template yet - tick Add In Template on an item and save it', { icon: 'ℹ️' });
        return;
      }
      const picked = await askText({
        title: 'Item templates',
        message: 'The template fills this form. Quantity and rate stay as they are.',
        label: `Item template (${templates.length})`,
        choices: templates.map((template) => ({ value: String(template.id), label: nameOf(template) })),
        okLabel: 'Fill the form',
      });
      if (!picked) return;
      const template = templates.find((saved) => String(saved.id) === String(picked));
      const fields = template && fieldsFromTemplate(template.jsonPayload);
      if (!fields) {
        toast.error('This template is empty - check it in Masters > Item Template');
        return;
      }
      markFormTouched();
      setFormData((form) => ({ ...form, ...fields }));
      toast.success(`Filled from template "${nameOf(template)}"`);
    } catch (error) {
      toast.error(`Could not read the item templates: ${errorMessage(error)}`);
    }
  };

  return { keepAsTemplate, fillFromTemplate };
}

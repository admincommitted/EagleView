import { capitalsWhileTyping } from '@/utils/capitalTyping';
import useExportItemTab from './ExportItemTabParts/useExportItemTab';
import ItemListSection from './ExportItemTabParts/sections/ItemListSection';
import ItemFormSection from './ExportItemTabParts/sections/ItemFormSection';
import ItemPopups from './ExportItemTabParts/sections/ItemPopups';

export default function ExportItemTab() {
  const ctx = useExportItemTab();
  const touch = ctx.markFormTouched;
  // what is typed is made capitals first, then counted as a change of the form
  const typed = (event) => {
    capitalsWhileTyping(event);
    touch(event);
  };
  return (
    <div
      className="tw:relative tw:flex tw:h-full tw:min-w-0 tw:flex-col tw:gap-2 tw:overflow-y-auto tw:pr-2"
      onChangeCapture={typed} onInputCapture={touch} onClickCapture={touch} onPointerDownCapture={touch} onKeyDownCapture={touch}
    >
      <ItemPopups ctx={ctx} />
      <ItemListSection ctx={ctx} />
      <ItemFormSection ctx={ctx} />
    </div>
  );
}

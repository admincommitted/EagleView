import { Fragment } from 'react';
import { Plus } from 'lucide-react-native';
import { FormField } from '@/components/common/FormField';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import type { PoFormControl } from '@/hooks/usePoForm';
import { totalsOf } from '@/lib/purchaseText';
import { PoItemEditor } from './PoItemEditor';
import { PoItemLine, PoTotals } from './PoItemLine';

/** The items of a PO in its form: one at a time is open for typing, the others are lines. */
export function PoItemsField({ control }: { control: PoFormControl }) {
  const { items, openItem, errors, showItem, removeItem } = control;
  const totals = totalsOf(items);
  // another item is not touched while one is open, so that nothing typed is lost
  const isFree = openItem === null;
  const editor = openItem && (
    <PoItemEditor
      draft={openItem.draft}
      isNew={openItem.index === null}
      canCancel={items.length > 0}
      control={control}
    />
  );

  return (
    <FormField label={`Items (${items.length})`} error={errors.items}>
      {items.map((item, index) =>
        openItem?.index === index ? (
          <Fragment key={index}>{editor}</Fragment>
        ) : (
          <PoItemLine
            key={index}
            item={item}
            onEdit={isFree ? () => showItem(index) : undefined}
            onRemove={isFree ? () => removeItem(index) : undefined}
          />
        ),
      )}
      {openItem?.index === null && editor}
      {isFree && (
        <Button icon={Plus} variant="secondary" size="sm" onPress={() => showItem(null)}>
          <Text>Add item</Text>
        </Button>
      )}
      {items.length > 0 && <PoTotals gst={totals.gst} total={totals.total} />}
    </FormField>
  );
}

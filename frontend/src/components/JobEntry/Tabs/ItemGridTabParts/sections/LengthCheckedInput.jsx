import { useEffect, useRef, useState } from 'react';
import { Input } from '@/components/ui';
import { beLimit } from '@/components/JobEntry/beTextLimits';

/**
 * A box of the item form whose text goes into the Bill of Entry with a fixed length.
 *
 * The item form does not hold its boxes in state - they are read when the item is saved - so this box watches its
 * own text: typing stops at `limit`, and a text that is already longer (an item read from a file, copied from an
 * older job, a long tariff description) shows red until it is shortened. Without a limit it is a plain Input.
 */
export default function LengthCheckedInput({ limit, onChange, ...props }) {
  const box = useRef(null);
  const [text, setText] = useState(String(props.defaultValue ?? ''));

  // the form also fills boxes itself (the tariff description of a picked RITC): go by what is in the box now
  useEffect(() => {
    const inTheBox = box.current ? box.current.value : '';
    if (inTheBox !== text) setText(inTheBox);
  });

  const change = (event) => {
    setText(event.target.value);
    if (onChange) onChange(event);
  };
  return <Input ref={box} {...props} onChange={change} {...beLimit(limit, text)} />;
}

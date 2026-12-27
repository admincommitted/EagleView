import { useEffect } from 'react';

// Marks every must-fill box of the export job that is still empty (data-missing="true"), so it is seen at a glance:
// an amber border with a small warning sign, the inside of the box stays white (styles/tailwind.css). The mark goes
// the moment the box is filled. It reads the screen - the boxes the forms mark as required, and the item form's
// must-fill boxes - so there is no second list to keep up to date. It changes nothing in the job.

const MARK = 'data-missing';
const SCAN_EVERY_MS = 700;
const BOXES = ':is(input, textarea, button[role="combobox"])';
const MUST_FILL = `${BOXES}[data-required="true"], [data-must-fill] ${BOXES}`;
const NOT_A_TEXT_BOX = ['checkbox', 'radio', 'hidden', 'file'];
const LOOK_AGAIN_ON = ['input', 'change', 'click', 'keyup', 'focusout'];

function isEmpty(box) {
  if (box.disabled || !box.offsetParent) return false;
  // a blank form for a new invoice says nothing until it is begun or a saved invoice is opened
  if (box.closest('[data-missing-quiet]')) return false;
  // a list box: nothing chosen yet, or still on its "Select" line
  if (box.tagName === 'BUTTON') {
    return box.hasAttribute('data-placeholder') || Boolean(box.querySelector('[data-float-placeholder]')) || box.textContent.trim() === 'Select';
  }
  if (NOT_A_TEXT_BOX.includes(box.type)) return false;
  // a locked box that is itself required (the code of a country, the NFEI category) is marked with its line; one that
  // only sits in a must-fill line (the description beside a scheme code) is not the user's to fill
  if (box.readOnly && box.getAttribute('data-required') !== 'true') return false;
  const value = String(box.value || '').trim();
  // a quantity or a rate of 0 is as good as empty
  if (box.closest('[data-must-fill="number"]')) return !(parseFloat(value) > 0);
  return value === '';
}

export function useMissingBoxMarks(rootRef) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const scan = () => {
      // the windows of the screen (Buyer, SW Info, Re-Export ...) open outside it, at the end of the page
      const places = root.offsetParent ? [root, ...document.querySelectorAll('[role="dialog"]')] : [root];
      places.forEach((place) => place.querySelectorAll(`${MUST_FILL}, [${MARK}]`).forEach((box) => {
        const isMissing = box.matches(MUST_FILL) && isEmpty(box);
        if (isMissing === (box.getAttribute(MARK) === 'true')) return;
        if (isMissing) box.setAttribute(MARK, 'true');
        else box.removeAttribute(MARK);
      }));
    };
    scan();
    const timer = setInterval(scan, SCAN_EVERY_MS);
    // typing, choosing from a list or opening another tab: look again at once, not at the next tick
    let frame = 0;
    const lookSoon = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(scan); };
    LOOK_AGAIN_ON.forEach((name) => document.addEventListener(name, lookSoon, true));
    return () => {
      clearInterval(timer);
      cancelAnimationFrame(frame);
      LOOK_AGAIN_ON.forEach((name) => document.removeEventListener(name, lookSoon, true));
      document.querySelectorAll(`[${MARK}]`).forEach((box) => box.removeAttribute(MARK));
    };
  }, [rootRef]);
}

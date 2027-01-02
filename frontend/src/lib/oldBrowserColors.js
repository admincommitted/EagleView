// EagleView's colours on an old browser.
//
// Chrome before 111 cannot read color-mix() or oklch() - Windows 7 and 8 stop at Chrome 109, and a Windows 10 PC may
// still run such a Chrome. There every soft tint of EagleView shows as the solid colour: the tabs and the section
// bands turn full blue, the open menu and the user box turn white with white text on them.
//
// On such a browser only, each of EagleView's style sheets is read once more as text, the colours the browser cannot
// work out are worked out here (utils/oldBrowserCss.js), and a copy of the sheet with plain colours stands in for
// the sheet. The copy is written again when the theme changes, and a screen that brings its own sheet later gets
// the same. A browser that mixes colours itself - every browser of the last years - is left completely alone: the
// check at the top is all that runs there.
import { colorOf, plainColors, readSheet, rootRule, writeSheet } from '../utils/oldBrowserCss.js';

const MARK = 'data-old-browser-colors';

/** Can this browser work out color-mix() and oklch() itself? */
export function browserMixesColors() {
  try {
    if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function') return true; // no way to ask: leave it be
    return CSS.supports('color', 'color-mix(in srgb, red, red)') && CSS.supports('color', 'oklch(50% 0.1 20)');
  } catch {
    return true;
  }
}

const helping = !browserMixesColors();

// <link> of a sheet -> { sheet: what readSheet() made of it, style: the copy, fonts: its @import lines, css, failed };
// null while the sheet is still being read
const sheets = new Map();
let lookedUp = new Set(); // the CSS variables the colours were last worked out from ...
let lastValues = ''; // ... and what they held then
let styleColors = new Map(); // colorForStyle() answers, until the theme changes

const rootStyle = () => getComputedStyle(document.documentElement);

let canvas = null;
/** The colour of a name only the browser knows ("teal"), as [red, green, blue, alpha]; null when it knows it not. */
function browserColor(text) {
  try {
    canvas ??= document.createElement('canvas').getContext('2d');
    const untouched = '#010203';
    canvas.fillStyle = untouched;
    canvas.fillStyle = text;
    const read = canvas.fillStyle;
    return read === untouched && text.trim().toLowerCase() !== untouched ? null : colorOf(read);
  } catch {
    return null;
  }
}

const isOwnSheet = (link) => {
  try {
    return (
      link.rel.toLowerCase().split(/\s+/).includes('stylesheet') &&
      !link.disabled &&
      !!link.href &&
      new URL(link.href, window.location.href).origin === window.location.origin
    );
  } catch {
    return false;
  }
};

const ruleCount = (sheet) => {
  try {
    return sheet.cssRules.length;
  } catch {
    return -1;
  }
};

function styleNode(css, media) {
  const node = document.createElement('style');
  node.setAttribute(MARK, '');
  if (media) node.media = media;
  node.textContent = css;
  return node;
}

/** Loaded (or given up on): a <link>, or a <style> that brings other sheets in with @import. */
const settled = (node) =>
  new Promise((done) => {
    node.addEventListener('load', done, { once: true });
    node.addEventListener('error', done, { once: true });
    setTimeout(done, 1500);
  });

/** Has the sheet brought its fonts in already (its @import lines are loaded)? */
const fontsAreIn = (link) => {
  try {
    return [...link.sheet.cssRules].some((rule) => rule.styleSheet);
  } catch {
    return false;
  }
};

/** Our copies in charge (true), or the sheets as the browser itself reads them (false). */
function show(copies) {
  sheets.forEach((entry, link) => {
    if (!entry || !link.sheet) return;
    const usable = !entry.failed && !!entry.style && !!entry.style.sheet;
    if (usable) entry.style.sheet.disabled = !copies;
    link.sheet.disabled = usable && copies;
  });
}

/** Puts the copy of one sheet on the page, right behind the sheet, so that the order of all styles stays as it is. */
function write(link, entry, css) {
  if (entry.failed || (entry.css === css && entry.style && entry.style.isConnected)) return;
  if (!entry.style) entry.style = styleNode('', link.media);
  if (!entry.style.isConnected) (entry.fonts || link).after(entry.style);
  entry.style.textContent = css;
  entry.css = css;
  // The copy must hold, rule for rule, what the sheet holds. If the browser made anything else of it, the sheet
  // itself stays in charge: colours as before are better than a screen without its styles.
  const fontRules = entry.fonts && entry.fonts.sheet ? ruleCount(entry.fonts.sheet) : 0;
  if (!entry.style.sheet || ruleCount(entry.style.sheet) + fontRules !== ruleCount(link.sheet)) {
    entry.failed = true;
    entry.style.remove();
    if (entry.fonts) entry.fonts.remove();
  }
}

const valuesNow = () => {
  const style = rootStyle();
  return [...lookedUp].map((name) => style.getPropertyValue(name)).join('|');
};

/** Works the colours out from the theme as it is now and writes the copies. */
function repaint() {
  const ready = [...sheets].filter(([link, entry]) => entry && !entry.failed && link.sheet);
  if (!ready.length) return;
  // The variables are read from the page as the browser itself has it - the sheets on, our copies off - with the
  // root colours that stand behind Tailwind's "can mix colours" test put in for the moment: an old browser never
  // sees those (--accent, --muted ...), yet other colours are built on them.
  const hidden = styleNode(rootRule(ready.flatMap(([, entry]) => entry.sheet.rootColors)));
  let texts = [];
  document.head.appendChild(hidden);
  show(false);
  try {
    const style = rootStyle();
    const names = new Set();
    const lookup = (name) => {
      names.add(name);
      return style.getPropertyValue(name);
    };
    texts = ready.map(([, entry]) => writeSheet(entry.sheet, { lookup, known: browserColor }));
    lookedUp = names;
  } finally {
    hidden.remove();
    ready.forEach(([link, entry], at) => {
      if (texts[at] !== undefined) write(link, entry, texts[at]);
    });
    show(true);
  }
  styleColors = new Map();
  lastValues = valuesNow();
}

/** Reads one sheet of EagleView and brings its copy in. */
async function take(link) {
  if (sheets.has(link) || !isOwnSheet(link) || link.hasAttribute(MARK)) return;
  sheets.set(link, null);
  try {
    if (!link.sheet) await settled(link);
    const answer = await fetch(link.href);
    if (!answer.ok) return;
    const sheet = readSheet(await answer.text(), link.href);
    if (!link.isConnected || !link.sheet) return;
    const entry = { sheet, style: null, fonts: null, css: null, failed: false };
    if (sheet.imports) {
      // the fonts come in through @import; they get a place of their own, so they are not fetched on every theme.
      // Where the page shows them already, the copy waits until they are in again: the letters must not jump to
      // another font and back. Where they never arrived (no internet), there is nothing to wait for.
      entry.fonts = styleNode(sheet.imports, link.media);
      link.after(entry.fonts);
      if (fontsAreIn(link)) await settled(entry.fonts);
    }
    sheets.set(link, entry);
    repaint();
  } catch {
    // the sheet could not be read (the network dropped): its colours stay as the browser shows them
  }
}

function forget(link) {
  const entry = sheets.get(link);
  if (entry && entry.style) entry.style.remove();
  if (entry && entry.fonts) entry.fonts.remove();
  sheets.delete(link);
}

let waiting = false;
/** The theme may have changed (its colours are variables on <html>): write the copies again if it did. */
function lookAgain() {
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(() => {
    waiting = false;
    try {
      if (valuesNow() !== lastValues) repaint();
    } catch {
      // never break the screen for a colour
    }
  });
}

/** Call once, before the first screen is drawn. Does nothing on a browser that mixes colours itself. */
export function startOldBrowserColors() {
  if (!helping) return;
  try {
    if (typeof MutationObserver === 'undefined' || typeof fetch === 'undefined') return;
    document.querySelectorAll('link[rel~="stylesheet"]').forEach(take);
    // a screen opened for the first time adds the <link> of its own sheet to <head>
    new MutationObserver((changes) => {
      changes.forEach((change) => {
        change.addedNodes.forEach((node) => {
          if (node.nodeName === 'LINK') take(node);
        });
        change.removedNodes.forEach((node) => {
          if (node.nodeName === 'LINK' && sheets.has(node)) forget(node);
        });
      });
    }).observe(document.head, { childList: true });
    new MutationObserver(lookAgain).observe(document.documentElement, { attributes: true });
  } catch {
    // colours stay as the browser shows them
  }
}

/**
 * A colour that script puts into an inline style ("color-mix(in srgb, var(--destructive) 12%, transparent)").
 * A browser that mixes colours gets the text back exactly as given; an old one gets it worked out to rgba(), or the
 * text as given when it cannot be worked out.
 */
export function colorForStyle(value) {
  if (!helping) return value;
  try {
    if (!styleColors.has(value)) {
      const style = rootStyle();
      styleColors.set(
        value,
        plainColors(value, { known: browserColor, lookup: (name) => style.getPropertyValue(name) }),
      );
    }
    return styleColors.get(value);
  } catch {
    return value;
  }
}

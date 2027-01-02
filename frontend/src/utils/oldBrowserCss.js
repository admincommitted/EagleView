// Colours for a browser that cannot mix them itself.
//
// Chrome before 111 (Windows 7 and 8 stop at Chrome 109) and the other browsers of that age know neither color-mix()
// nor oklch(). Tailwind writes every tint ("bg-primary/10", "bg-white/25") as color-mix() and keeps the full colour as
// the fallback, so on such a PC a soft tint shows as the solid colour - blue tabs, a white menu pill with white text -
// and the oklch() colours of the palette are lost altogether.
//
// The functions here only work on text: they read a style sheet, work out every colour the browser cannot, and write
// the sheet again with plain #rrggbb / rgba() in those places. Nothing else in the sheet is changed. The page itself
// is handled in lib/oldBrowserColors.js, which also decides whether the browser needs any of this.

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// ---------------------------------------------------------------------------------------------------------------
// Reading text with brackets in it
// ---------------------------------------------------------------------------------------------------------------

/** Where the quoted text that opens at `start` ends (its closing quote), or -1. */
function endOfQuote(text, start) {
  const quote = text[start];
  for (let at = start + 1; at < text.length; at += 1) {
    if (text[at] === '\\') at += 1;
    else if (text[at] === quote) return at;
  }
  return -1;
}

/** Where the bracket that opens at `open` closes, or -1. Works for ( ) and for { }; quoted text is stepped over. */
function closingOf(text, open) {
  const opening = text[open];
  const closing = opening === '(' ? ')' : '}';
  let depth = 0;
  for (let at = open; at < text.length; at += 1) {
    const letter = text[at];
    if (letter === '\\') at += 1;
    else if (letter === '"' || letter === "'") {
      at = endOfQuote(text, at);
      if (at < 0) return -1;
    } else if (letter === opening) depth += 1;
    else if (letter === closing) {
      depth -= 1;
      if (depth === 0) return at;
    }
  }
  return -1;
}

/** Splits at `separator` (one letter, or "space") wherever it stands outside brackets and quotes. */
function splitOutside(text, separator) {
  const parts = [];
  let depth = 0;
  let from = 0;
  for (let at = 0; at < text.length; at += 1) {
    const letter = text[at];
    if (letter === '\\') at += 1;
    else if (letter === '"' || letter === "'") {
      const end = endOfQuote(text, at);
      if (end < 0) break;
      at = end;
    } else if (letter === '(') depth += 1;
    else if (letter === ')') depth -= 1;
    else if (depth === 0 && (separator === 'space' ? /\s/.test(letter) : letter === separator)) {
      parts.push(text.slice(from, at));
      from = at + 1;
    }
  }
  parts.push(text.slice(from));
  return separator === 'space' ? parts.filter((part) => part !== '') : parts;
}

// ---------------------------------------------------------------------------------------------------------------
// var(--name) and var(--name, fallback)
// ---------------------------------------------------------------------------------------------------------------

/**
 * The text with every var() replaced by its value; null when one of them has neither a value nor a fallback (a
 * variable that is set on single elements only, such as the colour of one toast, cannot be known here).
 * `lookup(name)` gives the value on the page's root, or '' when there is none.
 */
function withVariables(text, lookup, depth = 0) {
  if (!text.includes('var(')) return text;
  if (depth > 12) return null;
  let result = '';
  let from = 0;
  for (;;) {
    const at = text.indexOf('var(', from);
    if (at < 0) return result + text.slice(from);
    const end = closingOf(text, at + 3);
    if (end < 0) return null;
    const [name, ...rest] = splitOutside(text.slice(at + 4, end), ',');
    const value = String((lookup && lookup(name.trim())) ?? '').trim();
    let known = value ? withVariables(value, lookup, depth + 1) : null;
    if (known === null && rest.length) known = withVariables(rest.join(','), lookup, depth + 1);
    if (known === null) return null;
    result += text.slice(from, at) + known.trim();
    from = end + 1;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// One colour: text -> [red, green, blue, alpha], each from 0 to 1
// ---------------------------------------------------------------------------------------------------------------

const WORDS = new Map([
  ['transparent', [0, 0, 0, 0]],
  ['white', [1, 1, 1, 1]],
  ['black', [0, 0, 0, 1]],
]);

const figure = (text) => {
  const value = Number.parseFloat(text);
  return Number.isFinite(value) ? value : 0; // "none" counts as nothing
};
/** "40%" of `whole`, or the plain number as it is written. */
const amount = (text, whole) => (text.endsWith('%') ? (figure(text) / 100) * whole : figure(text));

function degrees(text) {
  const value = figure(text);
  if (text.endsWith('turn')) return value * 360;
  if (text.endsWith('grad')) return value * 0.9;
  if (text.endsWith('rad')) return (value * 180) / Math.PI;
  return value;
}

// the screen's red / green / blue are not in proportion to light; OKLab works on light
const toLight = (value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const fromLight = (value) => (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055);

function toOklab([red, green, blue]) {
  const r = toLight(red);
  const g = toLight(green);
  const b = toLight(blue);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function fromOklab([lightness, a, b]) {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    fromLight(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    fromLight(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    fromLight(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

function fromHsl(hue, saturation, lightness) {
  const turn = (((hue % 360) + 360) % 360) / 30;
  const reach = saturation * Math.min(lightness, 1 - lightness);
  const channel = (offset) => {
    const position = (offset + turn) % 12;
    return lightness - reach * Math.max(-1, Math.min(position - 3, 9 - position, 1));
  };
  return [channel(0), channel(8), channel(4)];
}

function hexColor(digits) {
  const pairs = digits.length <= 4 ? [...digits].map((digit) => digit + digit) : digits.match(/../g);
  const [red, green, blue, alpha = 255] = pairs.map((pair) => Number.parseInt(pair, 16));
  return [red / 255, green / 255, blue / 255, alpha / 255];
}

/** rgb(), hsl(), oklch(), oklab() - with commas or spaces, with or without "/ alpha". */
function functionColor(name, inside) {
  const parts = inside.replace(/[,/]/g, ' ').trim().split(/\s+/);
  if (parts.length < 3 || parts.length > 4) return null;
  const alpha = parts[3] === undefined ? 1 : clamp(amount(parts[3], 1), 0, 1);
  const inGamut = (channels) => [...channels.map((value) => clamp(value, 0, 1)), alpha];
  if (name === 'rgb' || name === 'rgba') return inGamut(parts.slice(0, 3).map((part) => amount(part, 255) / 255));
  if (name === 'hsl' || name === 'hsla') {
    return inGamut(
      fromHsl(degrees(parts[0]), clamp(figure(parts[1]) / 100, 0, 1), clamp(figure(parts[2]) / 100, 0, 1)),
    );
  }
  const lightness = clamp(amount(parts[0], 1), 0, 1);
  if (name === 'oklab') return inGamut(fromOklab([lightness, amount(parts[1], 0.4), amount(parts[2], 0.4)]));
  if (name === 'oklch') {
    const chroma = Math.max(0, amount(parts[1], 0.4));
    const angle = (degrees(parts[2]) * Math.PI) / 180;
    return inGamut(fromOklab([lightness, chroma * Math.cos(angle), chroma * Math.sin(angle)]));
  }
  return null;
}

/**
 * color-mix(in srgb | in oklab, <colour> [share%], <colour> [share%]) taken apart. A colour that cannot be known
 * comes back as null, so that the caller may still say something about the mix. null when it is not such a mix.
 */
function mixParts(inside, tools, depth) {
  const parts = splitOutside(inside, ',');
  if (parts.length !== 3) return null;
  const space = (/^\s*in\s+([\w-]+)\s*$/i.exec(parts[0]) || [])[1];
  if (!space || !['srgb', 'oklab'].includes(space.toLowerCase())) return null;
  const sides = parts.slice(1).map((part) => {
    const known = withVariables(part, tools.lookup);
    let share = null;
    const rest = splitOutside((known ?? part).trim(), 'space').filter((word) => {
      if (share !== null || !/^[+-]?(\d+\.?\d*|\.\d+)%$/.test(word)) return true;
      share = Number.parseFloat(word);
      return false;
    });
    // (a mix may hold another mix: readColor comes back here)
    return { share, color: known === null || !rest.length ? null : readColor(rest.join(' '), tools, depth + 1) };
  });
  let [first, second] = sides.map((side) => side.share);
  if (first === null && second === null) first = second = 50;
  else if (first === null) first = 100 - second;
  else if (second === null) second = 100 - first;
  if (first < 0 || second < 0 || first > 100 || second > 100 || first + second <= 0) return null;
  return {
    space: space.toLowerCase(),
    colors: sides.map((side) => side.color),
    share: first / (first + second), // how much of the result is the first colour
    strength: Math.min(1, (first + second) / 100), // shares that add up to less than 100% thin the result out
  };
}

/** The mix itself. Colours are mixed "premultiplied": a see-through colour pulls with its alpha only. */
function blended({ space, colors: [first, second], share, strength }) {
  const inSpace = space === 'oklab' ? toOklab : (color) => color;
  const one = inSpace(first);
  const two = inSpace(second);
  const alpha = first[3] * share + second[3] * (1 - share);
  if (alpha <= 0) return [0, 0, 0, 0];
  const mixed = [0, 1, 2].map((at) => (one[at] * first[3] * share + two[at] * second[3] * (1 - share)) / alpha);
  const [red, green, blue] = space === 'oklab' ? fromOklab(mixed) : mixed;
  return [clamp(red, 0, 1), clamp(green, 0, 1), clamp(blue, 0, 1), alpha * strength];
}

function readColor(text, tools, depth) {
  if (depth > 8) return null;
  const plain = withVariables(text, tools.lookup);
  if (plain === null) return null;
  const word = plain.trim();
  const lower = word.toLowerCase();
  if (WORDS.has(lower)) return WORDS.get(lower);
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(word);
  if (hex) return hexColor(hex[1]);
  const open = word.indexOf('(');
  if (open > 0 && closingOf(word, open) === word.length - 1) {
    const name = lower.slice(0, open);
    const inside = word.slice(open + 1, -1);
    if (name === 'color-mix') {
      const mix = mixParts(inside, tools, depth);
      return mix && mix.colors[0] && mix.colors[1] ? blended(mix) : null;
    }
    const color = functionColor(name, inside);
    if (color) return color;
  }
  // a colour by name ("teal") or any other the browser knows: the page can ask the browser, a test has no browser
  return tools.known && lower !== 'currentcolor' ? tools.known(word) : null;
}

/** The colour of a CSS colour text as [red, green, blue, alpha] (each 0 to 1), or null when it cannot be known. */
export const colorOf = (text, tools = {}) => readColor(String(text ?? ''), tools, 0);

/** [red, green, blue, alpha] written the way every browser reads it. */
export function cssOf([red, green, blue, alpha]) {
  const bytes = [red, green, blue].map((value) => Math.round(clamp(value, 0, 1) * 255));
  if (alpha >= 0.9995) return `#${bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('')}`;
  return `rgba(${bytes.join(', ')}, ${Number(clamp(alpha, 0, 1).toFixed(4))})`;
}

// ---------------------------------------------------------------------------------------------------------------
// A colour that cannot be worked out in full
// ---------------------------------------------------------------------------------------------------------------

const MODERN_NAME = /^\s*(color-mix|oklch|oklab)\(/i;
const isBackground = (property) => property === 'background' || property === 'background-color';
const kindOf = (property) => {
  if (property.startsWith('--')) return 'variable';
  return isBackground(property) ? 'background' : 'other';
};

/** The first colour of a mix, as written ("var(--x)"): what Tailwind itself falls back to for an old browser. */
function fullColor(expression) {
  const text = expression.trim();
  if (!/^color-mix\(/i.test(text) || closingOf(text, text.indexOf('(')) !== text.length - 1) return text;
  const parts = splitOutside(text.slice(text.indexOf('(') + 1, -1), ',');
  if (parts.length !== 3) return null;
  // the share may stand before or after the colour; a share that is itself a variable goes too
  const words = splitOutside(parts[1].trim(), 'space');
  const color =
    words.find((word) => MODERN_NAME.test(word)) ||
    words.find((word) => !/%$/.test(word) && !/^var\(--tw-[\w-]*alpha\)$/.test(word));
  return color ? fullColor(color) : null;
}

/**
 * For a mix with one colour that is only known on the element itself (the colour of one toast, of one preset):
 * when nearly all of the mix is the colour we do know, that colour is near enough - a toast keeps its background.
 * A light tint over nothing ("7% of the preset's colour") becomes no tint at all, which keeps the text on it
 * readable; the solid colour the browser would fall back to does not. Anything else is left to the browser.
 */
function nearEnough(expression, tools, property) {
  const text = expression.trim();
  if (!/^color-mix\(/i.test(text)) return null;
  const mix = mixParts(text.slice(text.indexOf('(') + 1, -1), tools, 0);
  if (!mix) return null;
  const [first, second] = mix.colors;
  if ((first && second) || (!first && !second)) return null;
  const known = first || second;
  const knownShare = first ? mix.share : 1 - mix.share;
  if (knownShare <= 0.5) return null;
  if (known[3] > 0) return cssOf(known);
  return isBackground(property) ? 'transparent' : null;
}

/**
 * One color-mix() / oklch() / oklab() as plain #rrggbb or rgba(); null when it is best left as it is written.
 * `property` is the CSS property it stands in ("background-color", "--tw-ring-color"), when known.
 */
export function plainColor(expression, tools = {}, property = '') {
  const color = colorOf(expression, tools);
  if (color) return cssOf(color);
  const close = nearEnough(expression, tools, property);
  if (close) return close;
  // a variable takes any text, so a mix the browser cannot read would sit in it and spoil every use of the variable:
  // there the full colour goes in, as it does in the fallback Tailwind wrote
  return property.startsWith('--') ? fullColor(expression) : null;
}

const MODERN = /(^|[^\w\\-])(color-mix|oklch|oklab)\(/gi;

/** A value ("1px solid color-mix(...)") with each colour the browser cannot read written plain. */
export function plainColors(value, tools = {}, property = '') {
  const text = String(value ?? '');
  const finder = new RegExp(MODERN.source, 'gi');
  let result = '';
  let from = 0;
  for (let found = finder.exec(text); found; found = finder.exec(text)) {
    const start = found.index + found[1].length;
    const end = closingOf(text, start + found[2].length);
    if (end < 0) break;
    const expression = text.slice(start, end + 1);
    result += text.slice(from, start) + (plainColor(expression, tools, property) ?? expression);
    from = end + 1;
    finder.lastIndex = from;
  }
  return result + text.slice(from);
}

// ---------------------------------------------------------------------------------------------------------------
// A whole style sheet
// ---------------------------------------------------------------------------------------------------------------

// Tailwind's own test: "only for a browser that can mix colours". Behind it stand the real tints.
const MIX_SUPPORT = /@supports\s*\(\s*color\s*:\s*color-mix\([^()]*\)\s*\)\s*\{/g;
const ROOT_SELECTOR = /(^|,)\s*(:root|html)\s*(,|$)/;
// a font address holds ";" itself ("wght@400;700"), so quoted text is stepped over as a whole
const IMPORTS_FIRST = /^(?:\s*@charset\s(?:"[^"]*"|'[^']*'|[^;"'])*;)?(?:\s*@import\s(?:"[^"]*"|'[^']*'|[^;"'])*;)+/;
const FULL_ADDRESS = /^\s*['"]?\s*(?:[a-z][\w+.-]*:|\/|#)/i;

/** url(x.png) and @import "x.css" with the full address: the text will no longer sit in the file it came from. */
function withFullAddresses(css, address) {
  if (!address) return css;
  const full = (target) => {
    try {
      return new URL(target, address).href;
    } catch {
      return target;
    }
  };
  let result = '';
  let from = 0;
  for (let at = css.indexOf('url('); at >= 0; at = css.indexOf('url(', from)) {
    const end = closingOf(css, at + 3);
    if (end < 0) break;
    const inside = css.slice(at + 4, end);
    const target = FULL_ADDRESS.test(inside) ? null : inside.trim().replace(/^(['"])(.*)\1$/, '$2');
    result += css.slice(from, at) + (target ? `url("${full(target)}")` : css.slice(at, end + 1));
    from = end + 1;
  }
  return (result + css.slice(from)).replace(/(@import\s+)(['"])([^'"]+)\2/g, (whole, start, quote, target) =>
    FULL_ADDRESS.test(target) ? whole : `${start}${quote}${full(target)}${quote}`,
  );
}

/**
 * The property a value belongs to: the word before it, back to the start of its declaration. '' when what stands
 * before it is no declaration - the test of an "@supports (color: oklch(...))" line, say.
 */
function propertyBefore(css, at) {
  const from = Math.max(css.lastIndexOf(';', at - 1), css.lastIndexOf('{', at - 1), css.lastIndexOf('}', at - 1)) + 1;
  const found = /^\s*([-\w]+)\s*:/.exec(css.slice(from, at));
  return found ? found[1].toLowerCase() : '';
}

/**
 * Takes a style sheet apart, once. Gives
 *   pieces      the text in order: plain text, and { color, property } for each colour to be worked out
 *   imports     the @import lines it opens with (fonts); they are kept apart so that writing the sheet again for
 *               another theme does not load the fonts again
 *   rootColors  [name, value] of the colour variables Tailwind keeps behind its "can mix colours" test on :root
 *               (--accent, --muted ...); an old browser never sees them
 * `address` is where the sheet was loaded from.
 */
export function readSheet(text, address = '') {
  let css = withFullAddresses(String(text ?? ''), address);
  const imports = (IMPORTS_FIRST.exec(css) || [''])[0];
  css = css.slice(imports.length);

  const rootColors = [];
  for (const found of css.matchAll(MIX_SUPPORT)) {
    const open = found.index + found[0].length - 1;
    const end = closingOf(css, open);
    if (end < 0) continue;
    for (const [, selector, declarations] of css.slice(open + 1, end).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!ROOT_SELECTOR.test(selector)) continue;
      for (const declaration of splitOutside(declarations, ';')) {
        const named = /^\s*(--[\w-]+)\s*:([\s\S]*?)(?:!important)?\s*$/i.exec(declaration);
        if (named) rootColors.push([named[1], named[2].trim()]);
      }
    }
  }
  // the page will hold plain colours in these places, so the test may pass for every browser
  css = css.replace(MIX_SUPPORT, '@supports (color:red){');

  const pieces = [];
  const finder = new RegExp(MODERN.source, 'gi');
  let from = 0;
  for (let found = finder.exec(css); found; found = finder.exec(css)) {
    const start = found.index + found[1].length;
    const end = closingOf(css, start + found[2].length);
    if (end < 0) break;
    const property = propertyBefore(css, start);
    // no property before it: not the value of a declaration (a test in an @supports line, say) - not ours to touch
    if (property) {
      pieces.push(css.slice(from, start), { color: css.slice(start, end + 1), property });
      from = end + 1;
    }
    finder.lastIndex = end + 1;
  }
  pieces.push(css.slice(from));
  return { pieces, imports, rootColors };
}

/**
 * The sheet written again with plain colours. `tools.lookup(name)` gives the value of a CSS variable on the page's
 * root; `tools.known(text)` may give the colour of a name the browser knows. A colour that cannot be worked out
 * stays as it was written, and the browser does with it what it did before.
 */
export function writeSheet(sheet, tools = {}) {
  const worked = new Map();
  return sheet.pieces
    .map((piece) => {
      if (typeof piece === 'string') return piece;
      // the same colour may be answered differently in a variable and in a background (see plainColor)
      const key = `${kindOf(piece.property)} ${piece.color}`;
      if (!worked.has(key)) worked.set(key, plainColor(piece.color, tools, piece.property) ?? piece.color);
      return worked.get(key);
    })
    .join('');
}

/** The root colour variables of readSheet() as one rule, as an old browser can keep them (as text, unmixed). */
export const rootRule = (rootColors) =>
  rootColors.length ? `:root{${rootColors.map(([name, value]) => `${name}:${value}`).join(';')}}` : '';

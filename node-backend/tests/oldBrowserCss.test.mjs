import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  colorOf,
  cssOf,
  plainColor,
  plainColors,
  readSheet,
  rootRule,
  writeSheet,
} from '../../frontend/src/utils/oldBrowserCss.js';

// the variables a page of EagleView has on its root (blue theme), as the helper reads them
const ROOT = {
  '--theme-base': '#2563eb',
  '--theme': 'var(--theme-base, #0369a1)',
  '--primary': 'var(--theme)',
  '--bg-input': '#ffffff',
  '--background': 'var(--bg-input, #ffffff)',
  '--destructive': '#c62828',
  '--tw-color-white': '#fff',
  '--tw-color-red-600': 'oklch(57.7% .245 27.325)',
  '--tw-shadow-alpha': '100%',
};
const lookup = (name) => ROOT[name] || '';
const plain = (text, tools = { lookup }) => {
  const color = colorOf(text, tools);
  return color ? cssOf(color) : null;
};

test('plain colours are read as every browser reads them', () => {
  assert.equal(plain('#2563eb'), '#2563eb');
  assert.equal(plain('#FFF'), '#ffffff');
  assert.equal(plain('#2563eb80'), 'rgba(37, 99, 235, 0.502)');
  assert.equal(plain('rgb(37, 99, 235)'), '#2563eb');
  assert.equal(plain('rgba(37, 99, 235, 0.3)'), 'rgba(37, 99, 235, 0.3)');
  assert.equal(plain('rgb(37 99 235 / 30%)'), 'rgba(37, 99, 235, 0.3)');
  assert.equal(plain('hsl(217 91% 60%)'), '#3c83f6');
  assert.equal(plain('transparent'), 'rgba(0, 0, 0, 0)');
  assert.equal(plain('white'), '#ffffff');
});

test('a colour by name needs the browser; without one it is not guessed', () => {
  assert.equal(plain('teal'), null);
  assert.equal(plain('teal', { known: (name) => (name === 'teal' ? [0, 128 / 255, 128 / 255, 1] : null) }), '#008080');
  assert.equal(plain('currentcolor', { known: () => [1, 0, 0, 1] }), null);
});

test("Tailwind's oklch() palette comes out as the colours Tailwind documents", () => {
  assert.equal(plain('oklch(57.7% .245 27.325)'), '#e7000b'); // red-600
  assert.equal(plain('oklch(62.3% .214 259.815)'), '#2b7fff'); // blue-500
  assert.equal(plain('oklch(72.3% .219 149.579)'), '#00c950'); // green-500
  assert.equal(plain('oklch(98.5% .002 247.839)'), '#f9fafb'); // gray-50
  assert.equal(plain('oklch(62.3% .214 259.815 / 50%)'), 'rgba(43, 127, 255, 0.5)');
  assert.equal(plain('var(--tw-color-red-600)'), '#e7000b');
});

test('color-mix() is worked out as the browser does', () => {
  assert.equal(plain('color-mix(in srgb, #ff0000 50%, #0000ff)'), '#800080');
  assert.equal(plain('color-mix(in srgb, #ff0000, #0000ff)'), '#800080');
  assert.equal(plain('color-mix(in srgb, #ff0000 25%, #0000ff 75%)'), '#4000bf');
  // a tint: the colour keeps its look and only becomes see-through, whatever the colour space
  assert.equal(plain('color-mix(in oklab, #ffffff 25%, transparent)'), 'rgba(255, 255, 255, 0.25)');
  assert.equal(plain('color-mix(in oklab, var(--primary) 4%, transparent)'), 'rgba(37, 99, 235, 0.04)');
  assert.equal(plain('color-mix(in srgb, var(--destructive) 12%, transparent)'), 'rgba(198, 40, 40, 0.12)');
  // shares that add up to less than the whole thin the result out
  assert.equal(plain('color-mix(in srgb, #ff0000 20%, #0000ff 20%)'), 'rgba(128, 0, 128, 0.4)');
  // through OKLab the middle of red and blue is lighter than through plain red / green / blue
  assert.equal(plain('color-mix(in oklab, #ff0000, #0000ff)'), '#8c53a2');
  assert.equal(plain('color-mix(in lch, #ff0000, #0000ff)'), null); // a colour space not used by EagleView: left alone
});

test('variables are followed, with their fallbacks', () => {
  assert.equal(plain('var(--primary)'), '#2563eb');
  assert.equal(plain('var(--nothing, #123456)'), '#123456');
  assert.equal(plain('var(--nothing, var(--primary))'), '#2563eb');
  assert.equal(plain('var(--nothing)'), null);
  assert.equal(plain('color-mix(in srgb, var(--theme) 11%, var(--bg-input, #fff))'), '#e7eefd');
  // the shadow colour of Tailwind: a mix in a mix, the share of the outer one a variable
  assert.equal(
    plain(
      'color-mix(in oklab, color-mix(in oklab, var(--primary) 50%, transparent) var(--tw-shadow-alpha), transparent)',
    ),
    'rgba(37, 99, 235, 0.5)',
  );
});

test('a mix with a colour only the element knows: near enough, or left alone', () => {
  // a toast: 8% of its own colour over the page background - the background is near enough
  assert.equal(
    plainColor('color-mix(in srgb, var(--toast-colour) 8%, var(--background))', { lookup }, 'background-color'),
    '#ffffff',
  );
  // a light tint over nothing: no tint at all, so the text on it stays readable - in a background only
  assert.equal(
    plainColor('color-mix(in oklab, var(--preset-color) 7%, transparent)', { lookup }, 'background-color'),
    'transparent',
  );
  assert.equal(
    plainColor('color-mix(in oklab, var(--preset-color) 7%, transparent)', { lookup }, 'border-color'),
    null,
  );
  assert.equal(plainColor('color-mix(in oklab, var(--preset-color) 7%, transparent)', { lookup }, 'color'), null);
  // half and half says nothing about the result
  assert.equal(
    plainColor('color-mix(in srgb, var(--bubble-fill) 50%, transparent)', { lookup }, 'background-color'),
    null,
  );
  // in a variable the full colour goes in, as in the fallback Tailwind writes for an old browser
  assert.equal(
    plainColor('color-mix(in oklab, var(--row-color) 40%, transparent)', { lookup }, '--tw-ring-color'),
    'var(--row-color)',
  );
  assert.equal(
    plainColor(
      'color-mix(in oklab, color-mix(in oklab, var(--row-color) 50%, transparent) var(--tw-shadow-alpha), transparent)',
      { lookup },
      '--tw-shadow-color',
    ),
    'var(--row-color)',
  );
});

test('a value keeps everything around its colours', () => {
  assert.equal(plainColors('1px solid color-mix(in srgb, #c62828 40%, #6b6b6b)'), '1px solid #8f5050');
  assert.equal(
    plainColors('linear-gradient(135deg, var(--fill), color-mix(in srgb, var(--primary) 50%, transparent))', {
      lookup,
    }),
    'linear-gradient(135deg, var(--fill), rgba(37, 99, 235, 0.5))',
  );
  assert.equal(
    plainColors('color-mix(in srgb, var(--unknown) 12%, transparent)', { lookup }),
    'color-mix(in srgb, var(--unknown) 12%, transparent)',
  );
  assert.equal(plainColors('#fff'), '#fff');
  assert.equal(plainColors(undefined), '');
});

const SHEET = [
  '@import "https://fonts.example/css2?family=Inter:wght@300;400&display=swap";',
  '@layer theme{:root,:host{--tw-color-red-600:oklch(57.7% .245 27.325);--tw-color-white:#fff}}',
  ':root{--accent:var(--theme);--mark:url(img/mark.png)}',
  '@supports (color:color-mix(in lab, red, red)){:root{--accent:color-mix(in srgb, var(--theme) 11%, var(--bg-input,#fff))}}',
  '.tab{background-color:var(--primary)!important}',
  '@supports (color:color-mix(in lab, red, red)){.tab{background-color:color-mix(in oklab, var(--primary) 4%, transparent)!important}}',
  '.tw\\:bg-\\[color-mix\\(in_srgb\\,var\\(--c\\)_8\\%\\,transparent\\)\\]{border-color:color-mix(in srgb,var(--c) 8%,transparent)}',
  '.ring{--tw-ring-color:var(--c)}@supports (color:color-mix(in lab, red, red)){.ring{--tw-ring-color:color-mix(in oklab, var(--c) 40%, transparent)}}',
  '@supports (background-image:linear-gradient(in lab, red, red)){.g{--tw-gradient-position:to right in oklab}}',
  '@supports not (color:oklch(0 0 0)){.old{color:red}}',
  '.btn{border:1px solid color-mix(in srgb, #c62828 40%, #6b6b6b);background:url("data:image/svg+xml;utf8,<svg/>")}',
].join('');

test('a style sheet is written again with plain colours and nothing else changed', () => {
  const sheet = readSheet(SHEET, 'http://eagleview/assets/index.css');
  assert.equal(sheet.imports, '@import "https://fonts.example/css2?family=Inter:wght@300;400&display=swap";');
  assert.deepEqual(sheet.rootColors, [['--accent', 'color-mix(in srgb, var(--theme) 11%, var(--bg-input,#fff))']]);
  assert.equal(
    writeSheet(sheet, { lookup }),
    [
      '@layer theme{:root,:host{--tw-color-red-600:#e7000b;--tw-color-white:#fff}}',
      // the picture of the sheet is now asked for by its full address: the text no longer sits in /assets/
      ':root{--accent:var(--theme);--mark:url("http://eagleview/assets/img/mark.png")}',
      // Tailwind's "can mix colours" test passes for everyone, and behind it stand plain colours
      '@supports (color:red){:root{--accent:#e7eefd}}',
      '.tab{background-color:var(--primary)!important}',
      '@supports (color:red){.tab{background-color:rgba(37, 99, 235, 0.04)!important}}',
      // a class name with "color-mix" in it is a name, not a colour; a colour that cannot be known stays as written
      '.tw\\:bg-\\[color-mix\\(in_srgb\\,var\\(--c\\)_8\\%\\,transparent\\)\\]{border-color:color-mix(in srgb,var(--c) 8%,transparent)}',
      // ... but not in a variable: there the full colour goes in, as in the line before it
      '.ring{--tw-ring-color:var(--c)}@supports (color:red){.ring{--tw-ring-color:var(--c)}}',
      '@supports (background-image:linear-gradient(in lab, red, red)){.g{--tw-gradient-position:to right in oklab}}',
      '@supports not (color:oklch(0 0 0)){.old{color:red}}',
      '.btn{border:1px solid #8f5050;background:url("data:image/svg+xml;utf8,<svg/>")}',
    ].join(''),
  );
  assert.equal(
    rootRule(sheet.rootColors),
    ':root{--accent:color-mix(in srgb, var(--theme) 11%, var(--bg-input,#fff))}',
  );
  assert.equal(rootRule([]), '');
});

test('another theme gives other colours from the same reading of the sheet', () => {
  const sheet = readSheet(SHEET);
  const green = (name) => (name === '--theme-base' ? '#059669' : lookup(name));
  const text = writeSheet(sheet, { lookup: green });
  assert.ok(text.includes('.tab{background-color:rgba(5, 150, 105, 0.04)!important}'));
  assert.ok(text.includes(':root{--accent:#e4f3ef}'));
  assert.ok(writeSheet(sheet, { lookup }).includes('.tab{background-color:rgba(37, 99, 235, 0.04)!important}'));
});

test('a sheet with nothing to work out comes back as it is', () => {
  const css = '.a{color:#123}.b{background:url(/x.png) no-repeat}@media print{.c{display:none}}';
  const sheet = readSheet(css, 'http://eagleview/assets/x.css');
  assert.equal(sheet.imports, '');
  assert.deepEqual(sheet.rootColors, []);
  assert.equal(writeSheet(sheet, {}), css);
});

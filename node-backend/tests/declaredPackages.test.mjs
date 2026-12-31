// Every package our own code imports must be named in the package.json of its side.
// A package that only arrives together with another one is not ours to count on: htmlparser2 and domutils (the DGFT
// IEC page reader) used to come along with mailparser, and the mailparser of December 2026 no longer brings them -
// the server would not have started after that update. With the names in package.json they are installed for sure.
// Run: node --test tests/declaredPackages.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { builtinModules } from 'node:module';
import { fileURLToPath } from 'node:url';

const BACKEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FRONTEND = path.resolve(BACKEND, '..', 'frontend');

// import ... from 'x' / export ... from 'x' / import 'x' at the start of a statement, and import('x') / require('x') /
// lazyPackage('x')
const STATIC_IMPORT = /^\s*(?:import|export)\b[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]/gm;
const BARE_IMPORT = /^\s*import\s*['"]([^'"]+)['"]/gm;
const CALLED_IMPORT = /\b(?:import|require|lazyPackage)\(\s*['"]([^'"]+)['"]\s*\)/g;
const PACKAGE_NAME = /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/;

function sourceFiles(folder, extensions) {
  const files = [];
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue;
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) files.push(...sourceFiles(full, extensions));
    else if (extensions.includes(path.extname(entry.name))) files.push(full);
  }
  return files;
}

/** 'lodash/get' -> 'lodash', '@scope/name/part' -> '@scope/name'; null for our own files and Node's own modules. */
function packageOf(specifier) {
  if (/^(\.|\/|node:|@\/|virtual:|data:|https?:)/.test(specifier) || specifier === '@') return null;
  const parts = specifier.split('/');
  const name = specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
  if (builtinModules.includes(name) || !PACKAGE_NAME.test(name)) return null;
  return name;
}

/** { package name: first file that imports it } for the packages package.json does not name. */
function undeclaredPackages(sideFolder, sourceFolder, extensions) {
  const manifest = JSON.parse(fs.readFileSync(path.join(sideFolder, 'package.json'), 'utf8'));
  const declared = new Set([
    ...Object.keys(manifest.dependencies || {}),
    ...Object.keys(manifest.devDependencies || {}),
    ...Object.keys(manifest.optionalDependencies || {}),
  ]);
  const missing = {};
  for (const file of sourceFiles(path.join(sideFolder, sourceFolder), extensions)) {
    const text = fs.readFileSync(file, 'utf8');
    for (const pattern of [STATIC_IMPORT, BARE_IMPORT, CALLED_IMPORT]) {
      for (const match of text.matchAll(pattern)) {
        const name = packageOf(match[1]);
        if (name && !declared.has(name) && !missing[name]) missing[name] = path.relative(sideFolder, file);
      }
    }
  }
  return missing;
}

test('the server code imports only packages named in node-backend/package.json', () => {
  assert.deepEqual(undeclaredPackages(BACKEND, 'src', ['.js', '.mjs', '.cjs']), {});
});

test('the screens import only packages named in frontend/package.json', () => {
  assert.deepEqual(undeclaredPackages(FRONTEND, 'src', ['.js', '.jsx']), {});
});

test('the check itself sees a package that is not named', () => {
  assert.equal(packageOf('htmlparser2'), 'htmlparser2');
  assert.equal(packageOf('es-toolkit/compat/get'), 'es-toolkit');
  assert.equal(packageOf('@radix-ui/react-dialog/dist/x'), '@radix-ui/react-dialog');
  assert.equal(packageOf('node:fs'), null);
  assert.equal(packageOf('fs'), null);
  assert.equal(packageOf('./local.js'), null);
  assert.equal(packageOf('@/components/ui'), null);
});

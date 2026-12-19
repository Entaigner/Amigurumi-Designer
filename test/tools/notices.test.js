import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatNotices, packageDirOf } from '../../tools/vite-plugin-notices.js';

test('packageDirOf finds the package of a module, scoped and nested too', () => {
  assert.equal(
    packageDirOf('/a/node_modules/three/build/three.module.js'),
    '/a/node_modules/three',
  );
  assert.equal(
    packageDirOf('C:\\p\\node_modules\\@formatjs\\fast-memoize\\lib\\index.js'),
    'C:/p/node_modules/@formatjs/fast-memoize',
  );
  assert.equal(
    packageDirOf('/a/node_modules/jspdf/node_modules/dompurify/dist/purify.es.mjs?commonjs'),
    '/a/node_modules/jspdf/node_modules/dompurify',
  );
});

test("packageDirOf ignores the app's own files and virtual modules", () => {
  assert.equal(packageDirOf('/a/src/ui/app.js'), null);
  assert.equal(packageDirOf('\0vite/preload-helper.js'), null);
});

test('formatNotices lists every package, sorted, with its licence text', () => {
  const out = formatNotices([
    { name: 'zeta', version: '1.0.0', license: 'MIT', text: 'Z text' },
    { name: 'alpha', version: '2.0.0', license: 'BSD-3-Clause', text: 'A text\n' },
  ]);
  assert.ok(out.indexOf('alpha 2.0.0 (BSD-3-Clause)') < out.indexOf('zeta 1.0.0 (MIT)'));
  assert.match(out, /alpha 2\.0\.0\nLicence: BSD-3-Clause\n\nA text\n/);
  assert.match(out, /Z text/);
});

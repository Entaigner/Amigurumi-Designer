import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inlineIntoHtml, withoutManifest } from '../../tools/vite-plugin-local.js';

const page = `<html><head>
<link rel="manifest" href="./manifest.webmanifest" />
<script type="module" crossorigin src="./assets/app.js"></script>
<link rel="stylesheet" crossorigin href="./assets/app.css">
<link rel="icon" href="./icons/icon.svg" />
</head><body><main></main></body></html>`;

test('inlineIntoHtml puts the script at the end of the body and the styles in place', () => {
  const { html, used } = inlineIntoHtml(page, {
    'assets/app.js': 'start();',
    'assets/app.css': 'main{color:red}',
  });
  assert.deepEqual(used, ['assets/app.js', 'assets/app.css']);
  assert.ok(!html.includes('src="./assets/app.js"'));
  assert.ok(html.includes('<style>main{color:red}</style>'));
  assert.ok(html.includes('<script>start();</script>\n</body>'));
  assert.ok(!html.includes('type="module"'));
  assert.ok(html.includes('href="./icons/icon.svg"'), 'other links stay');
});

test('inlineIntoHtml escapes closing tags inside the code', () => {
  const { html } = inlineIntoHtml(page, {
    'assets/app.js': 'const s = "</script>";',
    'assets/app.css': 'a::after{content:"</style>"}',
  });
  assert.ok(html.includes('const s = "<\\/script>";'));
  assert.ok(html.includes('content:"<\\/style>"'));
  assert.equal(html.match(/<\/script>/g).length, 1);
});

test('inlineIntoHtml keeps tags of files that are not in the build', () => {
  const { html, used } = inlineIntoHtml(page, {});
  assert.deepEqual(used, []);
  assert.equal(html, page);
});

test('withoutManifest drops the manifest link only', () => {
  const html = withoutManifest(page);
  assert.ok(!html.includes('manifest'));
  assert.ok(html.includes('rel="stylesheet"'));
});

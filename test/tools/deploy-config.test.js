import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkDeployConfig, readDeployConfig } from '../../tools/deploy-config.mjs';

const good = {
  host: 'deploy@shop.org',
  liveDir: '/srv/app',
  prevDir: '/srv/app-prev',
  uploadDir: '/tmp/app-next',
  recordFile: '/srv/app-release.json',
  url: 'https://shop.org/app/',
};

test('a complete config is accepted and keeps only the known keys', () => {
  const { config, problems } = checkDeployConfig({ ...good, extra: 1 });
  assert.deepEqual(problems, []);
  assert.deepEqual(config, good);
});

test('missing keys and non-objects are refused', () => {
  assert.match(checkDeployConfig(null).problems[0], /not a JSON object/);
  assert.match(checkDeployConfig([]).problems[0], /not a JSON object/);
  const { host: _, ...rest } = good;
  assert.deepEqual(checkDeployConfig(rest).problems, ['host is missing']);
});

test('nothing that could change the shell commands on the server gets through', () => {
  for (const liveDir of ['srv/app', '/srv/a b', '/srv/$(id)', '/srv/../etc', '/', '/srv/a;rm']) {
    assert.ok(checkDeployConfig({ ...good, liveDir }).problems.length, liveDir);
  }
  for (const host of ['-oProxyCommand=x', 'a b', '']) {
    assert.ok(checkDeployConfig({ ...good, host }).problems.length, host);
  }
  assert.ok(checkDeployConfig({ ...good, url: 'http://shop.org/' }).problems.length);
  assert.ok(checkDeployConfig({ ...good, url: 'https://shop.org/a' }).problems.length);
  assert.ok(checkDeployConfig({ ...good, prevDir: good.liveDir }).problems.length);
});

test('the example file is refused until it is filled in', () => {
  const r = checkDeployConfig({ ...good, host: 'deploy@app.example.org' });
  assert.match(r.problems.join(), /example values/);
});

test('readDeployConfig says what to do when the file is missing or broken', () => {
  const dir = mkdtempSync(join(tmpdir(), 'deploy-config-'));
  try {
    assert.throws(() => readDeployConfig(join(dir, 'none.json')), /copy deploy\.config\.example/);
    writeFileSync(join(dir, 'bad.json'), '{');
    assert.throws(() => readDeployConfig(join(dir, 'bad.json')), /not valid JSON/);
    writeFileSync(join(dir, 'ok.json'), JSON.stringify(good));
    assert.deepEqual(readDeployConfig(join(dir, 'ok.json')), good);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * Release to the server, gated by checks that fit what changed (tools/deploy-tier.mjs).
 *
 *   node tools/deploy.mjs              build, check what the change needs, upload, check live
 *   node tools/deploy.mjs --full       check everything, whatever changed
 *   node tools/deploy.mjs --rollback   put the previous build back
 *
 * Tiers (the run prints which one and why), each step stops the release when it fails:
 *   app   (icons, public files, styles, texts): build, unit tests, open the app once
 *   data  (example designs): as app, plus open the changed examples, crochet check and fill
 *         check on them
 *   full  (any other code, or --full, or no record of the last release): build, unit tests, a
 *         dozen examples, the same with closed panels, every example, crochet check (every
 *         example crochetable, known defects aside), fill check (pieces in their yarn colour)
 * Then, for every tier: the update check (a page of the live build is open while this build
 * takes over and must end on it, see release-check.mjs), upload (the live build is kept in
 * prevDir for --rollback; then the served folder holds exactly the new build, checked file by
 * file), the live check (the site serves this build's version), and the record of what this
 * release was made from (recordFile, outside the served folder).
 *
 * Where to: deploy.config.json (not in git; copy deploy.config.example.json), or the file named
 * by $DEPLOY_CONFIG. It logs in with SSH as root, since it sets the files' owner.
 * @module tools/deploy
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readDeployConfig } from './deploy-config.mjs';
import { chooseTier, makeManifest } from './deploy-tier.mjs';

const here = fileURLToPath(new URL('..', import.meta.url));
let config;
try {
  config = readDeployConfig(process.env.DEPLOY_CONFIG || join(here, 'deploy.config.json'));
} catch (e) {
  console.error(`STOPPED: ${e.message}`);
  process.exit(1);
}
const {
  host: HOST,
  liveDir: LIVE,
  prevDir: PREV,
  uploadDir: NEXT,
  recordFile: RECORD,
  url: URL_LIVE,
} = config;
const CLOSED_PANELS = JSON.stringify({
  panels: { card: { open: false }, parts: { open: false }, tools: { open: false } },
});
const started = Date.now();
const took = [];

function run(title, cmd, args, shell = false) {
  console.log(`\n== ${title}\n$ ${cmd} ${args.join(' ')}`);
  const t = Date.now();
  const r = spawnSync(cmd, args, {
    cwd: here,
    stdio: 'inherit',
    shell,
  });
  took.push([title, Math.round((Date.now() - t) / 1000)]);
  if (r.status !== 0) {
    console.error(`\nSTOPPED: ${title} failed. Nothing more was done.`);
    process.exit(1);
  }
}
/** Files under `dir`, as sorted paths relative to it with "/" (sorted like `sort` in C order). */
const files = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => relative(dir, join(e.parentPath, e.name)).split(sep).join('/'))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
const check = (title, ...args) =>
  run(title, process.execPath, ['tools/release-check.mjs', ...args]);
const remote = (title, script) => run(title, 'ssh', ['-o', 'BatchMode=yes', HOST, script]);
/** The output of a command on the server ('' when it fails). */
const remoteRead = (script) =>
  spawnSync('ssh', ['-o', 'BatchMode=yes', HOST, script], { encoding: 'utf8' }).stdout ?? '';

remote('root login', 'test "$(id -u)" = 0');

if (process.argv.includes('--rollback')) {
  remote(
    'roll back to the previous build',
    // The record no longer describes what is live: the next release checks everything.
    `test -f ${PREV}/index.html && rsync -a --delete ${PREV}/ ${LIVE}/ && rm -f ${RECORD} && echo rolled back`,
  );
  check('browser check of the live site', '--url', URL_LIVE, '--quick');
  process.exit(0);
}

const manifest = makeManifest(here);
let before = null;
try {
  before = JSON.parse(remoteRead(`cat ${RECORD} 2>/dev/null`));
} catch {
  // No record (first tiered release or after a rollback): everything is checked.
}
const choice = process.argv.includes('--full')
  ? { tier: 'full', reason: '--full', keys: [] }
  : chooseTier(before, manifest);
console.log(`\nTier: ${choice.tier} (${choice.reason})`);
if (choice.tier === 'none') {
  console.log('Nothing to release.');
  process.exit(0);
}

// npm is a .cmd file on Windows: only it needs a shell.
const win = process.platform === 'win32';
run('build', 'npm', ['run', 'build'], win);
run('unit tests', 'npm', ['test'], win);
let opened = ['--app-only'];
if (choice.tier === 'full') {
  check('browser check, a dozen examples', '--quick');
  check('browser check, a saved layout with closed panels', '--quick', '--layout', CLOSED_PANELS);
  check('browser check, every example');
  run('crochet check, every example', process.execPath, [
    'tools/crochet-check.mjs',
    '--known',
    'tools/crochet-known.json',
  ]);
  run('fill check, pieces in their yarn colour', process.execPath, ['tools/fill-check.mjs']);
  opened = ['--quick'];
} else if (choice.tier === 'data') {
  const keys = choice.keys.join(',');
  check('browser check, the changed examples', '--only', keys);
  run('crochet check, the changed examples', process.execPath, [
    'tools/crochet-check.mjs',
    '--known',
    'tools/crochet-known.json',
    keys,
  ]);
  run('fill check, pieces in their yarn colour', process.execPath, ['tools/fill-check.mjs']);
  opened = ['--only', keys];
} else {
  check('browser check, the app opens', '--app-only');
}

const live = mkdtempSync(join(tmpdir(), 'amigurumi-live-'));
try {
  run('fetch the live build', 'scp', ['-q', '-r', `${HOST}:${LIVE}`, live]);
  check(
    'browser check, updating from the live build',
    ...opened,
    '--from',
    join(live, basename(LIVE)),
  );
} finally {
  rmSync(live, { recursive: true, force: true });
}

remote('make room for the upload', `rm -rf ${NEXT}`);
run('upload', 'scp', ['-q', '-r', 'dist', `${HOST}:${NEXT}`]);
remote(
  'install',
  [
    'set -e',
    `test -f ${NEXT}/index.html`,
    `rm -rf ${PREV} && cp -a ${LIVE} ${PREV}`,
    `rsync -a ${NEXT}/ ${LIVE}/`,
    // The served folder holds exactly the new build: remove every file it doesn't have.
    `cd ${LIVE} && find . -type f | while read f; do test -e "${NEXT}/$f" || rm -f "$f"; done`,
    `find ${LIVE} -mindepth 1 -type d -empty -delete`,
    `chown -R root:root ${LIVE} ${PREV}`,
    `find ${LIVE} ${PREV} -type d -exec chmod 755 {} +`,
    `find ${LIVE} ${PREV} -type f -exec chmod 644 {} +`,
    `rm -rf ${NEXT}`,
    // Until the record below is written, the next release checks everything.
    `rm -f ${RECORD}`,
    'echo installed',
  ].join(' ; '),
);
const served = remoteRead(
  `cd ${LIVE} && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum`,
);
const built = files(join(here, 'dist'))
  .map(
    (f) =>
      `${createHash('sha256')
        .update(readFileSync(join(here, 'dist', f)))
        .digest('hex')}  ./${f}`,
  )
  .join('\n');
if (served.trim() !== built) {
  console.error('\nSTOPPED: the served folder is not exactly this build (see --rollback).');
  process.exit(1);
}
console.log('\n== the served folder holds exactly this build, nothing else');
const version = readFileSync(join(here, 'dist', 'sw.js'), 'utf8').match(
  /const VERSION = "([0-9a-f]+)"/,
)[1];
check('browser check of the live site', '--url', URL_LIVE, ...opened, '--version', version);
const record = join(mkdtempSync(join(tmpdir(), 'amigurumi-record-')), 'release.json');
writeFileSync(record, JSON.stringify(manifest));
run('record what this release was made from', 'scp', ['-q', record, `${HOST}:${RECORD}`]);
rmSync(record, { force: true });

console.log(`\nTimes: ${took.map(([t, s]) => `${t} ${s} s`).join('; ')}`);
console.log(
  `Released (${choice.tier} tier, ${Math.round((Date.now() - started) / 1000)} s, version ${version}): ${URL_LIVE}` +
    `  (previous build kept in ${PREV}; undo: node tools/deploy.mjs --rollback)`,
);

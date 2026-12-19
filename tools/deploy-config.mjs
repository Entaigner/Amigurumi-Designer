/**
 * Where `npm run deploy` releases to: read from deploy.config.json (kept out of git; copy
 * deploy.config.example.json), or the file named by $DEPLOY_CONFIG.
 * @module tools/deploy-config
 */
import { existsSync, readFileSync } from 'node:fs';

/**
 * @typedef {object} DeployConfig
 * @property {string} host SSH host (an alias from ~/.ssh/config, or user@host)
 * @property {string} liveDir the folder the web server serves the app from
 * @property {string} prevDir where the previous build is kept for --rollback
 * @property {string} uploadDir a scratch folder for the upload
 * @property {string} recordFile what the last release was made from (outside the served folder)
 * @property {string} url the app's public address, ending in "/"
 */

const KEYS = ['host', 'liveDir', 'prevDir', 'uploadDir', 'recordFile', 'url'];
/** Paths go into shell commands on the server: plain absolute paths only. */
const PATH = /^\/[A-Za-z0-9._/-]+$/;
const HOST = /^[A-Za-z0-9][A-Za-z0-9._@-]*$/;

/**
 * Checks a parsed config.
 * @param {unknown} value
 * @returns {{config?: DeployConfig, problems: string[]}}
 */
export function checkDeployConfig(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { problems: ['the config is not a JSON object'] };
  }
  const c = /** @type {Record<string, unknown>} */ (value);
  const problems = [];
  for (const key of KEYS) {
    if (typeof c[key] !== 'string' || !c[key]) problems.push(`${key} is missing`);
  }
  if (problems.length) return { problems };
  const s = /** @type {Record<string, string>} */ (c);
  if (!HOST.test(s.host)) problems.push('host: letters, digits, ".", "_", "@", "-" only');
  for (const key of ['liveDir', 'prevDir', 'uploadDir', 'recordFile']) {
    if (!PATH.test(s[key]) || s[key].split('/').includes('..') || s[key] === '/') {
      problems.push(`${key}: an absolute path of letters, digits, ".", "_", "-", "/" only`);
    }
  }
  if (new Set([s.liveDir, s.prevDir, s.uploadDir]).size < 3) {
    problems.push('liveDir, prevDir and uploadDir must be different folders');
  }
  if (!/^https:\/\/[^\s"'`$\\]+\/$/.test(s.url)) problems.push('url: https://…, ending in "/"');
  if (s.host.includes('example') || s.url.includes('example')) {
    problems.push('still the example values: fill in your own server');
  }
  if (problems.length) return { problems };
  return { config: Object.fromEntries(KEYS.map((k) => [k, s[k]])), problems };
}

/**
 * Reads and checks the config file.
 * @param {string} file
 * @returns {DeployConfig}
 * @throws {Error} when the file is missing, unreadable or wrong, saying what to fix
 */
export function readDeployConfig(file) {
  if (!existsSync(file)) {
    throw new Error(`${file} not found: copy deploy.config.example.json and fill it in`);
  }
  let value;
  try {
    value = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`${file} is not valid JSON: ${e.message}`, { cause: e });
  }
  const { config, problems } = checkDeployConfig(value);
  if (!config) throw new Error(`${file}: ${problems.join('; ')}`);
  return config;
}

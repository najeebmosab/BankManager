/**
 * Where listed passwords are looked up. No compromised-password source is approved
 * (S4-9 is deferred), so nothing here screens for breached passwords: `rules-only`
 * looks nothing up, and the index format holds invented values for tests.
 */
import { readFile } from 'node:fs/promises';
import type { BlocklistConfig } from '../../config/auth-env.js';
import type { AppConfig } from '../../config/env.js';
import { AppError } from '../../shared/errors.js';

export interface BlocklistSource {
  readonly mode: BlocklistConfig['mode'];
  /**
   * Whether the NFC-normalized password is listed. Rejects with 503
   * `SERVICE_UNAVAILABLE` when a configured source cannot be read.
   */
  isListed(normalizedPassword: string): Promise<boolean>;
}

/** First line of a synthetic test index; one invented password per following line. */
export const SYNTHETIC_INDEX_HEADER = '# bankmanager synthetic blocklist v1';

const unavailable = () =>
  new AppError(503, 'SERVICE_UNAVAILABLE', 'The service is temporarily unavailable.');

/** Whole-value, case-insensitive matching. This does not decide it for a real source. */
const comparable = (value: string) => value.normalize('NFC').toLowerCase();

async function readSyntheticIndex(file: string): Promise<ReadonlySet<string>> {
  let content: string;
  try {
    content = new TextDecoder('utf-8', { fatal: true }).decode(await readFile(file));
  } catch {
    throw unavailable();
  }
  const [header, ...lines] = content.split(/\r?\n/);
  const entries = lines.filter((line) => line !== '');
  // An empty or unrecognized file must not read as "nothing is listed".
  if (header !== SYNTHETIC_INDEX_HEADER || entries.length === 0) throw unavailable();
  return new Set(entries.map(comparable));
}

export function createBlocklistSource(
  config: BlocklistConfig,
  nodeEnv: AppConfig['nodeEnv'],
  profile: AppConfig['deploymentProfile'] = 'standard',
): BlocklistSource {
  // Configuration parsing refuses production first; this holds if it is bypassed. The
  // demo profile is the one exception: no password can be set there (S4-9, demo review).
  if (nodeEnv === 'production' && !(profile === 'demo' && config.mode === 'rules-only')) {
    throw new Error('No approved compromised-password source exists for production.');
  }
  if (config.mode === 'rules-only') {
    return { mode: 'rules-only', isListed: () => Promise.resolve(false) };
  }
  const { indexPath } = config;
  return {
    mode: 'index',
    // Read on each use: password changes are rare, and a failure stays visible.
    isListed: async (password) => (await readSyntheticIndex(indexPath)).has(comparable(password)),
  };
}

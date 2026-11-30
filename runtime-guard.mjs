/**
 * Refuses to run the project's tools on a Node.js release older than the one it
 * requires. npm commands are checked by `devEngines` in package.json; importing this
 * module covers tools started without npm (npx, editors, `node --import tsx`).
 *
 * The required range is read from `engines.node`, so it is written once. It must
 * stay readable by old releases: they have to reach the error message.
 */
import { readFileSync } from 'node:fs';

const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;

/**
 * True when `version` satisfies a caret range such as `^24.22.3`. Anything else,
 * including pre-releases and other range forms, is refused.
 */
export function satisfiesRuntime(version, range) {
  const wanted = typeof range === 'string' && range.startsWith('^') ? range.slice(1) : '';
  const required = VERSION.exec(wanted);
  const actual = VERSION.exec(version);
  if (!required || !actual) return false;

  const [major, minor, patch] = actual.slice(1).map(Number);
  const [minMajor, minMinor, minPatch] = required.slice(1).map(Number);
  // A caret range below major version 1 has different rules; Node.js never needs them.
  if (minMajor === 0 || major !== minMajor) return false;
  return minor > minMinor || (minor === minMinor && patch >= minPatch);
}

export function assertSupportedRuntime(version, range) {
  if (satisfiesRuntime(version, range)) return;
  throw new Error(
    `Unsupported Node.js ${version}: this project requires ${String(range)}. ` +
      'Activate the project runtime in this terminal (README, "Project runtime").',
  );
}

const manifest = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

assertSupportedRuntime(process.versions.node, manifest.engines.node);

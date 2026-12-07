/**
 * Publishes every failed or flaky browser test in one GitHub Actions annotation. Annotations
 * are readable without signing in and GitHub keeps only ten error annotations per step, so
 * one line per test would hide the rest. Silent outside GitHub Actions.
 */
const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');
const MAX_DETAIL_LINES = 6;

export default class CiFailureReporter {
  tests = new Set();

  onTestEnd(test) {
    this.tests.add(test);
  }

  onEnd() {
    if (process.env['GITHUB_ACTIONS'] !== 'true') return;
    const lines = [];
    for (const test of this.tests) {
      const outcome = test.outcome();
      if (outcome !== 'unexpected' && outcome !== 'flaky') continue;
      const error = test.results.find((result) => result.error)?.error?.message ?? '';
      const detail = error.replace(ANSI, '').split('\n').filter(Boolean).slice(0, MAX_DETAIL_LINES);
      lines.push(
        `[${outcome}] ${test.titlePath().filter(Boolean).join(' > ')}`,
        ...detail.map((line) => `    ${line.trim().slice(0, 200)}`),
      );
    }
    if (lines.length === 0) return;
    const message = lines.join('\n').replaceAll('%', '%25').replaceAll('\n', '%0A');
    process.stdout.write(`::error title=Failed browser tests::${message}\n`);
  }
}

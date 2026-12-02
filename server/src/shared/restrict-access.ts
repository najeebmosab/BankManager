/** Limits a folder this project owns to the current account, also on Windows. */
import { spawnSync } from 'node:child_process';
import { chmodSync } from 'node:fs';
import { userInfo } from 'node:os';
import path from 'node:path';

/** A Windows system program by full path, so that no other folder can supply it. */
export function systemProgram(...segments: string[]): string {
  return path.join(process.env['SystemRoot'] ?? 'C:\\Windows', 'System32', ...segments);
}

/**
 * Applied on every run, so an earlier failure cannot leave the folder open; any
 * failure throws. On Windows the inherited permissions are removed, and what is
 * created in the folder afterwards inherits the single remaining one.
 */
export function restrictToCurrentUser(directory: string): void {
  if (process.platform !== 'win32') {
    chmodSync(directory, 0o700);
    return;
  }
  const grant = `${userInfo().username}:(OI)(CI)F`;
  const result = spawnSync(
    systemProgram('icacls.exe'),
    [directory, '/inheritance:r', '/grant:r', grant],
    {
      stdio: 'ignore',
      windowsHide: true,
    },
  );
  if (result.status !== 0) throw new Error(`Could not restrict access to ${directory}.`);
}

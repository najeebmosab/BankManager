/**
 * The development mail adapter (BR-AUTH-10): one file per message in a folder inside
 * `.local/`. Nothing is sent and nothing is logged. The folder is checked against real
 * paths, because configuration parsing compares the paths only as written.
 */
import { randomUUID } from 'node:crypto';
import { lstat, mkdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { isInside, LOOPBACK_URL_HOSTS, type MailConfig } from '../../config/auth-env.js';
import { isOrigin } from '../../config/env.js';
import { REPOSITORY_ROOT } from '../../config/local-files.js';
import { restrictToCurrentUser } from '../../shared/restrict-access.js';
import type { CredentialMail, MailSender } from './mail.js';

/** The client route of AUTH-03 and AUTH-04. */
const RESET_ROUTE = '/reset-password';
/** At least 32 URL-safe characters; a 256-bit token has 43 or more. */
const TOKEN = /^[A-Za-z0-9_-]{32,256}$/;

const SUBJECTS: Readonly<Record<CredentialMail['purpose'], string>> = {
  activation: 'BankManager: activate your account',
  password_reset: 'BankManager: reset your password',
};

export class MailError extends Error {
  override readonly name = 'MailError';
}

export interface FileMailOptions {
  readonly config: Extract<MailConfig, { readonly transport: 'file' }>;
  readonly appBaseUrl: string;
  readonly nodeEnv: string | undefined;
  /** For tests of the folder checks only; the application never passes it. */
  readonly repositoryRoot?: string;
  /** For tests of a failing restriction only; the application never passes it. */
  readonly restrictAccess?: (directory: string) => void;
}

const refused = (reason: string, options?: ErrorOptions) =>
  new MailError(`The development mail adapter is refused: ${reason}.`, options);

function alreadyExists(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'EEXIST';
}

/**
 * Creates the outbox one level at a time and refuses any level that is a link or a
 * junction, so that nothing is created or written outside `.local/` through one.
 * `isNew` says that the outbox itself did not exist.
 */
async function prepareOutbox(
  repositoryRoot: string,
  directory: string,
): Promise<{ readonly target: string; readonly isNew: boolean }> {
  const target = path.resolve(repositoryRoot, directory);
  if (!isInside(path.join(repositoryRoot, '.local'), target)) {
    throw refused('the outbox must be a folder inside .local/');
  }
  const relative = path.relative(repositoryRoot, target);

  let current = repositoryRoot;
  let isNew = false;
  for (const segment of relative.split(path.sep)) {
    current = path.join(current, segment);
    isNew = await mkdir(current, { mode: 0o700 }).then(
      () => true,
      (error: unknown) => {
        if (!alreadyExists(error)) throw error;
        return false;
      },
    );
    // `lstat` describes a link itself, which is therefore not a directory.
    if (!(await lstat(current)).isDirectory()) {
      throw refused('the outbox path holds a link, a junction, or a file');
    }
  }

  const expected = path.join(await realpath(repositoryRoot), relative);
  if (path.relative(expected, await realpath(target)) !== '') {
    throw refused('the outbox does not resolve to its place inside .local/');
  }
  return { target, isNew };
}

/** Fails, so that startup fails, unless every condition of BR-AUTH-10 holds. */
export async function createFileMailSender({
  config,
  appBaseUrl,
  nodeEnv,
  repositoryRoot = REPOSITORY_ROOT,
  restrictAccess = restrictToCurrentUser,
}: FileMailOptions): Promise<MailSender> {
  if (nodeEnv !== 'development' && nodeEnv !== 'test') {
    throw refused('NODE_ENV must be explicitly "development" or "test"');
  }
  if (!isOrigin(appBaseUrl) || !LOOPBACK_URL_HOSTS.includes(new URL(appBaseUrl).hostname)) {
    throw refused('the application URL must be a loopback origin');
  }

  let isRestricted = false;
  const prepare = async () => {
    const outbox = await prepareOutbox(repositoryRoot, config.outboxDirectory).catch(
      (error: unknown) => {
        if (error instanceof MailError) throw error;
        throw refused('the outbox cannot be prepared', { cause: error });
      },
    );
    // At startup, and again for a folder made anew; a failure is tried again.
    if (outbox.isNew) isRestricted = false;
    if (!isRestricted) {
      try {
        restrictAccess(outbox.target);
      } catch (error) {
        throw refused('the outbox cannot be limited to the current account', { cause: error });
      }
      isRestricted = true;
    }
    return outbox.target;
  };
  await prepare();

  return {
    async send({ purpose, to, token, expiresAt }) {
      if (!TOKEN.test(token)) throw new MailError('The message has no usable token.');
      // Checked again: the folder may have been replaced since startup.
      const outbox = await prepare();
      const created = new Date();
      // Neither the recipient nor the token is part of the name.
      const name = `${created.toISOString().replace(/[:.]/g, '-')}-${randomUUID()}.json`;
      const partial = path.join(outbox, `.${name}.tmp`);
      const message = {
        to,
        subject: SUBJECTS[purpose],
        purpose,
        // In the fragment, which browsers send in no request and no referrer.
        link: `${appBaseUrl}${RESET_ROUTE}#token=${token}`,
        createdAt: created.toISOString(),
        expiresAt: expiresAt.toISOString(),
      };
      try {
        await writeFile(partial, `${JSON.stringify(message, null, 2)}\n`, {
          flag: 'wx',
          mode: 0o600,
        });
        // A reader sees a complete message or none.
        await rename(partial, path.join(outbox, name));
      } catch (error) {
        await rm(partial, { force: true }).catch(() => undefined);
        throw new MailError('The message could not be written.', { cause: error });
      }
    },
  };
}

/**
 * The development mail adapter on the real file system. Everything is created in a new
 * folder of this run under `.local/mail-outbox/`, or in the system temporary folder;
 * no other content of `.local/` is read or changed.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir, userInfo } from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { REPOSITORY_ROOT } from '../../config/local-files.js';
import { systemProgram } from '../../shared/restrict-access.js';
import { createFileMailSender, type FileMailOptions, MailError } from './file-mail.js';
import type { CredentialMail } from './mail.js';

const RUN = path.join(REPOSITORY_ROOT, '.local', 'mail-outbox', `test-${randomUUID()}`);
/** Links made by a test, removed one by one so that no target is ever followed. */
const links: string[] = [];
let outside = '';

beforeAll(() => {
  mkdirSync(RUN, { recursive: true });
  outside = mkdtempSync(path.join(tmpdir(), 'bankmanager-mail-'));
});

afterEach(() => {
  for (const link of links.splice(0)) {
    // A junction is removed as a directory on Windows, a symbolic link as a file.
    if (process.platform === 'win32') rmdirSync(link);
    else unlinkSync(link);
  }
});

afterAll(() => {
  rmSync(RUN, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
});

function link(at: string, target: string): void {
  symlinkSync(target, at, 'junction');
  links.push(at);
}

const folder = () => path.join(RUN, randomUUID());

function options(
  outboxDirectory = folder(),
  changes: Partial<FileMailOptions> = {},
): FileMailOptions {
  return {
    config: { transport: 'file', outboxDirectory },
    appBaseUrl: 'http://localhost:5173',
    nodeEnv: 'test',
    ...changes,
  };
}

const message = (changes: Partial<CredentialMail> = {}): CredentialMail => ({
  purpose: 'password_reset',
  to: 'employee@example.test',
  token: randomBytes(32).toString('base64url'),
  expiresAt: new Date('2026-01-15T10:15:00.000Z'),
  ...changes,
});

interface Stored {
  to: string;
  subject: string;
  purpose: string;
  link: string;
  createdAt: string;
  expiresAt: string;
}

const read = (directory: string, name: string) => readFileSync(path.join(directory, name), 'utf8');

describe('T-SEC-25 development mail adapter: refusals', () => {
  it.each([undefined, '', 'production', 'staging', 'Development'])(
    'refuses NODE_ENV "%s" and creates nothing',
    async (nodeEnv) => {
      const directory = folder();
      await expect(createFileMailSender(options(directory, { nodeEnv }))).rejects.toThrow(
        'NODE_ENV',
      );
      expect(readdirSync(RUN)).not.toContain(path.basename(directory));
    },
  );

  it.each([
    'https://bank.example',
    'http://192.0.2.10:5173',
    'http://localhost.evil.example',
    'http://localhost:5173/app',
    'http://user@localhost:5173',
    'not a url',
    '',
  ])('refuses the application URL "%s"', async (appBaseUrl) => {
    await expect(createFileMailSender(options(folder(), { appBaseUrl }))).rejects.toThrow(
      'loopback',
    );
  });

  it.each([
    ['.local itself', path.join(REPOSITORY_ROOT, '.local')],
    ['the repository', REPOSITORY_ROOT],
    ['a sibling name', path.join(REPOSITORY_ROOT, '.localoutbox')],
    ['an escape through ..', path.join(RUN, '..', '..', '..', 'outbox')],
    ['a temporary folder', path.join(tmpdir(), 'bankmanager-outbox')],
    ['a relative path outside', 'server/outbox'],
  ])('refuses %s', async (_label, directory) => {
    await expect(createFileMailSender(options(directory))).rejects.toThrow('inside .local/');
  });

  it('refuses a junction that leads outside, and creates nothing through it', async () => {
    const junction = path.join(RUN, `junction-${randomUUID()}`);
    link(junction, outside);
    for (const directory of [junction, path.join(junction, 'nested')]) {
      await expect(createFileMailSender(options(directory))).rejects.toThrow('link');
    }
    expect(readdirSync(outside)).toStrictEqual([]);
  });

  it('refuses a junction even when its target is inside .local/', async () => {
    const target = folder();
    mkdirSync(target);
    const junction = path.join(RUN, `junction-${randomUUID()}`);
    link(junction, target);
    await expect(createFileMailSender(options(junction))).rejects.toThrow('link');
  });

  it('refuses a junction whose target does not exist', async () => {
    const junction = path.join(RUN, `junction-${randomUUID()}`);
    link(junction, path.join(outside, 'absent'));
    await expect(createFileMailSender(options(junction))).rejects.toThrow(MailError);
    expect(readdirSync(outside)).toStrictEqual([]);
  });

  it('refuses a .local/ folder that is itself a junction', async () => {
    const root = mkdtempSync(path.join(outside, 'root-'));
    const elsewhere = mkdtempSync(path.join(outside, 'elsewhere-'));
    link(path.join(root, '.local'), elsewhere);
    await expect(
      createFileMailSender(options('.local/mail-outbox', { repositoryRoot: root })),
    ).rejects.toThrow('link');
    expect(readdirSync(elsewhere)).toStrictEqual([]);
  });

  it('refuses a file where the folder should be', async () => {
    const file = folder();
    writeFileSync(file, '');
    await expect(createFileMailSender(options(file))).rejects.toThrow(MailError);
  });

  it('refuses to write once the folder was replaced by a junction', async () => {
    const directory = folder();
    const sender = await createFileMailSender(options(directory));
    const target = mkdtempSync(path.join(outside, 'swap-'));
    rmdirSync(directory);
    link(directory, target);
    await expect(sender.send(message())).rejects.toThrow('link');
    expect(readdirSync(target)).toStrictEqual([]);
  });
});

/** What the operating system reports about who may use a file or folder. */
function accessOf(target: string): { readonly entries: number; readonly text: string } {
  const result = spawnSync(systemProgram('icacls.exe'), [target], {
    encoding: 'utf8',
    windowsHide: true,
  });
  if (result.status !== 0) throw new Error('Could not read the permissions.');
  return { entries: result.stdout.split(':(').length - 1, text: result.stdout };
}

describe('T-SEC-25 development mail adapter: access to the outbox', () => {
  const user = userInfo().username;

  it.runIf(process.platform === 'win32')(
    'leaves the current user as the only one who may open the folder and its messages',
    async () => {
      const directory = folder();
      const sender = await createFileMailSender(options(directory));
      await sender.send(message());

      const outbox = accessOf(directory);
      expect(outbox.entries).toBe(1);
      expect(outbox.text).toContain(`\\${user}:(OI)(CI)(F)`);
      const [name = ''] = readdirSync(directory);
      const file = accessOf(path.join(directory, name));
      expect(file.entries).toBe(1);
      expect(file.text).toContain(`\\${user}:(I)(F)`);
    },
  );

  it.runIf(process.platform !== 'win32')('sets the mode of the folder to 0700', async () => {
    const directory = folder();
    mkdirSync(directory, { mode: 0o755 });
    await createFileMailSender(options(directory));

    expect(statSync(directory).mode & 0o777).toBe(0o700);
  });

  it('refuses to start when the folder cannot be limited, naming no cause', async () => {
    const directory = folder();
    const failure = await createFileMailSender(
      options(directory, {
        restrictAccess: () => {
          throw new Error(`Could not restrict access to ${directory}.`);
        },
      }),
    ).then(
      () => undefined,
      (error: unknown) => error,
    );

    expect(failure).toBeInstanceOf(MailError);
    expect((failure as MailError).message).toBe(
      'The development mail adapter is refused: the outbox cannot be limited to the current account.',
    );
  });

  it('limits a folder made anew before writing into it, or writes nothing', async () => {
    const directory = folder();
    let isFailing = false;
    const restrictAccess = vi.fn(() => {
      if (isFailing) throw new Error('refused');
    });
    const sender = await createFileMailSender(options(directory, { restrictAccess }));
    await sender.send(message());
    expect(restrictAccess).toHaveBeenCalledTimes(1);

    rmSync(directory, { recursive: true });
    isFailing = true;
    await expect(sender.send(message())).rejects.toThrow(MailError);
    // The folder now exists, and is still not trusted.
    await expect(sender.send(message())).rejects.toThrow(MailError);
    expect(readdirSync(directory)).toStrictEqual([]);

    isFailing = false;
    await sender.send(message());
    expect(readdirSync(directory)).toHaveLength(1);
    expect(restrictAccess).toHaveBeenCalledTimes(4);
  });
});

describe('T-SEC-25 development mail adapter: messages', () => {
  it('creates a missing folder inside .local/, also from a relative path', async () => {
    const directory = path.join(folder(), 'nested');
    const sender = await createFileMailSender(
      options(path.relative(REPOSITORY_ROOT, directory), { nodeEnv: 'development' }),
    );
    await sender.send(message());
    expect(readdirSync(directory)).toHaveLength(1);
  });

  it.each(['activation', 'password_reset'] as const)(
    'writes a %s message with the token only in the link fragment',
    async (purpose) => {
      const directory = folder();
      const sender = await createFileMailSender(options(directory));
      const mail = message({ purpose });
      await sender.send(mail);

      const [name = ''] = readdirSync(directory);
      const content = read(directory, name);
      const stored = JSON.parse(content) as Stored;
      expect(stored).toMatchObject({
        to: mail.to,
        purpose,
        link: `http://localhost:5173/reset-password#token=${mail.token}`,
        expiresAt: '2026-01-15T10:15:00.000Z',
      });
      expect(Object.keys(stored).sort()).toStrictEqual(
        ['createdAt', 'expiresAt', 'link', 'purpose', 'subject', 'to'].sort(),
      );
      expect(content.split(mail.token)).toHaveLength(2);

      const url = new URL(stored.link);
      expect(url.search).toBe('');
      expect(url.pathname).toBe('/reset-password');
      expect(url.hash).toBe(`#token=${mail.token}`);
    },
  );

  it('gives every message its own file name without personal data or the token', async () => {
    const directory = folder();
    const sender = await createFileMailSender(options(directory));
    const mails = Array.from({ length: 20 }, () => message());
    await Promise.all(mails.map((mail) => sender.send(mail)));

    const names = readdirSync(directory);
    expect(names).toHaveLength(20);
    for (const name of names) {
      expect(name).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-[0-9a-f-]{36}\.json$/);
      expect(name).not.toContain('employee');
      expect(mails.some((mail) => name.includes(mail.token))).toBe(false);
    }
  });

  it.each(['', 'short', `${'a'.repeat(40)}&x=1`, `${'a'.repeat(40)}\n`, 'a'.repeat(300)])(
    'refuses the unusable token "%s" and writes nothing',
    async (token) => {
      const directory = folder();
      const sender = await createFileMailSender(options(directory));
      await expect(sender.send(message({ token }))).rejects.toThrow('no usable token');
      expect(readdirSync(directory)).toStrictEqual([]);
    },
  );

  it('prints and logs nothing, whether it writes or refuses', async () => {
    const written: unknown[] = [];
    const capture = (...values: unknown[]) => {
      written.push(values);
      return true;
    };
    vi.spyOn(process.stdout, 'write').mockImplementation(capture);
    vi.spyOn(process.stderr, 'write').mockImplementation(capture);
    for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      vi.spyOn(console, method).mockImplementation(capture);
    }

    const directory = folder();
    const sender = await createFileMailSender(options(directory));
    const mail = message();
    await sender.send(mail);
    rmSync(directory, { recursive: true });
    writeFileSync(directory, '');
    const failure = await sender.send(mail).then(
      () => undefined,
      (error: unknown) => error,
    );
    vi.restoreAllMocks();

    expect(written).toStrictEqual([]);
    expect(failure).toBeInstanceOf(MailError);
    expect(String(failure)).not.toContain(mail.token);
    expect(String(failure)).not.toContain(mail.to);
  });
});

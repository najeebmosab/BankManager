const WEIGHTS = { debug: 10, info: 20, warn: 30, error: 40, silent: Infinity } as const;

export type LogLevel = keyof typeof WEIGHTS;
type EntryLevel = Exclude<LogLevel, 'silent'>;
type LogFields = Readonly<Record<string, string | number | boolean | undefined>>;
type LogMethod = (message: string, fields?: LogFields) => void;

export type Logger = Readonly<Record<EntryLevel, LogMethod>>;

/**
 * Minimal structured logger: one JSON object per line. Callers pass only explicit,
 * non-sensitive fields; request bodies, query strings, and headers are never logged.
 */
export function createLogger(
  level: LogLevel,
  write: (line: string) => void = (line) => process.stdout.write(`${line}\n`),
): Logger {
  const method =
    (entryLevel: EntryLevel): LogMethod =>
    (message, fields = {}) => {
      if (WEIGHTS[entryLevel] < WEIGHTS[level]) return;
      write(
        JSON.stringify({ ...fields, time: new Date().toISOString(), level: entryLevel, message }),
      );
    };

  return {
    debug: method('debug'),
    info: method('info'),
    warn: method('warn'),
    error: method('error'),
  };
}

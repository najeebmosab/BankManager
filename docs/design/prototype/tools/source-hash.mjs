// Identifies the rendered sources, so that saved results of older code are never reused.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';

const prototype = new URL('../', import.meta.url);

const filesIn = (folder) =>
  readdirSync(new URL(folder, prototype), { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesIn(`${folder}${entry.name}/`) : [`${folder}${entry.name}`],
  );

/** Line endings are normalized, so a checkout does not change the hash. */
export const sourceHash = () => {
  const hash = createHash('sha256');
  ['app.html', 'index.html', ...filesIn('css/'), ...filesIn('js/'), '../tokens/design-tokens.css']
    .sort()
    .forEach((file) => {
      hash.update(file);
      hash.update(readFileSync(new URL(file, prototype), 'utf8').replace(/\r\n/g, '\n'));
    });
  return hash.digest('hex').slice(0, 16);
};

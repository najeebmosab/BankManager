// Checks relative links and anchors in docs/**/*.md and in the design HTML pages, and that
// the design master reference links every authoritative design reference. External links are
// not requested. Run from the repository root:
//   node docs/design/prototype/tools/check-links.mjs
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const walk = (folder) =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(folder, entry.name)) : [join(folder, entry.name)],
  );
const files = [...walk(join(root, 'docs')), join(root, 'README.md'), join(root, 'CLAUDE.md')];

const text = (file) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const withoutCode = (markdown) =>
  markdown.replace(/^(```|~~~)[\s\S]*?^\1[^\n]*$/gm, '').replace(/`[^`\n]*`/g, '``');

/* GitHub heading anchors: lower case, punctuation removed, spaces to hyphens, repeats numbered. */
const anchors = new Map();
const anchorsOf = (file) => {
  if (anchors.has(file)) return anchors.get(file);
  const found = new Set();
  const seen = new Map();
  const source = text(file);
  if (file.endsWith('.md')) {
    const body = source.replace(/^(```|~~~)[\s\S]*?^\1[^\n]*$/gm, '');
    for (const [, heading] of body.matchAll(/^#{1,6}\s+(.+?)\s*#*$/gm)) {
      const slug = heading
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '')
        .replace(/ /g, '-');
      const count = seen.get(slug) || 0;
      seen.set(slug, count + 1);
      found.add(count ? `${slug}-${count}` : slug);
    }
  }
  for (const [, id] of source.matchAll(/\sid="([^"]+)"/g)) found.add(id);
  anchors.set(file, found);
  return found;
};

const linksOf = (file) => {
  if (file.endsWith('.md')) {
    const body = withoutCode(text(file));
    return [
      ...[...body.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)].map((m) => m[1]),
      ...[...body.matchAll(/^\[[^\]]+\]:\s*(\S+)/gm)].map((m) => m[1]),
    ];
  }
  // Static attributes only; links built by script are exercised by the interaction checks.
  const markup = text(file).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, (tag) =>
    tag.slice(0, tag.indexOf('>') + 1),
  );
  return [...markup.matchAll(/\s(?:href|src)="([^"]*)"/g)].map((m) => m[1]);
};

const broken = [];
let checked = 0;
const linked = new Set();
const master = join(root, 'docs/design/DESIGN_MASTER_REFERENCE.md');
for (const file of files.filter((f) => /\.(md|html)$/.test(f))) {
  for (const link of linksOf(file)) {
    if (!link || /^[a-z][a-z0-9+.-]*:/i.test(link)) continue;
    const [pathPart, anchor] = link.split('#');
    const target = pathPart
      ? resolve(dirname(file), decodeURIComponent(pathPart.split('?')[0]))
      : file;
    checked += 1;
    const from = relative(root, file).replaceAll('\\', '/');
    if (!existsSync(target)) {
      broken.push(`${from}: ${link} (missing file)`);
      continue;
    }
    if (file === master) linked.add(target);
    // Fragments of prototype pages are routes handled by script, not element ids.
    if (!anchor || statSync(target).isDirectory() || /[=/]/.test(anchor)) continue;
    if (/\.(md|html)$/.test(target) && !anchorsOf(target).has(decodeURIComponent(anchor)))
      broken.push(`${from}: ${link} (missing anchor)`);
  }
}

/* Authoritative references: top-level design documents and every design folder. */
const design = join(root, 'docs/design');
const missing = readdirSync(design, { withFileTypes: true })
  .filter((entry) => entry.name !== 'DESIGN_MASTER_REFERENCE.md')
  .map((entry) => join(design, entry.name))
  .filter(
    (item) =>
      ![...linked].some(
        (target) =>
          target === item || target.startsWith(item + '\\') || target.startsWith(item + '/'),
      ),
  )
  .map((item) => relative(root, item).replaceAll('\\', '/'));

console.log('links checked', checked, 'broken', broken.length);
broken.forEach((line) => console.log(' ', line));
console.log('design references not linked by the master reference', missing.length);
missing.forEach((line) => console.log(' ', line));
if (broken.length || missing.length) process.exitCode = 1;

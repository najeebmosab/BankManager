// Generates ../../tokens/design-tokens.css from design-tokens.json and prints the
// contrast table used by foundations/colors.md. Run: node docs/design/prototype/tools/build-tokens.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../../tokens/design-tokens.json', import.meta.url));
const target = fileURLToPath(new URL('../../tokens/design-tokens.css', import.meta.url));
const tokens = JSON.parse(readFileSync(source, 'utf8'));

// CSS variable prefix of each token group. Semantic colors keep the names of spec 04.
const groups = [
  ['primitive.color', 'p-'],
  ['semantic.color', ''],
  ['typography', 'font-'],
  ['space', 'space-'],
  ['border', 'border-'],
  ['elevation', 'shadow-'],
  ['size', 'size-'],
  ['layout', 'layout-'],
  ['breakpoint', 'bp-'],
  ['motion', ''],
  ['z', 'z-'],
  ['focus', 'focus-'],
  ['component', 'c-'],
];

const read = (path) => path.split('.').reduce((node, key) => node?.[key], tokens);
const variableOf = (path) => {
  const match = groups.find(([group]) => path.startsWith(`${group}.`));
  if (!match) throw new Error(`Unknown token reference: ${path}`);
  return `--${match[1]}${path.slice(match[0].length + 1)}`;
};
const toCss = (value) =>
  value.replace(/\{([^}]+)\}/g, (_, path) => {
    if (read(path) === undefined) throw new Error(`Missing token: ${path}`);
    return `var(${variableOf(path)})`;
  });

const lines = [
  '/* Generated from design-tokens.json by prototype/tools/build-tokens.mjs. Do not edit. */',
  ':root {',
];
for (const [group] of groups) {
  lines.push(`  /* ${group} */`);
  for (const [name, value] of Object.entries(read(group))) {
    if (name.startsWith('$')) continue;
    lines.push(`  ${variableOf(`${group}.${name}`)}: ${toCss(value)};`);
  }
}
lines.push('}', '');
writeFileSync(target, lines.join('\n'));

const resolve = (value) => value.replace(/\{([^}]+)\}/g, (_, path) => resolve(read(path)));
const color = (name) => resolve(tokens.semantic.color[name]);
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

// [foreground, background, required ratio, use]
const pairs = [
  ['text', 'surface', 4.5, 'Body text'],
  ['text', 'canvas', 4.5, 'Body text on canvas'],
  ['text-secondary', 'surface', 4.5, 'Secondary text'],
  ['text-secondary', 'surface-sunken', 4.5, 'Table headers'],
  ['text-muted', 'surface', 4.5, 'Muted text'],
  ['text-muted', 'canvas', 4.5, 'Muted text on canvas'],
  ['text-muted', 'surface-sunken', 4.5, 'Muted text on sunken surface'],
  ['text-on-soft', 'primary-soft', 4.5, 'Muted text on soft primary'],
  ['text-inverse', 'primary', 4.5, 'Primary button label'],
  ['text-inverse', 'primary-hover', 4.5, 'Primary button hover'],
  ['text-inverse', 'primary-active', 4.5, 'Primary button active'],
  ['text-inverse', 'danger', 4.5, 'Destructive button label'],
  ['text-inverse', 'danger-text', 4.5, 'Destructive button hover'],
  ['primary-text', 'surface', 4.5, 'Links'],
  ['primary-text', 'canvas', 4.5, 'Links on canvas'],
  ['primary-soft-text', 'primary-soft', 4.5, 'Selected state text'],
  ['success-text', 'success-soft', 4.5, 'Success badge and alert'],
  ['success-text', 'surface', 4.5, 'Credit amounts'],
  ['warning-text', 'warning-soft', 4.5, 'Warning badge and alert'],
  ['warning-strong', 'warning-soft', 4.5, 'Warning alert body'],
  ['danger-text', 'danger-soft', 4.5, 'Error alert'],
  ['danger-text', 'surface', 4.5, 'Field error text'],
  ['info-text', 'info-soft', 4.5, 'Info badge and alert'],
  ['neutral-text', 'neutral-soft', 4.5, 'Neutral badge'],
  ['sidebar-text', 'sidebar', 4.5, 'Navigation text'],
  ['sidebar-muted', 'sidebar', 4.5, 'Navigation group labels'],
  ['sidebar-text-active', 'sidebar-hover', 4.5, 'Active navigation item'],
  ['sidebar-accent', 'sidebar', 3, 'Active indicator and focus ring on dark'],
  ['control-border', 'surface', 3, 'Input boundary'],
  ['control-border', 'canvas', 3, 'Input boundary on canvas'],
  ['focus-ring', 'surface', 3, 'Focus indicator'],
  ['focus-ring', 'canvas', 3, 'Focus indicator on canvas'],
  ['chart-deposit', 'surface', 3, 'Chart series'],
  ['chart-withdrawal', 'surface', 3, 'Chart series'],
  ['chart-transfer', 'surface', 3, 'Chart series'],
];

let failures = 0;
console.log('| Foreground | Background | Ratio | Required | Result | Use |');
console.log('|---|---|---:|---:|---|---|');
for (const [fg, bg, required, use] of pairs) {
  const value = ratio(color(fg), color(bg));
  const pass = value >= required;
  if (!pass) failures += 1;
  console.log(
    `| \`${fg}\` ${color(fg)} | \`${bg}\` ${color(bg)} | ${value.toFixed(2)} | ${required} | ${pass ? 'PASS' : 'FAIL'} | ${use} |`,
  );
}
console.log(`\n${pairs.length} pairs, ${failures} failing`);
process.exitCode = failures === 0 ? 0 : 1;

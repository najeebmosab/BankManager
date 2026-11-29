import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import css from '../../../docs/design/tokens/design-tokens.css?raw';
import jsonText from '../../../docs/design/tokens/design-tokens.json?raw';
import base from '../styles/base.css?raw';
import globals from '../styles/globals.css?raw';
import theme from '../styles/theme.css?raw';
import { DURATION, EASE } from './motion';

const json: unknown = JSON.parse(jsonText);

const group = z.record(z.string(), z.unknown());
const tokens = z.object({ motion: group, breakpoint: group }).loose().parse(json);

/** CSS variable prefix of each token group, as in prototype/tools/build-tokens.mjs. */
const PREFIXES: [string, string][] = [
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

function lookup(dotted: string): Record<string, unknown> {
  let node: unknown = json;
  for (const key of dotted.split('.')) node = group.parse(node)[key];
  return group.parse(node);
}

const variableOf = (reference: string): string => {
  for (const [name, prefix] of PREFIXES) {
    if (reference.startsWith(`${name}.`)) return `--${prefix}${reference.slice(name.length + 1)}`;
  }
  throw new Error(`Unknown token reference: ${reference}`);
};

/** Letter case, line breaks, and quote style are Prettier's, so compare without them. */
const normalise = (value: string) =>
  value
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replaceAll('"', "'")
    .replace(/\( /g, '(')
    .replace(/ \)/g, ')')
    .trim();

const motion = (key: string) => z.string().parse(tokens.motion[key]);

describe('design tokens', () => {
  it('keeps the generated CSS equal to the authoritative JSON', () => {
    const declarations = new Map(
      [...css.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)].map((match) => [
        match[1] ?? '',
        normalise(match[2] ?? ''),
      ]),
    );
    const expected = new Map<string, string>();
    for (const [name] of PREFIXES) {
      for (const [key, value] of Object.entries(lookup(name))) {
        if (key.startsWith('$')) continue;
        const text = z.string().parse(value);
        expected.set(
          variableOf(`${name}.${key}`),
          normalise(
            text.replace(/\{([^}]+)\}/g, (_, reference: string) => `var(${variableOf(reference)})`),
          ),
        );
      }
    }

    expect(expected.size).toBeGreaterThan(100);
    expect(declarations).toEqual(expected);
  });

  it('keeps the motion constants equal to the motion tokens', () => {
    for (const [name, seconds] of Object.entries(DURATION)) {
      const key = `duration-${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
      expect(Number.parseFloat(motion(key)), key).toBe(seconds * 1000);
    }
    for (const [name, curve] of Object.entries(EASE)) {
      expect(motion(`ease-${name}`)).toBe(`cubic-bezier(${curve.join(', ')})`);
    }
  });

  it('keeps the literal theme values equal to the tokens', () => {
    for (const name of ['standard', 'enter', 'exit']) {
      expect(theme).toContain(`--ease-${name}: ${motion(`ease-${name}`)};`);
    }
    for (const name of ['sm', 'md', 'lg', 'xl', '2xl']) {
      const pixels = Number.parseFloat(z.string().parse(tokens.breakpoint[name]));
      expect(theme).toContain(`--breakpoint-${name}: ${String(pixels / 16)}rem;`);
    }
  });

  it('uses no raw colors in the application styles', () => {
    for (const source of [globals, theme, base]) {
      expect(source.length).toBeGreaterThan(0);
      expect(source).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsl\(/i);
    }
  });
});

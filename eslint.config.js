import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Blocks imports that cross an architectural boundary (docs/specifications/07, section 6). */
// Static imports, dynamic imports (string or template literal), and `import()` types
// are covered. Paths assembled at run time cannot be checked statically.
const forbidImports = (regex, message) => {
  // A "/" would end the selector's regex literal, so it is written as \u002F.
  const path = `/${regex.replaceAll('/', '\\u002F')}/`;
  return {
    'no-restricted-imports': ['error', { patterns: [{ regex, message }] }],
    'no-restricted-syntax': [
      'error',
      ...[
        `ImportExpression[source.value=${path}]`,
        `ImportExpression > TemplateLiteral.source > TemplateElement[value.raw=${path}]`,
        `TSImportType Literal[value=${path}]`,
      ].map((selector) => ({ selector, message })),
    ],
  };
};

export default defineConfig(
  globalIgnores([
    '**/dist/',
    '**/coverage/',
    'playwright-report/',
    'test-results/',
    'blob-report/',
    '.local/',
  ]),
  {
    files: ['**/*.{js,cjs,mjs,ts,tsx}'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    // Node-side config kept out of the browser project, so it is named explicitly.
    files: ['client/vite.config.ts'],
    languageOptions: {
      parserOptions: { projectService: false, project: './client/tsconfig.node.json' },
    },
  },
  {
    files: ['client/src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite],
    languageOptions: { globals: globals.browser },
    rules: {
      // The ajv adapter of @hookform/resolvers is refused too: the override in
      // package.json lets its optional peer resolve to the ajv 6 of the linter.
      ...forbidImports(
        '(^|/)server(/|$)|^@bankmanager/server|^@hookform/resolvers/ajv(/|$)',
        'The client must not import server code or the unsupported ajv resolver.',
      ),
      // A raw value in the console can expose secrets or personal data.
      'no-console': 'error',
      'no-restricted-properties': [
        'error',
        ...['window', 'globalThis', 'self'].map((object) => ({
          object,
          property: 'console',
          message: 'Report errors through @/lib/error-reporting.',
        })),
      ],
    },
  },
  {
    // The safe error reporter: the one file that writes to the console.
    files: ['client/src/lib/error-reporting.ts'],
    rules: { 'no-console': ['error', { allow: ['error'] }] },
  },
  {
    files: ['server/src/**/*.ts'],
    rules: forbidImports(
      '(^|/)client(/|$)|^@bankmanager/client',
      'The server must not import client code.',
    ),
  },
  {
    // Mongoose declares schema field options as a class, although plain objects are
    // its documented form, so this one rule reports every field definition.
    files: ['server/src/modules/**/*.model.ts'],
    rules: { '@typescript-eslint/no-unsafe-class-instance-assignment': 'off' },
  },
  {
    files: ['server/src/shared/**/*.ts'],
    rules: forbidImports(
      '(^|/)(modules|client)(/|$)|^@bankmanager/client',
      'Shared server code must not import feature modules or client code.',
    ),
  },
  prettier,
);

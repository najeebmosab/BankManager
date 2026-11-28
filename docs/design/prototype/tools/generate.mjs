// Generates the manifest, page specifications, wireframes, galleries, and matrices from the
// screen definitions of the prototype, so that they cannot drift apart. Run from the
// repository root: node docs/design/prototype/tools/generate.mjs
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { sourceHash } from './source-hash.mjs';
import { renderWireframe } from './wireframe.mjs';

const app = new URL('../app.html', import.meta.url).href;
const design = new URL('../../', import.meta.url);
const path = (relative) => fileURLToPath(new URL(relative, design));
const save = (relative, text) => {
  mkdirSync(path(relative.slice(0, relative.lastIndexOf('/') + 1) || './'), { recursive: true });
  writeFileSync(path(relative), text.endsWith('\n') ? text : text + '\n');
};
const readJson = (relative) =>
  existsSync(path(relative)) ? JSON.parse(readFileSync(path(relative), 'utf8')) : null;

const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage();
await page.goto(app);
const all = await page.evaluate(() =>
  JSON.parse(
    JSON.stringify(
      globalThis.BM.screens.map((s) => ({
        ...s,
        breadcrumbs: typeof s.breadcrumbs === 'function' ? [] : s.breadcrumbs,
      })),
    ),
  ),
);
await browser.close();

const screens = all.filter((s) => s.area !== 'Design system');
const slug = (s) =>
  `${s.id}-${s.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')}`;
const merged = (name) => {
  const saved = readJson(`quality/results/${name}.json`);
  if (!saved || saved.source !== sourceHash()) return null;
  const records = Object.values(saved.screens).flat();
  return { records, renders: records.length, generated: saved.generated };
};
const layout = merged('layout');
const axe = merged('axe');
const touch = merged('touch');
const inspected = readJson('quality/visual-inspection.json') || {};

/* Canonical component names (component-catalog/). Aliases used in page specifications. */
const catalog = {
  'application-shell': [
    'AppLayout',
    'AppShell',
    'SidebarNav',
    'Topbar',
    'AppSidebar',
    'AppHeader',
    'Breadcrumbs',
    'UserMenu',
    'NavigationDrawer',
    'AuthLayout',
    'PageHeader',
    'Shell',
    'Sidebar',
    'Header',
    'Drawer',
    'BareLayout',
  ],
  'actions-and-navigation': [
    'Button',
    'IconButton',
    'Link',
    'Menu',
    'DropdownMenu',
    'Tabs',
    'Pagination',
    'QuickActions',
    'RowActions',
    'RowActionsMenu',
    'PermissionGate',
    'ProtectedRoute',
    'Tooltip',
  ],
  'forms-and-selection': [
    'FormField',
    'TextInput',
    'PasswordInput',
    'MoneyInput',
    'TextArea',
    'Select',
    'SearchInput',
    'AccountPicker',
    'CustomerPicker',
    'Combobox',
    'TextField',
    'PasswordField',
    'PermissionGroup',
    'MatrixTable',
    'DateInput',
    'DateRange',
    'Checkbox',
    'RadioGroup',
    'Switch',
    'ErrorSummary',
    'FilterBar',
    'FormGrid',
    'PermissionMatrix',
  ],
  'data-display': [
    'DataTable',
    'RecordList',
    'StatCard',
    'Card',
    'DescriptionList',
    'StatusBadge',
    'Badge',
    'BarChart',
    'Distribution',
    'ActivityChart',
    'ChartTable',
    'TransactionBadge',
    'Details',
    'CopyButton',
    'Chart',
    'Money',
    'CopyableValue',
  ],
  'feedback-and-overlays': [
    'Alert',
    'Toast',
    'EmptyState',
    'ErrorState',
    'LoadingSkeleton',
    'FormDialog',
    'ConfirmDialog',
    'Dialog',
    'Banner',
    'AlertDialog',
    'Spinner',
    'Skeleton',
    'UnsavedChangesDialog',
  ],
  'financial-and-audit': ['Steps', 'ReviewSummary', 'ChangeDiff', 'SubjectSummary', 'Subject'],
};
const groupOf = (name) => {
  const clean = String(name)
    .replace(/\s*\(.*\)$/, '')
    .replace(/[^A-Za-z]/g, '')
    .toLowerCase();
  return Object.keys(catalog).find((g) =>
    catalog[g].some((c) => c.toLowerCase() === clean || c.toLowerCase() + 's' === clean),
  );
};

/* Null unless every registered state of the screen has a record. */
const recordsFor = (result, id) => {
  if (!result) return null;
  const records = result.records.filter((r) => r.id === id);
  const seen = new Set(records.map((r) => r.state));
  const screen = screens.find((s) => s.id === id);
  return screen.states.every((state) => seen.has(state)) ? records : null;
};
const issuesFor = (id) => {
  const records = recordsFor(layout, id);
  if (!records) return null;
  const hard = records.flatMap((r) => r.issues.filter((i) => i.type !== 'table-scrolls'));
  return { renders: records.length, hard: hard.length };
};
const axeFor = (id) => {
  const records = recordsFor(axe, id);
  if (!records) return null;
  return {
    scans: records.length,
    violations: records.reduce((n, r) => n + r.violations.length, 0),
  };
};
const touchFor = (id) => {
  const records = recordsFor(touch, id);
  if (!records) return null;
  const hard = records.flatMap((r) => r.issues.filter((i) => i.type !== 'table-scrolls'));
  return { renders: records.length, hard: hard.length };
};
const statusOf = (id) => {
  const l = issuesFor(id);
  const a = axeFor(id);
  const t = touchFor(id);
  if (!l || !a || !t) return 'NOT_TESTED';
  if (l.hard || a.violations || t.hard) return 'FAIL';
  return inspected[id] ? 'PASS' : 'PARTIAL';
};

const shotDir = (id) =>
  existsSync(path(`screenshots/${id}`)) ? readdirSync(path(`screenshots/${id}`)).sort() : [];
const responsiveShots = (id) =>
  existsSync(path(`responsive-layouts/captures/${id}`))
    ? readdirSync(path(`responsive-layouts/captures/${id}`)).sort(
        (a, b) => parseInt(a, 10) - parseInt(b, 10),
      )
    : [];

/* ---------- wireframes ---------- */
rmSync(path('wireframes'), { recursive: true, force: true });
const missingWire = [];
const wireCards = screens.map((s) => {
  const files = ['desktop', 'mobile'].filter((v) => s.wire?.[v]);
  if (files.length < 2) missingWire.push(s.id);
  files.forEach((v) => save(`wireframes/${slug(s)}-${v}.svg`, renderWireframe(s, v)));
  return `<section><h2>${s.id} · ${s.name}</h2><div>${files.map((v) => `<a href="${slug(s)}-${v}.svg"><img loading="lazy" src="${slug(s)}-${v}.svg" alt="${v} wireframe of ${s.name}" class="${v}"></a>`).join('')}</div></section>`;
});
const galleryPage = (title, intro, body) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title}</title>
    <style>
      body { margin: 0; padding: 1.5rem; background: #f8f9fc; color: #111827; font: 0.875rem/1.5 system-ui, sans-serif; }
      h1 { font-size: 1.5rem; }
      h2 { margin-top: 2rem; font-size: 1rem; }
      section div { display: flex; flex-wrap: wrap; gap: 1rem; align-items: flex-start; }
      figure { margin: 0; }
      figcaption { color: #475569; font-size: 0.75rem; }
      img { display: block; max-width: 100%; height: auto; border: 1px solid #808a9d; border-radius: 4px; background: #fff; }
      img.desktop { width: 44rem; }
      img.mobile { width: 13rem; }
      a { color: #4f46e5; }
    </style>
  </head>
  <body>
    <h1>${title}</h1>
    <p>${intro}</p>
    ${body}
  </body>
</html>
`;
save(
  'wireframes/index.html',
  galleryPage(
    'BankManager wireframes',
    'Low-fidelity structural blueprints, desktop and mobile. Hand-authored block definitions rendered to SVG; they show structure and order, not visual style. The approved visual reference is the high-fidelity design.',
    wireCards.join('\n'),
  ),
);

/* ---------- high-fidelity gallery ---------- */
save(
  'high-fidelity/index.html',
  galleryPage(
    'BankManager high-fidelity designs',
    'Rendered captures of the interactive prototype. Visual design approved on 2026-11-28. The living design is <a href="../prototype/index.html">the Design Studio</a>.',
    screens
      .map(
        (s) =>
          `<section><h2>${s.id} · ${s.name}</h2><div>${shotDir(s.id)
            .map(
              (f) =>
                `<figure><a href="../screenshots/${s.id}/${f}"><img loading="lazy" class="${/-390(-touch)?\.jpg$/.test(f) ? 'mobile' : 'desktop'}" src="../screenshots/${s.id}/${f}" alt="${s.name}, ${f.replace('.jpg', '')}"></a><figcaption>${f.replace('.jpg', '')}</figcaption></figure>`,
            )
            .join('')}</div></section>`,
      )
      .join('\n'),
  ),
);
save(
  'high-fidelity/README.md',
  `# High-fidelity designs\n\nStatus: visual design **APPROVED** on 2026-11-28 ([approval status](../DESIGN_APPROVAL_STATUS.md)).\n\n- Living design: [Design Studio](../prototype/index.html)\n- Rendered captures: [gallery](index.html), files in [screenshots](../screenshots/)\n- Source of each screen: \`../prototype/js/screens/\`\n`,
);

/* ---------- page specifications ---------- */
rmSync(path('page-specifications'), { recursive: true, force: true });
const list = (items, empty = 'None.') =>
  items?.length ? items.map((i) => `- ${i}`).join('\n') : empty;
const missingSpec = [];
const unknownComponents = new Set();
const roleKeys = {
  admin: 'System Administrator',
  manager: 'Bank Manager',
  teller: 'Bank Teller',
  cso: 'Customer Service Officer',
  auditor: 'Auditor',
};
const matrix = readFileSync(path('../specifications/03_REQUIREMENTS_AND_SCOPE.md'), 'utf8');
const permissionRows = Object.fromEntries(
  [...matrix.matchAll(/^\| ([a-zA-Z]+\.[a-zA-Z]+) \|(.*)\|$/gm)].map((m) => [
    m[1],
    m[2].split('|').map((c) => c.trim() === '✓'),
  ]),
);
const rolesFor = (permissions) => {
  if (!permissions.length) return 'Not restricted by permission (see Entry).';
  const names = Object.values(roleKeys).filter((_, i) =>
    permissions.every((p) => permissionRows[p]?.[i]),
  );
  return names.length ? names.join(', ') : 'No default role';
};
for (const s of screens) {
  const spec = s.spec || {};
  const required = [
    'purpose',
    'entry',
    'anatomy',
    'hierarchy',
    'layout',
    'components',
    'data',
    'actions',
    'validation',
    'interaction',
    'success',
    'a11y',
    'rules',
    'api',
    'acceptance',
  ];
  const missing = required.filter((k) => spec[k] === undefined);
  if (missing.length) missingSpec.push(`${s.id}: ${missing.join(', ')}`);
  (spec.components || []).forEach((c) => !groupOf(c) && unknownComponents.add(c));
  const groups = [...new Set((spec.components || []).map(groupOf).filter(Boolean))];
  const states = s.states
    .map((state) => `| \`${state}\` | ${(s.stateNotes?.[state] || '—').replaceAll('|', '\\|')} |`)
    .join('\n');
  const wires = ['desktop', 'mobile']
    .filter((v) => s.wire?.[v])
    .map((v) => `[${v} wireframe](../wireframes/${slug(s)}-${v}.svg)`);
  const shots = shotDir(s.id).map((f) => `[${f.replace('.jpg', '')}](../screenshots/${s.id}/${f})`);
  const responsive = responsiveShots(s.id).map(
    (f) => `[${f.replace('.jpg', '')}](../responsive-layouts/captures/${s.id}/${f})`,
  );
  save(
    `page-specifications/${slug(s)}.md`,
    `# ${s.id} — ${s.name}

Status: visual design **APPROVED** on 2026-11-28; behaviour follows the specifications, and undecided items are listed in the [approval status](../DESIGN_APPROVAL_STATUS.md). Generated from \`prototype/js/screens/\`; edit the screen definition, then run \`generate.mjs\`.
Global rules apply: [responsive behaviour](../responsive-layouts/README.md), [interaction](../interaction-specifications/), [accessibility](../foundations/accessibility.md), [tokens](../tokens/design-tokens.json).

## Overview

| Item | Value |
|---|---|
| Area | ${s.area} |
| Kind | ${s.kind} |
| Route or entry point | ${s.route || '—'} |
| Opens over | ${s.parent || '—'} |
| Required permissions | ${s.permissions.length ? s.permissions.map((p) => `\`${p}\``).join(' + ') : 'none'} |
| Default roles that qualify | ${rolesFor(s.permissions)} |
| Business rules | ${(spec.rules || []).join(', ') || '—'} |
| API contracts | ${(spec.api || []).join(', ') || '—'} |
| Prototype | [open](../prototype/app.html#/${s.id}) |

## Purpose and entry

${spec.purpose || '—'}

Entry: ${spec.entry || '—'}

## Page anatomy

${list(spec.anatomy)}

## Visual hierarchy

${spec.hierarchy || '—'}

## Layout

| Range | Behaviour |
|---|---|
| Desktop (1024px and above) | ${spec.layout?.desktop || '—'} |
| Tablet (768–1023px) | ${spec.layout?.tablet || '—'} |
| Mobile (below 768px) | ${spec.layout?.mobile || '—'} |
| Wide and UltraWide (1920px and above) | ${spec.layout?.wide || '—'} |

## Components and tokens

${list(spec.components)}

Catalog sections: ${groups.map((g) => `[${g}](../component-catalog/${g}.md)`).join(', ') || '—'}. Tokens are applied through these components; the page defines none of its own.

## Data requirements

${list(spec.data)}

## User actions

${list(spec.actions)}

## Validation

${list(spec.validation, 'No input is accepted.')}

## Interaction

${list(spec.interaction)}

## States

| State | Behaviour |
|---|---|
${states}

Success: ${spec.success || '—'}

## Accessibility

${list(spec.a11y)}

## Visual references

- Wireframes: ${wires.join(', ') || 'missing'}
- High fidelity: ${shots.join(', ') || 'not captured'}
- Every viewport: ${responsive.join(', ') || 'not in the representative capture set; covered by automated layout checks'}

## Implementation acceptance criteria

${list(spec.acceptance)}
- The rendered page matches the high-fidelity reference at 390×844 and 1440×900, and passes the responsive and accessibility checks for its states.
`,
  );
}
save(
  'page-specifications/README.md',
  `# Page specifications\n\nOne file per designed page, dialog, and state view. Visual design **APPROVED** on 2026-11-28.\n\n| ID | Name | Area | Kind |\n|---|---|---|---|\n${screens.map((s) => `| [${s.id}](${slug(s)}.md) | ${s.name} | ${s.area} | ${s.kind} |`).join('\n')}\n`,
);

/* ---------- inventory, matrices, manifest ---------- */
const stateCount = screens.reduce((n, s) => n + s.states.length, 0);
save(
  'information-architecture/screen-inventory.md',
  `# Screen inventory

Generated by \`generate.mjs\`. ${screens.length} designed screens (${screens.filter((s) => s.kind === 'page').length} pages and subviews, ${screens.filter((s) => s.kind === 'dialog').length} dialogs, ${screens.filter((s) => s.kind === 'state').length} state views) with ${stateCount} states. Routes are those of [05 §3](../../specifications/05_UI_UX_SPECIFICATION.md#3-page-inventory); dialogs and states add no route.

| ID | Screen | Kind | Route or entry | Permissions | States |
|---|---|---|---|---|---|
${screens.map((s) => `| [${s.id}](../page-specifications/${slug(s)}.md) | ${s.name} | ${s.kind} | ${s.route || '—'} | ${s.permissions.join(' + ') || '—'} | ${s.states.join(', ')} |`).join('\n')}
`,
);

const stageOf = (s) =>
  ({
    Authentication: '04',
    Shell: '03B',
    System: '03B',
    'Design system': '03B',
    Dashboard: '09',
    Customers: '06',
    Accounts: '07',
    Transactions: '08',
    Employees: '05',
    Roles: '05',
    Reports: '09',
    Audit: '10',
    Settings: '10',
    Profile: '10',
  })[s.area] || '—';
save(
  'handoff/PAGE_IMPLEMENTATION_MATRIX.md',
  `# Page implementation matrix

Generated by \`generate.mjs\`. Implementation status of every row: not started. Stage numbers follow the [development plan](../../specifications/12_DEVELOPMENT_PLAN.md).

| ID | Screen | Stage | Permissions | API | Rules | Specification |
|---|---|---|---|---|---|---|
${screens.map((s) => `| ${s.id} | ${s.name} | ${stageOf(s)} | ${s.permissions.join(' + ') || '—'} | ${(s.spec?.api || []).join(', ') || '—'} | ${(s.spec?.rules || []).join(', ') || '—'} | [spec](../page-specifications/${slug(s)}.md) |`).join('\n')}
`,
);

const usage = {};
screens.forEach((s) =>
  (s.spec?.components || []).forEach((c) =>
    (usage[String(c).replace(/\s*\(.*\)$/, '')] ||= new Set()).add(s.id),
  ),
);
save(
  'component-catalog/USAGE.md',
  `# Component usage\n\nGenerated from the page specifications.\n\n| Component | Catalog | Used by |\n|---|---|---|\n${Object.keys(
    usage,
  )
    .sort()
    .map(
      (c) =>
        `| ${c} | ${groupOf(c) ? `[${groupOf(c)}](${groupOf(c)}.md)` : '—'} | ${[...usage[c]].join(', ')} |`,
    )
    .join('\n')}\n`,
);

const manifest = {
  name: 'BankManager design manifest',
  version: '0.2.0',
  generated: new Date().toISOString().slice(0, 10),
  approval: 'VISUAL_DESIGN_APPROVED',
  approvalRecord: 'DESIGN_APPROVAL_STATUS.md',
  approvalMeaning: {
    VISUAL_APPROVED:
      'The owner inspected the design and approved its visual direction on 2026-11-28. Financial, security, and architectural decisions are not approved by this.',
    VISUAL_APPROVED_THEN_CHANGED:
      'Approved visually, then changed on 2026-11-28 for financial safety; the owner has not inspected the change.',
  },
  master: 'DESIGN_MASTER_REFERENCE.md',
  prototype: 'prototype/index.html',
  tokens: 'tokens/design-tokens.json',
  qaStatusMeaning: {
    PASS: 'Automated layout, touch-emulation, and axe checks found nothing, and captures of every state at 1440 and of the default state at 390 were inspected by eye. It is not an accessibility conformance claim or a device test.',
    PARTIAL:
      'Automated checks found nothing; the captures needed for PASS were not all inspected by eye.',
    FAIL: 'An automated check reports an open finding.',
    NOT_TESTED: 'Checks have not run.',
  },
  screens: Object.fromEntries(
    screens.map((s) => [
      s.id,
      {
        name: s.name,
        area: s.area,
        kind: s.kind,
        route: s.route || null,
        parent: s.parent || null,
        prototype: `prototype/app.html#/${s.id}`,
        businessSpecification: { rules: s.spec?.rules || [], api: s.spec?.api || [] },
        permissions: s.permissions,
        specification: `page-specifications/${slug(s)}.md`,
        wireframes: ['desktop', 'mobile']
          .filter((v) => s.wire?.[v])
          .map((v) => `wireframes/${slug(s)}-${v}.svg`),
        highFidelity: shotDir(s.id).map((f) => `screenshots/${s.id}/${f}`),
        responsive: responsiveShots(s.id).map((f) => `responsive-layouts/captures/${s.id}/${f}`),
        components: s.spec?.components || [],
        interactionSpecifications: [
          'interaction-specifications/global-interaction.md',
          ...(s.kind === 'dialog' ? ['interaction-specifications/dialogs-and-forms.md'] : []),
          ...(s.id.startsWith('TXN') ? ['interaction-specifications/financial-flows.md'] : []),
        ],
        states: s.states,
        qa: {
          status: statusOf(s.id),
          layout: issuesFor(s.id),
          axe: axeFor(s.id),
          touchEmulation: touchFor(s.id),
          visuallyInspected: inspected[s.id] || null,
        },
        ownerApproval: ['TXN-D1', 'TXN-D2', 'TXN-D3', 'TXN-03'].includes(s.id)
          ? 'VISUAL_APPROVED_THEN_CHANGED'
          : 'VISUAL_APPROVED',
      },
    ]),
  ),
};
save('DESIGN_MANIFEST.json', JSON.stringify(manifest, null, 2));

const widths = [
  320, 360, 375, 390, 414, 430, 480, 600, 640, 768, 820, 1024, 1280, 1366, 1440, 1536, 1920, 2560,
  3440, 3840,
];
const cell = (id, width) => {
  if (!layout) return 'NT';
  const records = layout.records.filter((r) => r.id === id && r.width === width && !r.variant);
  if (!records.length) return 'NT';
  const bad = records.some((r) => r.issues.some((i) => i.type !== 'table-scrolls'));
  if (bad) return 'FAIL';
  const seen = (inspected[id]?.widths || []).includes(width);
  return seen ? 'V' : 'A';
};
save(
  'quality/RESPONSIVE_TEST_MATRIX.md',
  `# Responsive test matrix

Generated by \`generate.mjs\` from \`results/layout.json\` (${layout ? `${layout.renders} renders, ${layout.generated.slice(0, 10)}` : 'not run'}) and \`visual-inspection.json\`. Browser: installed Microsoft Edge, headless, CSS pixel viewports at device scale factor 1.

- **A** — automated layout checks passed (page overflow, elements outside the viewport, clipped content, target size, names, duplicate IDs, one h1, dialog fit). Not inspected by eye at this width.
- **V** — automated checks passed and a capture at this width was inspected by eye (not necessarily of every state).
- **FAIL** — an automated finding is open. **NT** — not tested.

| Screen | ${widths.join(' | ')} |
|---|${widths.map(() => ':-:').join('|')}|
${screens.map((s) => `| ${s.id} | ${widths.map((w) => cell(s.id, w)).join(' | ')} |`).join('\n')}

Additional runs: every state at 320, 390, 768, and 1440; 320×256 (400% reflow of 1280×1024), 640×360 (200% of 1280×720), and landscape 568×320, 844×390, 932×430, and 1180×820 (every state of dialogs and transaction screens, the default state of other screens); five non-administrator roles (default state) at 390 and 1440.

Touch: ${touch ? `${touch.renders} renders` : 'not run'}, every state at 390×844 and 820×1180 in Edge with touch emulation (coarse pointer), including a 44px target check. Captures of transaction states at 390 are saved as \`screenshots/<ID>/<state>-390-touch.jpg\`. Emulation is not a test on a device.
`,
);

console.log({
  screens: screens.length,
  states: stateCount,
  missingSpec,
  missingWire,
  unknownComponents: [...unknownComponents],
  qa: Object.values(manifest.screens).reduce(
    (m, s) => ((m[s.qa.status] = (m[s.qa.status] || 0) + 1), m),
    {},
  ),
});

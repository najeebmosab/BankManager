// Keyboard, focus, dialog, form validation, permission visibility, financial flow, and
// reduced-motion checks on the rendered prototype. Run from the repository root:
//   node docs/design/prototype/tools/interaction.mjs [group,group]
// Without groups every group runs. With groups, their results replace the saved ones of the
// same sources, so the groups can run in small batches. Results: ../../quality/results/
import { readFileSync } from 'node:fs';
import { createHarness, path, readResult, writeResult } from './harness.mjs';
import { sourceHash } from './source-hash.mjs';

const harness = await createHarness();
const { open, resize, product } = harness;
const results = [];
const check = (group, id, name, pass, detail = '') =>
  results.push({ group, id, name, pass: Boolean(pass), detail });
const evaluate = (fn, arg) => harness.page.evaluate(fn, arg);
const inDialog = () =>
  evaluate(() => Boolean(globalThis.document.activeElement?.closest('.dialog, .drawer__panel')));
const focused = () =>
  evaluate(() => globalThis.document.activeElement?.outerHTML.slice(0, 120) || '');

async function dialogs() {
  await resize(1440, 900);
  for (const screen of product.filter((s) => s.kind === 'dialog')) {
    await open(screen.id);
    const page = harness.page;
    if (!(await page.$('.dialog'))) {
      check('dialogs', screen.id, 'dialog renders', false);
      continue;
    }
    check('dialogs', screen.id, 'initial focus inside dialog', await inDialog(), await focused());
    let trapped = true;
    for (let i = 0; i < 40; i += 1) {
      await page.keyboard.press(i % 5 === 4 ? 'Shift+Tab' : 'Tab');
      trapped &&= await inDialog();
    }
    check('dialogs', screen.id, 'Tab stays inside dialog', trapped);
    check(
      'dialogs',
      screen.id,
      'background inert',
      await evaluate(() => globalThis.document.getElementById('app-root').inert),
    );
    check(
      'dialogs',
      screen.id,
      'labelled by its title',
      await evaluate(() => {
        const node = globalThis.document.querySelector('.dialog');
        const title = globalThis.document.getElementById(node.getAttribute('aria-labelledby'));
        return Boolean(title?.textContent.trim()) && node.getAttribute('aria-modal') === 'true';
      }),
    );
    const busy = Boolean(await page.$('.dialog[data-busy]'));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(80);
    const stillOpen = Boolean(await page.$('.dialog'));
    check(
      'dialogs',
      screen.id,
      busy ? 'busy dialog ignores Escape' : 'Escape closes',
      busy ? stillOpen : !stillOpen,
    );
  }
}

async function shell() {
  await resize(1440, 900);
  await open('CUS-D1');
  let page = harness.page;
  await page.fill('.dialog input[name]', 'Draft');
  await page.keyboard.press('Escape');
  check('keyboard', 'CUS-D1', 'dirty form asks before closing', await page.$('#discard-title'));
  await page.keyboard.press('Escape');
  check(
    'keyboard',
    'CUS-D1',
    'keep editing preserves input',
    (await page.inputValue('.dialog input[name]')) === 'Draft',
  );

  await open('TXN-01');
  await page.focus('.page-header__actions [data-go="TXN-D1"]');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.dialog');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.dialog', { state: 'detached' });
  await page.waitForTimeout(80);
  check(
    'keyboard',
    'TXN-01',
    'focus returns to the dialog trigger',
    await evaluate(() => globalThis.document.activeElement?.dataset.go === 'TXN-D1'),
    await focused(),
  );

  await open('CUS-01');
  await evaluate(() => globalThis.document.activeElement?.blur());
  await page.keyboard.press('Tab');
  const skip = await evaluate(() =>
    globalThis.document.activeElement?.classList.contains('skip-link'),
  );
  check('keyboard', 'CUS-01', 'skip link is the first Tab stop', skip, skip ? '' : await focused());
  await page.keyboard.press('Enter');
  check(
    'keyboard',
    'CUS-01',
    'skip link moves focus to main content and keeps the page',
    await evaluate(
      () =>
        Boolean(globalThis.document.activeElement?.closest('main')) &&
        globalThis.location.hash.includes('CUS-01'),
    ),
    await focused(),
  );

  await open('CUS-01');
  await page.focus('.user-trigger');
  await page.keyboard.press('Enter');
  const first = await evaluate(
    () => globalThis.document.activeElement?.getAttribute('role') === 'menuitem',
  );
  const one = await focused();
  await page.keyboard.press('ArrowDown');
  const moved = one !== (await focused());
  await page.keyboard.press('Escape');
  check('keyboard', 'shell', 'user menu opens on the first item and arrows move', first && moved);
  check(
    'keyboard',
    'shell',
    'Escape closes the menu and returns focus',
    await evaluate(
      () => globalThis.document.activeElement?.getAttribute('aria-expanded') === 'false',
    ),
  );

  await resize(390, 844);
  await open('CUS-01');
  page = harness.page;
  await page.focus('[data-drawer-open]');
  await page.keyboard.press('Enter');
  check('keyboard', 'shell', 'drawer takes focus', await inDialog());
  let kept = true;
  for (let i = 0; i < 20; i += 1) {
    await page.keyboard.press('Tab');
    kept &&= await inDialog();
  }
  check('keyboard', 'shell', 'Tab stays in the drawer', kept);
  await page.keyboard.press('Escape');
  check(
    'keyboard',
    'shell',
    'Escape closes the drawer and returns focus',
    await evaluate(
      () =>
        globalThis.document.getElementById('drawer').hidden &&
        globalThis.document.activeElement?.hasAttribute('data-drawer-open'),
    ),
  );

  // A route change moves focus to the page heading.
  await resize(1440, 900);
  await open('CUS-01');
  await page.click('.sidebar a[href*="ACC-01"]');
  await page.waitForTimeout(100);
  check(
    'keyboard',
    'shell',
    'navigation moves focus to the new heading',
    await evaluate(() => globalThis.document.activeElement?.tagName === 'H1'),
    await focused(),
  );
}

async function focusVisibility() {
  for (const target of [
    'AUTH-01',
    'DSH-01',
    'CUS-01',
    'ACC-02',
    'TXN-01',
    'ROL-03',
    'SET-01',
    'CUS-D1',
    'ROL-D1',
    'TXN-D3?state=filled',
    'TXN-D2?state=unknown',
  ]) {
    const [id, query] = target.split('?');
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
    ]) {
      await resize(width, height);
      await open(id, query);
      const problems = [];
      for (let i = 0; i < 60; i += 1) {
        await harness.page.keyboard.press('Tab');
        await harness.page.waitForTimeout(25);
        const problem = await evaluate(() => {
          const node = globalThis.document.activeElement;
          if (!node || node === globalThis.document.body) return null;
          const box = node.getBoundingClientRect();
          const name = (node.getAttribute('aria-label') || node.textContent || node.name || '')
            .trim()
            .slice(0, 40);
          // The indicator must be a visible difference from the unfocused rendering.
          const look = () =>
            [node, node.parentElement, node.closest('label')]
              .filter(Boolean)
              .map((n) => {
                const c = globalThis.getComputedStyle(n);
                return [
                  c.outlineStyle === 'none' ? '' : c.outlineStyle + c.outlineWidth + c.outlineColor,
                  c.boxShadow,
                  c.borderColor,
                  c.backgroundColor,
                  c.textDecorationLine,
                  c.opacity,
                  c.transform,
                  c.clipPath,
                ].join('|');
              })
              .join('~');
          const focusedLook = look();
          node.blur();
          const plainLook = look();
          // blur() does not leave the picker button inside a date field; there the ring is read.
          const stuck = node.matches(':focus-within');
          node.focus({ preventScroll: true });
          if (stuck && globalThis.getComputedStyle(node).outlineStyle !== 'none') return null;
          if (focusedLook === plainLook) return `no indicator: ${node.tagName} ${name}`;
          // Fully hidden behind other content (WCAG 2.4.11).
          const points = [0.15, 0.5, 0.85].map((f) => [
            box.left + box.width * f,
            box.top + Math.min(box.height / 2, 12),
          ]);
          const covered = points.every(([x, y]) => {
            const top = globalThis.document.elementFromPoint(
              Math.min(Math.max(x, 0), globalThis.innerWidth - 1),
              Math.min(Math.max(y, 0), globalThis.innerHeight - 1),
            );
            return (
              top &&
              !node.contains(top) &&
              !top.contains(node) &&
              !(node.labels && [...node.labels].some((l) => l.contains(top)))
            );
          });
          const over = globalThis.document.elementFromPoint(
            points[1][0],
            Math.max(points[1][1], 0),
          );
          return covered
            ? `obscured: ${node.tagName} ${name} by ${over?.className} at ${Math.round(box.left)},${Math.round(box.top)}`
            : null;
        });
        if (problem) problems.push(problem);
      }
      check(
        'focus',
        id,
        `${query ? query + ': ' : ''}focus visible and not obscured at ${width}px (first 60 stops)`,
        problems.length === 0,
        [...new Set(problems)].slice(0, 5).join('; '),
      );
    }
  }
}

async function forms() {
  await resize(1440, 900);
  for (const screen of harness.screens.filter((s) => s.area !== 'Design system')) {
    await open(screen.id);
    const scope = screen.kind === 'dialog' ? '.dialog' : 'main, .auth__card, .bare';
    const found = await evaluate((selector) => {
      const form = [...globalThis.document.querySelectorAll(selector)]
        .flatMap((n) => [...n.querySelectorAll('form[data-sim]')])
        .at(0);
      if (!form) return null;
      const required = [...form.querySelectorAll('[required]:not([disabled]):not([readonly])')];
      required.forEach((c) => {
        if (c.type === 'checkbox' || c.type === 'radio') c.checked = false;
        else c.value = '';
      });
      const button = form.querySelector('button[type="submit"]:not([disabled])');
      const group = form.querySelector('[data-require-one]');
      group?.querySelectorAll('input:not(:disabled)').forEach((c) => (c.checked = false));
      if (!button || (!required.length && !group)) return { skipped: true };
      button.click();
      return { required: required.length };
    }, scope);
    if (!found || found.skipped) continue;
    await harness.page.waitForTimeout(80);
    const state = await evaluate(() => ({
      invalid: globalThis.document.querySelectorAll('[aria-invalid="true"]').length,
      messages: [...globalThis.document.querySelectorAll('.field__error')].filter(
        (n) => n.textContent.trim() && n.getClientRects().length,
      ).length,
      focusOk: Boolean(
        globalThis.document.activeElement?.matches(
          '[aria-invalid="true"], [data-require-one] input, input[type="checkbox"], input[type="radio"]',
        ),
      ),
      busy: Boolean(globalThis.document.querySelector('[aria-busy="true"]')),
    }));
    check(
      'forms',
      screen.id,
      'empty required input is refused with a message',
      (state.invalid > 0 || state.messages > 0) && !state.busy,
      JSON.stringify(state),
    );
    check(
      'forms',
      screen.id,
      'focus moves to a problem field',
      state.focusOk,
      state.focusOk ? '' : await focused(),
    );
  }
}

async function financial() {
  await resize(1440, 900);
  for (const id of ['TXN-D1', 'TXN-D2', 'TXN-D3']) {
    await open(id);
    const page = harness.page;
    check(
      'financial',
      id,
      'a new entry is empty: no account, amount, or description',
      await evaluate(
        () =>
          !globalThis.document.querySelector('.dialog input[type="radio"]:checked') &&
          [
            ...globalThis.document.querySelectorAll(
              '.dialog input[name="amount"], .dialog textarea',
            ),
          ].length >= 1 &&
          [
            ...globalThis.document.querySelectorAll(
              '.dialog input[name="amount"], .dialog textarea',
            ),
          ].every((n) => n.value === ''),
      ),
    );
    await page.click('.dialog button[type="submit"]');
    await page.waitForTimeout(60);
    const sides = id === 'TXN-D3' ? 2 : 1;
    check(
      'financial',
      id,
      'one pass reports every missing account with the other fields',
      await evaluate((count) => {
        const doc = globalThis.document;
        const links = [...doc.querySelectorAll('.dialog [data-error-summary] a')];
        return (
          links.filter((a) => /^Choose a /.test(a.textContent)).length === count &&
          links.length > count &&
          links.every((a) => doc.getElementById(a.dataset.focus)) &&
          doc.activeElement?.type === 'radio' &&
          doc.activeElement.getAttribute('aria-invalid') === 'true'
        );
      }, sides),
    );
    await page.fill('.dialog input[name="amount"]', '1234.5');
    for (let i = 0; i < sides; i += 1) {
      await page
        .locator('.account-picker')
        .nth(i)
        .locator('input[type="radio"]:not(:disabled)')
        .nth(i)
        .check();
    }
    await page.fill('.dialog textarea', 'Counter operation');
    await page.click('.dialog button[type="submit"]');
    const confirm = await page.waitForSelector('[data-action="confirm"]', { timeout: 4000 });
    const text = await page.innerText('.dialog');
    check('financial', id, 'review shows the formatted amount', text.includes('₪1,234.50'));
    check(
      'financial',
      id,
      'confirm button names the amount',
      (await confirm.innerText()).includes('₪1,234.50'),
    );
    check(
      'financial',
      id,
      'confirm button is not focused on review',
      await evaluate(() => globalThis.document.activeElement?.dataset.action !== 'confirm'),
    );
    await confirm.dblclick();
    await page.waitForSelector('.dialog[data-busy]', { timeout: 2000 });
    check(
      'financial',
      id,
      'no enabled action while sending',
      (await page.$$('.dialog button:not([disabled]):not([aria-label^="Copy"])')).length === 0,
    );
    await page.waitForSelector('.success-mark', { timeout: 5000 });
    check('financial', id, 'one confirmation reaches a receipt', true);

    for (const [value, label] of [
      ['12.505', 'three decimals'],
      ['0', 'zero'],
      ['-5', 'negative'],
      ['1e3', 'exponent'],
      ['1000000.01', 'above the transaction limit'],
    ]) {
      await open(id, 'state=filled');
      await page.fill('.dialog input[name="amount"]', value);
      await page.click('.dialog button[type="submit"]');
      await page.waitForTimeout(60);
      check(
        'financial',
        id,
        `${label} is refused`,
        (await page.$('.dialog input[name="amount"][aria-invalid="true"]')) &&
          !(await page.$('[data-action="confirm"]')),
      );
    }
    for (const state of ['unknown', 'unknown-retry-refused']) {
      await open(id, `state=${state}`);
      const body = await page.innerText('.dialog');
      check(
        'financial',
        id,
        `${state} never reports failure`,
        !/\b(failed|failure|declined|unsuccessful)\b/i.test(body) &&
          !(await page.$('.dialog .alert--danger')),
      );
      check(
        'financial',
        id,
        `${state} offers no new submission`,
        !(await page.$('.dialog [data-action="confirm"]')),
      );
    }
  }
}

// Wording that would tell an employee an unconfirmed operation did not happen.
const neverSay =
  /nothing (was|has been) sent|no money (was )?moved|\b(failed|failure|declined|unsuccessful)\b/i;
const rootText = () => evaluate(() => globalThis.document.getElementById('root').innerText);
const buttonState = (label) =>
  evaluate((text) => {
    const found = [...globalThis.document.querySelectorAll('#main button')].find(
      (b) => b.innerText.trim() === text,
    );
    return found ? (found.disabled ? 'disabled' : 'enabled') : 'absent';
  }, label);
const warningShown = () =>
  evaluate(() =>
    [...globalThis.document.querySelectorAll('#main .alert--warning')].some((n) =>
      n.innerText.includes('no confirmed outcome'),
    ),
  );
const goto = async (hash) => {
  await evaluate((value) => {
    globalThis.location.hash = value;
  }, hash);
  await harness.page.waitForTimeout(80);
};

async function recovery() {
  await resize(1440, 900);
  const unresolved = [
    ...['TXN-D1', 'TXN-D2', 'TXN-D3'].flatMap((id) =>
      [
        'unknown',
        'unknown-retrying',
        'unknown-retry-refused',
        'with-unresolved',
        'unresolved-match',
      ].map((state) => [id, state]),
    ),
    ['TXN-01', 'unresolved'],
    ...[
      'default',
      'history-viewed',
      'retry-refused',
      'overdue',
      'no-history-access',
      'no-account-access',
      'several',
    ].map((state) => ['TXN-03', state]),
  ];
  for (const [id, state] of unresolved) {
    await open(id, `state=${state}`);
    const text = await rootText();
    const red = await harness.page.$('#root .alert--danger');
    check(
      'recovery',
      id,
      `${state}: never says it was not performed, and is not red`,
      !neverSay.test(text) && !red,
      text.match(neverSay)?.[0] || '',
    );
  }

  await open('TXN-D2', 'state=unknown');
  await harness.page.keyboard.press('Escape');
  await harness.page.waitForTimeout(100);
  check('recovery', 'TXN-D2', 'closing the unknown dialog keeps the warning', await warningShown());
  for (const id of ['DSH-01', 'CUS-01', 'ACC-01', 'PRF-01']) {
    await harness.page.click(id === 'PRF-01' ? '.user-trigger' : `.sidebar a[data-go="${id}"]`);
    if (id === 'PRF-01') await harness.page.click('[role="menuitem"][data-go="PRF-01"]');
    await harness.page.waitForTimeout(100);
    check('recovery', id, 'warning follows the employee to this page', await warningShown());
  }

  await open('TXN-D2', 'state=with-unresolved');
  let page = harness.page;
  await page.click('.dialog button[type="submit"]');
  await page.waitForTimeout(80);
  check(
    'recovery',
    'TXN-D2',
    'acknowledgement is required while an entry is unresolved',
    (await page.$('.dialog input[name="separate"][aria-invalid="true"]')) &&
      !(await page.$('[data-action="confirm"]')),
  );
  await page.check('.dialog input[name="separate"]');
  await page.click('.dialog button[type="submit"]');
  await page.waitForTimeout(120);
  check(
    'recovery',
    'TXN-D2',
    'a replacement of the unresolved operation cannot be confirmed',
    (await page.innerText('.dialog')).includes('matches your unresolved') &&
      !(await page.$('[data-action="confirm"]')),
  );
  await open('TXN-D2', 'state=with-unresolved');
  await page.fill('.dialog input[name="amount"]', '90');
  await page.check('.dialog input[name="separate"]');
  await page.click('.dialog button[type="submit"]');
  await page.waitForSelector('[data-action="confirm"]', { timeout: 4000 });
  check(
    'recovery',
    'TXN-D2',
    'a different operation reaches review with a reminder',
    (await page.innerText('.dialog')).includes('still unresolved'),
  );

  /* No state offers to complete a request by hand, with or without history. */
  const manual = /found|mark|complete|resolve manually/i;
  for (const state of [
    'default',
    'history-viewed',
    'overdue',
    'no-history-access',
    'no-account-access',
  ]) {
    await open('TXN-03', `state=${state}`);
    const labels = await harness.page.$$eval('#main button', (list) =>
      list.map((b) => b.innerText.trim()),
    );
    check(
      'recovery',
      'TXN-03',
      `${state}: offers no manual resolution`,
      !labels.some((label) => manual.test(label)) && labels.includes('Retry safely'),
      labels.join(', '),
    );
  }
  await open('TXN-03', 'state=history-viewed');
  check(
    'recovery',
    'TXN-03',
    'history viewed: says that history does not settle the request',
    /History does not settle this request/.test(await rootText()) &&
      /Outcome unknown/.test(await rootText()),
  );

  /* Nothing but a returned transaction releases an unresolved entry (D-13). */
  for (const [id, state] of unresolved) {
    await open(id, `state=${state}`);
    const controls = await harness.page.$$eval('#root button, #root a', (list) =>
      list.map((n) => `${n.innerText} ${n.getAttribute('aria-label') || ''}`.trim()),
    );
    const release = controls.find((label) =>
      /abandon|discard|dismiss|remove|forget|start over/i.test(label),
    );
    check(
      'recovery',
      id,
      `${state}: offers no way to abandon or discard the request`,
      !release && !/abandon/i.test(await rootText()),
      release || '',
    );
  }
  await open('TXN-D2', 'state=filled');
  const source = await evaluate(
    () => globalThis.document.querySelector('input[name="source"]:checked').id,
  );
  await open('TXN-03', 'state=overdue');
  check(
    'recovery',
    'TXN-03',
    'overdue and not found: still unresolved, and says that waiting proves nothing',
    /Outcome unknown/.test(await rootText()) &&
      /Neither the wait nor a missing record/.test(await rootText()),
  );
  /* Navigate as an employee would: the prototype carries the entry along its own links. */
  await harness.page.click('.sidebar a[data-go="DSH-01"]');
  await harness.page.waitForTimeout(100);
  check('recovery', 'TXN-03', 'overdue: the page warning remains afterwards', await warningShown());
  await harness.page.click('#main [data-go="TXN-D2"]');
  await harness.page.waitForSelector('.dialog');
  await harness.page.check(`.dialog [id="${source}"]`);
  await harness.page.fill('.dialog input[name="amount"]', '1250');
  await harness.page.fill('.dialog textarea[name="description"]', 'Cash withdrawal at counter');
  await harness.page.check('.dialog input[name="separate"]');
  await harness.page.click('.dialog button[type="submit"]');
  await harness.page.waitForTimeout(120);
  check(
    'recovery',
    'TXN-D2',
    'overdue: a replacement is still refused',
    (await harness.page.innerText('.dialog')).includes('matches your unresolved') &&
      !(await harness.page.$('[data-action="confirm"]')),
  );
  await open('TXN-03', 'state=no-history-access');
  check(
    'recovery',
    'TXN-03',
    'without history access: retry offered, no history control',
    (await buttonState('Retry safely')) === 'enabled' &&
      (await buttonState('Check history')) === 'absent',
  );
  for (const role of ['auditor', 'support']) {
    await open('TXN-03', `role=${role}`);
    check(
      'recovery',
      'TXN-03',
      `${role}: page reachable, retry not offered`,
      (await buttonState('Retry safely')) === 'absent' &&
        !/do not have access/i.test(await rootText()),
    );
  }

  await open('TXN-D2', 'state=review&unresolved=1');
  check(
    'recovery',
    'TXN-D2',
    'review refuses a replacement however it is reached',
    (await harness.page.innerText('.dialog')).includes('matches your unresolved') &&
      !(await harness.page.$('[data-action="confirm"]')),
  );
  for (const [id, query, expected] of [
    ['TXN-D2', 'state=unknown', /retrying performs it now/],
    ['TXN-03', '', /this performs it now/],
    ['TXN-D2', 'state=replayed', /original result/],
    ['TXN-D2', 'state=completed-on-retry', /Performed by this retry/],
    ['TXN-03', 'state=resolved', /had been completed/],
    ['TXN-03', 'state=resolved-now', /by this retry/],
    ['TXN-03', 'entry=deposit', /Unresolved deposit/],
  ]) {
    await open(id, query);
    check(
      'recovery',
      id,
      `${query || 'default'}: says ${expected.source}`,
      expected.test(await rootText()),
    );
  }

  const dialogText = async () => (await harness.page.$('.dialog'))?.innerText() ?? '';
  const offersConfirm = async () => Boolean(await harness.page.$('[data-action="confirm"]'));
  const settle = (ms = 150) => harness.page.waitForTimeout(ms);
  /* Fills the open money dialog with the example operation and asks for the review. */
  const enter = async (sides, amount = '1250') => {
    const ids = await evaluate(() => ({
      first: globalThis.BM.data.example.account.id,
      second: globalThis.BM.data.example.secondAccount.id,
    }));
    for (const [side, which] of sides)
      await harness.page.check(`.dialog [id="${side}-${ids[which]}"]`);
    await harness.page.fill('.dialog input[name="amount"]', amount);
    await harness.page.fill('.dialog textarea[name="description"]', 'Entered again');
    if (await harness.page.$('.dialog input[name="separate"]'))
      await harness.page.check('.dialog input[name="separate"]');
    await harness.page.click('.dialog button[type="submit"]');
    await settle();
  };

  /* Each kind of unresolved operation blocks its own replacement. */
  for (const [id, noun, sides] of [
    ['TXN-D1', 'deposit', [['destination', 'first']]],
    [
      'TXN-D3',
      'transfer',
      [
        ['source', 'first'],
        ['destination', 'second'],
      ],
    ],
  ]) {
    await open(id, 'state=unknown');
    await harness.page.keyboard.press('Escape');
    await settle();
    await harness.page.click(`#main [data-go="${id}"]`);
    await harness.page.waitForSelector('.dialog');
    await enter(sides);
    check(
      'recovery',
      id,
      `unknown ${noun}: the same operation cannot be confirmed again`,
      (await dialogText()).includes(`matches your unresolved ${noun}`) && !(await offersConfirm()),
    );
    await harness.page.click('.dialog [data-go="TXN-03"]');
    await settle();
    check(
      'recovery',
      id,
      `unknown ${noun}: recovery opens that ${noun}`,
      (await rootText()).includes(`Unresolved ${noun}`),
    );
    await harness.page.click('#main button:has-text("Retry safely")');
    await settle();
    check(
      'recovery',
      id,
      `unknown ${noun}: its retry resolves that ${noun} and clears the warning`,
      (await rootText()).includes(`The ${noun} had been completed`),
    );
  }

  /* Two entries: looking at history and resolving stay with the chosen one. */
  await open('TXN-03', 'state=several');
  await harness.page.click('#main button:has-text("Resolve this deposit")');
  await settle();
  await harness.page.click('#main button:has-text("Check history")');
  await settle();
  await harness.page.click('#main [data-go="TXN-03"]');
  await settle();
  check(
    'recovery',
    'TXN-03',
    'several: returning from history opens the chosen entry, still unresolved',
    (await rootText()).includes('Unresolved deposit') &&
      /Outcome unknown/.test(await rootText()) &&
      /History does not settle this request/.test(await rootText()),
  );
  await harness.page.click('#main button:has-text("Retry safely")');
  await settle();
  await harness.page.click('.sidebar a[data-go="DSH-01"]');
  await settle();
  check(
    'recovery',
    'DSH-01',
    'several: the warning remains for the other entry',
    await warningShown(),
  );
  await harness.page.click('#main .alert--warning [data-go="TXN-03"]');
  await settle();
  check(
    'recovery',
    'TXN-03',
    'several: the other entry is still unresolved',
    (await rootText()).includes('Unresolved withdrawal') &&
      /Outcome unknown/.test(await rootText()),
  );

  /* After Confirm, no navigation or reload offers the review again. */
  const confirmWithdrawal = async (amount) => {
    await open('TXN-01');
    await harness.page.click('#main [data-go="TXN-D2"]');
    await harness.page.waitForSelector('.dialog');
    await enter([['source', 'first']], amount);
    await harness.page.click('.dialog button:has-text("Back")');
    await settle();
    await harness.page.click('.dialog button[type="submit"]');
    await settle();
    await harness.page.click('[data-action="confirm"]');
    await settle();
  };
  const goingBack = async (steps) => {
    const seen = [];
    for (let step = 0; step < steps; step += 1) {
      await harness.page.goBack();
      await settle();
      seen.push({ confirm: await offersConfirm(), text: await dialogText() });
    }
    return seen;
  };
  const unsent = (seen) => seen.some((s) => s.confirm || /Nothing has been sent yet/.test(s.text));

  await confirmWithdrawal();
  const during = await goingBack(1);
  await settle(1700);
  check('recovery', 'TXN-D2', 'Back while sending offers no unsent review', !unsent(during));
  check(
    'recovery',
    'TXN-D2',
    'Back while sending leaves the entry unresolved',
    await evaluate(() => globalThis.BM.liveUnresolved() === true),
  );
  const earlier = await goingBack(3);
  check('recovery', 'TXN-D2', 'earlier history offers no unsent review', !unsent(earlier));

  await confirmWithdrawal();
  await harness.page.waitForSelector('.success-mark', { timeout: 5000 });
  const after = await goingBack(4);
  check('recovery', 'TXN-D2', 'Back from the receipt offers no unsent review', !unsent(after));

  await confirmWithdrawal();
  await harness.page.reload();
  await settle(400);
  check(
    'recovery',
    'TXN-D2',
    'a reload while sending shows an unconfirmed outcome',
    /Outcome not confirmed/.test(await dialogText()) && !(await offersConfirm()),
  );
  const reloaded = await goingBack(1);
  check('recovery', 'TXN-D2', 'Back after that reload offers no unsent review', !unsent(reloaded));

  /* A reload keeps the sent entry itself, its block, and an answerable retry. */
  await confirmWithdrawal('90');
  await harness.page.reload();
  await settle(400);
  check(
    'recovery',
    'TXN-D2',
    'reload: the unconfirmed outcome shows the amount that was sent',
    (await dialogText()).includes('₪90.00'),
  );
  await harness.page.keyboard.press('Escape');
  await settle();
  await harness.page.reload();
  await settle(400);
  check('recovery', 'TXN-D2', 'a second reload keeps the page warning', await warningShown());
  await harness.page.click('#main [data-go="TXN-D2"]');
  await harness.page.waitForSelector('.dialog');
  await enter([['source', 'first']], '90');
  check(
    'recovery',
    'TXN-D2',
    'reload: the sent operation still cannot be confirmed again',
    (await dialogText()).includes('matches your unresolved withdrawal') && !(await offersConfirm()),
  );
  await harness.page.click('.dialog [data-go="TXN-03"]');
  await settle();
  check(
    'recovery',
    'TXN-03',
    'reload: recovery shows the sent amount',
    (await rootText()).includes('₪90.00'),
  );
  await harness.page.click('#main button:has-text("Retry safely")');
  await settle();
  const back = await goingBack(1);
  check(
    'recovery',
    'TXN-03',
    'Back to a resolved entry neither reopens it nor offers a retry',
    /already resolved/.test(await rootText()) &&
      !/Do not enter/.test(await rootText()) &&
      (await buttonState('Retry safely')) === 'absent' &&
      !(await warningShown()) &&
      !back[0].confirm,
  );

  /* A receipt shows only its own request. */
  const finished = () => harness.page.waitForSelector('.success-mark', { timeout: 5000 });
  await confirmWithdrawal('50');
  await finished();
  await harness.page.click('.dialog [data-new]');
  await settle();
  await enter([['source', 'first']], '90');
  await harness.page.click('[data-action="confirm"]');
  await settle();
  const trail = await goingBack(4);
  await settle(1500);
  check(
    'recovery',
    'TXN-D2',
    'Back to an earlier receipt never reports the open or an unsent request as recorded',
    trail.every((s) => !/₪90\.00 was recorded/.test(s.text) && !s.confirm) &&
      trail.some((s) => /₪50\.00 was recorded/.test(s.text)) &&
      (await evaluate(() => globalThis.BM.liveUnresolved() === true)),
    trail.map((s) => s.text.slice(0, 40)).join(' / '),
  );

  await confirmWithdrawal('90');
  await harness.page.reload();
  await settle(400);
  await harness.page.keyboard.press('Escape');
  await settle();
  await harness.page.click('#main [data-go="TXN-D2"]');
  await harness.page.waitForSelector('.dialog');
  await enter([['source', 'first']], '50');
  await harness.page.click('[data-action="confirm"]');
  await finished();
  await harness.page.reload();
  await settle(400);
  check(
    'recovery',
    'TXN-D2',
    'reload on a receipt: it shows its own amount while the other stays unresolved',
    /₪50\.00 was recorded/.test(await dialogText()) &&
      !/₪90\.00/.test(await dialogText()) &&
      (await evaluate(() => globalThis.BM.liveUnresolved() === true)),
    (await dialogText()).slice(0, 120),
  );

  /* An old resolved address cannot release a newer request after a reload. */
  await open('TXN-03');
  await harness.page.click('#main button:has-text("Retry safely")');
  await settle();
  await harness.page.reload();
  await settle(400);
  await harness.page.click('.sidebar a[data-go="TXN-01"]');
  await settle();
  await harness.page.click('#main [data-go="TXN-D2"]');
  await harness.page.waitForSelector('.dialog');
  await enter([['source', 'first']], '90');
  await harness.page.click('[data-action="confirm"]');
  await settle();
  const older = await goingBack(6);
  await settle(1500);
  check(
    'recovery',
    'TXN-03',
    'old history addresses leave a newer request unresolved',
    !older.some((s) => s.confirm) &&
      (await evaluate(() => globalThis.BM.liveUnresolved() === true)),
  );

  await open('TXN-D2', 'state=review&typed=1');
  check(
    'recovery',
    'TXN-D2',
    'lost typed values are not offered for confirmation',
    !(await offersConfirm()),
  );
  await open('TXN-D2', 'state=success&sent=1&entry=gone');
  check(
    'recovery',
    'TXN-D2',
    'an unknown request address shows no receipt',
    /Request not held here/.test(await dialogText()) &&
      !/of ₪[0-9,.]+ was recorded/.test(await dialogText()),
  );

  await open('TXN-D2', 'state=unknown');
  await harness.page.click('.dialog button:has-text("Retry safely")');
  await settle();
  await harness.page.reload();
  await settle(400);
  check(
    'recovery',
    'TXN-D2',
    'a reload during a retry shows the unconfirmed outcome, not an endless retry',
    /Outcome not confirmed/.test(await dialogText()) &&
      !/Retrying…/.test(await dialogText()) &&
      (await warningShown()),
  );

  // A role holding the operation permission but not transactions.view.
  await open('DSH-01', 'role=teller');
  await evaluate(() => {
    const role = globalThis.BM.data.sessionRoles.teller;
    role.permissions = role.permissions.filter((key) => key !== 'transactions.view');
  });
  await goto('/TXN-D2?role=teller&state=unknown&from=ACC-02');
  page = harness.page;
  const labels = await page.$$eval('.dialog button', (list) => list.map((b) => b.innerText.trim()));
  check(
    'recovery',
    'TXN-D2',
    'operation-only role: retry offered, history not offered',
    labels.includes('Retry safely') && !labels.includes('Check history'),
    labels.join(', '),
  );
  await goto('/TXN-D2?role=teller&state=success&from=ACC-02');
  check(
    'recovery',
    'TXN-D2',
    'operation-only role: receipt has no transaction link',
    !(await page.$('.dialog [data-go="TXN-02"]')),
  );
  await goto('/TXN-03?role=teller');
  check(
    'recovery',
    'TXN-03',
    'operation-only role: can retry from recovery',
    (await buttonState('Retry safely')) === 'enabled' &&
      (await buttonState('Check history')) === 'absent',
  );
  /* Each request keeps its own transaction number. */
  await harness.start();
  const completed = async (amount) => {
    await confirmWithdrawal(amount);
    await harness.page.waitForSelector('.success-mark', { timeout: 5000 });
    return (await dialogText()).match(/TRX-[A-Z0-9]{8}/)?.[0];
  };
  const firstNumber = await completed('70');
  /* The second request is entered in the same tab session. */
  await harness.page.click('.dialog [data-new]');
  await settle();
  await enter([['source', 'first']], '80');
  await harness.page.click('[data-action="confirm"]');
  await harness.page.waitForSelector('.success-mark', { timeout: 5000 });
  const secondNumber = (await dialogText()).match(/TRX-[A-Z0-9]{8}/)?.[0];
  check(
    'recovery',
    'TXN-D2',
    'two requests of one kind have different transaction numbers',
    firstNumber && secondNumber && firstNumber !== secondNumber,
    `${firstNumber} ${secondNumber}`,
  );

  /* A rejection address never says that a sent, unresolved request moved nothing. */
  await confirmWithdrawal('60');
  await harness.page.reload();
  await settle(400);
  for (const state of ['concurrent', 'rate-limited', 'insufficient-funds']) {
    await goto(`#/TXN-D2?state=${state}`);
    const shown = await dialogText();
    check(
      'recovery',
      'TXN-D2',
      `${state}: a sent, unresolved request stays unconfirmed`,
      /Outcome not confirmed/.test(shown) && !/No money moved/.test(shown),
    );
  }

  /* A resolved address never completes anything while a stored request is open. */
  await evaluate(() => globalThis.sessionStorage.setItem('bm-unresolved-focus', 'not-stored'));
  await harness.page.reload();
  await settle(400);
  await goto('#/TXN-03?state=resolved');
  check(
    'recovery',
    'TXN-03',
    'a resolved address leaves a stored open request unresolved',
    !/had been completed|already resolved/.test(await rootText()) &&
      /Outcome unknown/.test(await rootText()),
  );
  await harness.start();
}

/* Checks for the findings of the interface, accessibility, and visual review. */
async function review() {
  const active = () =>
    evaluate(() => {
      const node = globalThis.document.activeElement;
      return {
        tag: node?.tagName,
        menu: node?.dataset.menu || '',
        go: node?.dataset.go || '',
        visible: Boolean(node?.getClientRects().length),
      };
    });
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    await resize(width, height);
    await open('CUS-01');
    const page = harness.page;
    const triggers = page.locator('[data-menu][aria-label="Actions for row"]:visible');
    const trigger = triggers.nth(4);
    const menuId = await trigger.getAttribute('data-menu');
    await trigger.click();
    const item = page.locator(`[id="${menuId}"] [data-go*="-D"]`).first();
    if (await item.count()) {
      await item.click();
      await page.waitForSelector('.dialog');
      await page.keyboard.press('Escape');
      await page.waitForSelector('.dialog', { state: 'detached' });
      await page.waitForTimeout(80);
      const now = await active();
      check(
        'review',
        'CUS-01',
        `focus returns to the row menu that opened the dialog at ${width}px`,
        now.menu === menuId && now.visible,
        JSON.stringify(now),
      );
    } else {
      check('review', 'CUS-01', `row menu offers a dialog at ${width}px`, false);
    }
  }

  await resize(1440, 900);
  await open('TXN-01');
  let page = harness.page;
  await page.locator('tbody tr.clickable').nth(2).locator('td').nth(1).click();
  await page.waitForTimeout(120);
  check(
    'review',
    'TXN-01',
    'a click anywhere on a row opens it',
    await evaluate(() => globalThis.location.hash.includes('TXN-02')),
  );

  await open('TXN-01');
  check(
    'review',
    'TXN-01',
    'the sample list is newest first',
    await evaluate(() => {
      const times = globalThis.BM.data.transactions.map((t) => t.createdAt);
      return times.every((t, i) => i === 0 || times[i - 1] >= t);
    }),
  );

  for (const state of ['unknown', 'success', 'review', 'unresolved-match']) {
    await open('TXN-D2', `state=${state}`);
    await harness.page.mouse.click(5, 5);
    await harness.page.waitForTimeout(100);
    check(
      'review',
      'TXN-D2',
      `${state}: a click outside the dialog does not close it`,
      Boolean(await harness.page.$('.dialog')),
    );
  }

  await open('TXN-D3', 'state=filled');
  page = harness.page;
  const search = page.locator('[data-account-search]').first();
  await search.fill('no such account');
  check(
    'review',
    'TXN-D3',
    'a search never hides the selected account',
    await page.locator('.account-picker').first().locator('input:checked').isVisible(),
  );

  await open('TXN-D3', 'state=success');
  const number = (await harness.page.innerText('.dialog')).match(/TRX-[A-Z0-9]{8}/)?.[0];
  await harness.page.click('.dialog [data-go="TXN-02"]');
  await harness.page.waitForTimeout(150);
  const detail = await rootText();
  check(
    'review',
    'TXN-D3',
    'the receipt opens the same transaction, with the same amount',
    number && detail.includes(number) && detail.includes('₪1,250.00'),
    number,
  );

  await open('TXN-D2', 'state=unknown');
  check(
    'review',
    'TXN-D2',
    'the tab-closing warning is visible without scrolling at 1440x900',
    await evaluate(() => {
      const alert = globalThis.document.querySelector('.dialog .alert--warning');
      return (
        alert?.innerText.includes('closing the browser tab loses this record') &&
        alert.getBoundingClientRect().bottom <= globalThis.innerHeight
      );
    }),
  );

  await open('TXN-D2', 'state=filled');
  await harness.page.click('.dialog button[type="submit"]');
  await harness.page.waitForSelector('[data-action="confirm"]', { timeout: 4000 });
  await harness.page.click('[data-action="confirm"]');
  await harness.page.waitForTimeout(250);
  check(
    'review',
    'TXN-D2',
    'processing is written into the persistent live region',
    await evaluate(() =>
      globalThis.document.getElementById('announcer').textContent.includes('Processing'),
    ),
  );
  await harness.page.waitForSelector('.success-mark', { timeout: 5000 });
  await harness.page.waitForTimeout(250);
  check(
    'review',
    'TXN-D2',
    'the result is written into the persistent live region',
    await evaluate(() =>
      globalThis.document.getElementById('announcer').textContent.includes('was recorded'),
    ),
  );

  await resize(820, 1180);
  await open('CUS-01');
  check(
    'review',
    'shell',
    'the tablet rail offers the labelled drawer',
    await harness.page.locator('[data-drawer-open]').isVisible(),
  );
  await harness.page.click('[data-drawer-open]');
  check(
    'review',
    'shell',
    'the tablet drawer shows navigation names',
    await harness.page.locator('#drawer .nav__text').first().isVisible(),
  );
}

/* Checks for the remaining findings of independent review 1. */
async function fixes() {
  await resize(1440, 900);
  await open('TXN-D1');
  check(
    'fixes',
    'TXN-D1',
    'account picker does not depend on customer status',
    !/Customer (suspended|inactive)/.test(await rootText()),
  );

  await open('ACC-01');
  const missing = await evaluate(() => {
    const { data } = globalThis.BM;
    return [...globalThis.document.querySelectorAll('[role="menu"]')]
      .map((menu) => {
        const targets = [...menu.querySelectorAll('[data-params]')].map((n) =>
          JSON.parse(n.dataset.params),
        );
        const id = targets.map((p) => p.id || p.account).find(Boolean);
        const account = data.accountById(id);
        const offers = menu.querySelector('[data-go="TXN-D1"]');
        return account?.status === 'active' && !offers ? account.accountNumber : null;
      })
      .filter(Boolean);
  });
  check(
    'fixes',
    'ACC-01',
    'every active account offers the money actions',
    missing.length === 0,
    missing.join(', '),
  );

  await open('ACC-03');
  const amounts = await evaluate(() =>
    [...globalThis.document.querySelectorAll('#main td .money')].map((n) => n.textContent),
  );
  check(
    'fixes',
    'ACC-03',
    'history amounts are signed',
    amounts.length > 0 && amounts.every((text) => /^[+−]₪/.test(text)),
    amounts.slice(0, 4).join(' '),
  );

  const closeOnly = async (id, query, name) => {
    await open(id, query);
    check(
      'fixes',
      id,
      name,
      Boolean(await harness.page.$('.dialog [data-close]')) &&
        !(await harness.page.$('.dialog button[type="submit"]')),
    );
  };
  await closeOnly('ROL-D2', 'state=privilege-escalation', 'beyond authority offers only Close');
  await closeOnly('ROL-D3', 'state=privilege-escalation', 'beyond authority offers only Close');
  await closeOnly('EMP-D3', 'state=privilege-escalation', 'beyond authority offers only Close');
  await open('EMP-D3');
  const self = await evaluate(() => globalThis.BM.data.currentUser('admin').id);
  await closeOnly('EMP-D3', `id=${self}`, 'a direct address to the own record offers only Close');
  await open('ROL-D1', 'state=privilege-escalation');
  check(
    'fixes',
    'ROL-D1',
    'creating a role may be corrected and resubmitted',
    await harness.page.$('.dialog button[type="submit"]'),
  );

  for (const [id, query, banned] of [
    ['EMP-02', '', /24 hours|link is sent/i],
    ['PRF-02', 'state=policy-violation', /easy to guess/i],
  ]) {
    await open(id, query);
    check('fixes', id, 'wording stays within the specification', !banned.test(await rootText()));
  }
}

async function studio() {
  const base = new URL('../index.html', import.meta.url).href;
  await resize(1440, 900);
  const page = harness.page;
  const visit = async (hash) => {
    await page.goto('about:blank');
    await page.goto(`${base}#${hash}`);
    await page.waitForSelector('.device iframe');
  };
  const sizes = () => page.$$eval('.device', (list) => list.map((n) => n.dataset.size));

  const hostile = encodeURIComponent('"><img src=x id=injected onerror="window.hit=1">');
  await visit(`screen=DSH-01&size=${hostile}&role=${hostile}&variant=${hostile}`);
  await page.waitForTimeout(150);
  check(
    'studio',
    'index',
    'address values outside the lists are ignored and nothing is injected',
    !(await page.$('#injected')) &&
      !(await evaluate(() => globalThis.hit)) &&
      (await sizes()).join() === 'fit',
  );

  await visit('screen=TXN-D1');
  await page.selectOption('[data-key="variant"]', 'review');
  await page.selectOption('[data-key="role"]', 'teller');
  await page.selectOption('[data-key="size"]', '390x844');
  const source = await page.getAttribute('.device iframe', 'src');
  check(
    'studio',
    'index',
    'state, role, and viewport controls drive the preview',
    source.includes('TXN-D1') &&
      source.includes('state=review') &&
      source.includes('role=teller') &&
      (await sizes()).join() === '390x844',
    source,
  );
  await page.click('[data-toggle="compare"]');
  check('studio', 'index', 'compare shows three sizes', (await sizes()).length === 3);
  await page.click('[data-toggle="wire"]');
  check(
    'studio',
    'index',
    'grayscale structure reaches the preview',
    (await page.getAttribute('.device iframe', 'src')).includes('fidelity=wire'),
  );
  await page.fill('.studio__filter', 'recovery');
  const visible = await page.$$eval('[data-screen]', (list) =>
    list.filter((n) => n.getClientRects().length).map((n) => n.dataset.screen),
  );
  check('studio', 'index', 'the filter narrows the screen list', visible.join() === 'TXN-03');
  await page.click('[data-screen="TXN-03"]');
  check(
    'studio',
    'index',
    'selecting a screen updates the preview',
    (await page.getAttribute('.device iframe', 'src')).includes('TXN-03'),
  );
  const rendered = await page.frameLocator('.device iframe').first().locator('h1').innerText();
  check('studio', 'index', 'the preview renders the screen', /Unresolved/.test(rendered), rendered);
  const broken = await page.$$eval('.studio__list a[target]', (list) => list.map((a) => a.href));
  check('studio', 'index', 'document links are listed', broken.length === 3, broken.join(', '));
}

async function permissions() {
  const matrix = readFileSync(path('../specifications/03_REQUIREMENTS_AND_SCOPE.md'), 'utf8');
  const rows = [...matrix.matchAll(/^\| ([a-zA-Z]+\.[a-zA-Z]+) \|(.*)\|\s*$/gm)].map((m) => [
    m[1],
    m[2].split('|').map((c) => c.trim() === '✓'),
  ]);
  const roles = await evaluate(() =>
    Object.fromEntries(
      Object.entries(globalThis.BM.data.sessionRoles).map(([k, v]) => [k, v.permissions]),
    ),
  );
  check('permissions', 'matrix', 'the specification matrix has 26 permissions', rows.length === 26);
  ['admin', 'manager', 'teller', 'cso', 'auditor'].forEach((role, i) => {
    const expected = rows.filter(([, flags]) => flags[i]).map(([key]) => key);
    const actual = roles[role] || [];
    const same = expected.length === actual.length && expected.every((key) => actual.includes(key));
    check(
      'permissions',
      role,
      'prototype role equals the specification matrix',
      same,
      `${actual.length}/${expected.length}`,
    );
  });
  const byId = Object.fromEntries(product.map((s) => [s.id, s]));
  await resize(1440, 900);
  for (const role of ['manager', 'teller', 'cso', 'auditor', 'support']) {
    const has = (screen) => screen.permissions.every((key) => roles[role].includes(key));
    const leaks = [];
    const unguarded = [];
    for (const screen of product.filter((s) => s.layout === 'app' || s.kind === 'dialog')) {
      await open(screen.id, `role=${role}`);
      const seen = await evaluate(() => ({
        targets: [...globalThis.document.querySelectorAll('#root [data-go]')]
          .filter((n) => n.getClientRects().length || n.closest('[role="menu"]'))
          .map((n) => n.dataset.go),
        text: globalThis.document.getElementById('root').innerText,
      }));
      if (has(screen)) {
        seen.targets.forEach((target) => {
          if (byId[target] && !has(byId[target])) leaks.push(`${screen.id}→${target}`);
        });
      } else if (!/do not have access|Action not offered/i.test(seen.text)) {
        unguarded.push(screen.id);
      }
    }
    check(
      'permissions',
      role,
      'no control leads to a screen the role may not open',
      leaks.length === 0,
      [...new Set(leaks)].join(', '),
    );
    check(
      'permissions',
      role,
      'screens without permission show a refusal',
      unguarded.length === 0,
      unguarded.join(', '),
    );
  }
}

async function motion() {
  const longest = () =>
    evaluate(() => {
      let most = 0;
      globalThis.document.querySelectorAll('#root *').forEach((node) => {
        const style = globalThis.getComputedStyle(node);
        const seconds = (list) => Math.max(0, ...list.split(',').map((v) => parseFloat(v) || 0));
        if (style.animationName !== 'none')
          most = Math.max(most, seconds(style.animationDuration), seconds(style.animationDelay));
        if (style.transitionProperty !== 'none')
          most = Math.max(most, seconds(style.transitionDuration));
      });
      return most;
    });
  const screens = [
    'DSH-01',
    'CUS-01',
    'TXN-D1?state=submitting',
    'TXN-D1?state=success',
    'SYS-LOAD',
    'SHL-03',
  ];
  for (const preference of ['reduce', 'no-preference']) {
    await harness.start({ reducedMotion: preference });
    await resize(1440, 900);
    let most = 0;
    for (const entry of screens) {
      const [id, query] = entry.split('?');
      await harness.page.goto('about:blank');
      await harness.page.goto(
        new URL(`../app.html#/${id}${query ? '?' + query : ''}`, import.meta.url).href,
      );
      most = Math.max(most, await longest());
    }
    check(
      'motion',
      preference,
      preference === 'reduce'
        ? 'every animation and transition collapses'
        : 'motion is present and no longer than the longest token (1.5s loop)',
      preference === 'reduce' ? most <= 0.01 : most > 0.1 && most <= 2,
      `longest ${most}s`,
    );
  }
}

const groups = {
  dialogs,
  shell,
  focusVisibility,
  forms,
  financial,
  recovery,
  fixes,
  review,
  studio,
  permissions,
  motion,
};
const wanted = process.argv[2]?.split(',') || Object.keys(groups);
const unknown = wanted.filter((name) => !groups[name]);
if (unknown.length) throw new Error(`Unknown groups: ${unknown.join(', ')}`);
const source = sourceHash();
const previous = readResult('interaction');
const saved =
  previous?.source === source && previous.groups
    ? previous
    : { source, groups: {}, results: [], errors: [] };
for (const name of wanted) {
  const first = results.length;
  const firstError = harness.errors.length;
  try {
    await groups[name]();
  } catch (error) {
    check(name, '-', 'check group completed', false, error.message.split('\n')[0]);
    await harness.start();
  }
  const ran = results.slice(first).map((r) => ({ ...r, run: name }));
  /* Saved after every group; a group's earlier records are replaced. */
  saved.groups[name] = ran.length;
  saved.results = [...saved.results.filter((r) => r.run !== name), ...ran];
  saved.errors = [
    ...saved.errors.filter((e) => e.group !== name),
    ...harness.errors.slice(firstError).map((e) => ({ ...e, group: name })),
  ];
  saved.complete = Object.keys(groups).every((key) => key in saved.groups);
  saved.generated = new Date().toISOString();
  writeResult('interaction', saved);
  console.log(name, ran.length, 'checks', ran.filter((r) => !r.pass).length, 'failed');
}
const failed = results.filter((r) => !r.pass);
console.log(
  'interaction checks',
  results.length,
  'failed',
  failed.length,
  'script errors',
  harness.errors.length,
  saved.complete
    ? `| saved total ${saved.results.length}, failed ${saved.results.filter((r) => !r.pass).length}, all groups run`
    : `| groups saved: ${Object.keys(saved.groups).join(', ')}`,
);
failed.forEach((f) => console.log(' ', f.group, f.id, '|', f.name, '|', f.detail));
await harness.close();

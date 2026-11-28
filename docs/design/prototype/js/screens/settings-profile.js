/* Bank settings (SET-01), own profile (PRF-01), and password change (PRF-02). */
/* global window */
(function () {
  const BM = window.BM;

  const discard = (element) => {
    const form = element.closest('form');
    form.reset();
    form.dataset.dirty = 'false';
    form.querySelectorAll('.field--invalid').forEach((field) => {
      field.classList.remove('field--invalid');
      field.querySelector('.field__error').textContent = '';
      field.querySelector('[aria-invalid]')?.setAttribute('aria-invalid', 'false');
    });
    const summary = form.querySelector('[data-error-summary]');
    if (summary) summary.hidden = true;
    BM.toast('Changes discarded', 'info');
  };

  const saveStates = [
    'default',
    'loading',
    'error',
    'validation',
    'submitting',
    'save-error',
    'outcome-unknown',
    'saved',
  ];
  const saveNotes = {
    default: 'Current values; saving or leaving with edits is protected',
    loading: 'Skeleton',
    error: 'Load failed: retry and request ID',
    validation: 'Linked field errors',
    submitting: 'Buttons disabled while saving',
    'save-error': 'The server rejected or failed the save; typed values are kept',
    'outcome-unknown': 'TRANSACTION_OUTCOME_UNKNOWN: reload and verify before saving again',
    saved: 'Saved values with a confirmation',
  };

  const saveNotice = (ctx) => {
    const { ui, state } = ctx;
    if (state === 'save-error')
      return ui.alert({
        tone: 'danger',
        live: true,
        title: 'We could not complete the save',
        text: 'The server could not complete the request. Your entries are still here; check the current values before trying again. Request ID req_7f3k29qa.',
      });
    if (state === 'outcome-unknown')
      return ui.alert({
        tone: 'warning',
        live: true,
        title: 'We could not confirm whether the change was saved',
        text: 'Reload the current values and check them before saving again.',
        actions: [
          ui.button({
            label: 'Reload and verify',
            size: 'sm',
            icon: 'refresh-cw',
            attrs: { 'data-retry': true },
          }),
        ],
      });
    if (state === 'saved') return ui.alert({ tone: 'success', live: true, title: 'Changes saved' });
    return '';
  };
  const actionsRow = (ctx) => {
    const busy = ctx.state === 'submitting';
    const blocked = ctx.state === 'outcome-unknown';
    return `<div class="form-actions">${ctx.ui.button({ label: 'Discard changes', disabled: busy, attrs: { 'data-action': 'discard' } })}${ctx.ui.submit(busy ? 'Saving…' : 'Save changes', { loading: busy, disabled: busy || blocked })}</div>`;
  };
  const pageFrame = (ctx, header, content) => {
    if (ctx.state === 'loading')
      return `<div class="stack">${header}${ctx.ui.skeleton('detail', 5)}</div>`;
    if (ctx.state === 'error')
      return `<div class="stack">${header}${ctx.ui.card({ body: ctx.ui.errorState() })}</div>`;
    return `<div class="stack">${header}${content()}</div>`;
  };
  const formLayout = {
    desktop: 'Single narrow column: editable form, then read-only information.',
    tablet: 'Single column.',
    mobile: 'Single column; actions wrap and stay after the fields.',
    wide: 'Same narrow column.',
  };

  /* ---------- SET-01 ---------- */
  BM.screen({
    id: 'SET-01',
    name: 'Bank settings',
    area: 'Settings',
    route: '/settings',
    nav: 'SET-01',
    breadcrumbs: [['Settings', 'SET-01']],
    permissions: ['settings.manage'],
    width: 'form',
    states: saveStates,
    stateNotes: saveNotes,
    render(ctx) {
      const { ui, data } = ctx;
      const header = ui.pageHeader({
        title: 'Settings',
        subtitle: 'Settings that apply to the whole bank.',
      });
      return pageFrame(ctx, header, () => {
        const s = data.settings;
        const invalid = ctx.state === 'validation';
        const form = `<form class="stack" data-sim data-guard novalidate data-toast="Settings saved">${saveNotice(ctx)}${ui.field({ name: 'bankName', label: 'Bank name', required: true, min: 2, max: 100, value: invalid ? 'B' : s.bankName, hint: 'Shown in the application. 2 to 100 characters.', error: invalid ? 'Bank name needs at least 2 characters.' : '' })}${actionsRow(ctx)}</form>`;
        return (
          ui.card({ title: 'Bank identity', body: form }) +
          ui.card({
            title: 'Fixed settings',
            caption: 'These cannot be changed.',
            body: ui.formGrid(
              ui.field({
                name: 'currency',
                label: 'Currency',
                value: `${s.currency} (Israeli new shekel)`,
                readonly: true,
              }) +
                ui.field({
                  name: 'timezone',
                  label: 'Time zone',
                  value: s.timezone,
                  readonly: true,
                }),
            ),
          }) +
          `<p class="muted">Last updated ${BM.esc(BM.formatDateTime(s.updatedAt))} by ${BM.esc(BM.fullName(s.updatedBy))}.</p>`
        );
      });
    },
    on: { discard },
    spec: {
      purpose: 'Change the bank name and show the fixed currency and time zone.',
      entry: 'Sidebar item Settings.',
      anatomy: [
        'Page header',
        'Bank name form',
        'Read-only currency and time zone',
        'Update metadata',
      ],
      hierarchy: 'Editable name first, fixed values second.',
      layout: formLayout,
      components: ['PageHeader', 'Card', 'TextField', 'Alert'],
      data: [
        'Settings: bankName, currency, timezone, updatedBy, updatedAt (metadata only with settings.manage)',
      ],
      actions: [
        'Save changes — settings.manage — updates the bank name',
        'Discard changes — settings.manage — restores saved values',
      ],
      validation: ['Bank name: required, 2 to 100 characters.', 'Only bankName is sent.'],
      interaction: [
        'Leaving the page with unsaved changes asks for confirmation.',
        'Concurrent saves follow last write wins.',
      ],
      success: 'Toast; the shell shows the new name.',
      a11y: [
        'Read-only fields remain focusable and are explained.',
        'Errors are linked to the field.',
      ],
      rules: ['BR-SET-01', 'BR-SET-02'],
      api: ['API-48', 'API-49'],
      acceptance: [
        'Currency and time zone cannot be edited or sent.',
        'No General Preferences exist.',
        'Unsaved changes are protected.',
      ],
    },
    wire: {
      desktop: [
        ['header', 'Settings', []],
        ['form', ['Bank name'], ['Discard changes', 'Save changes']],
        ['panel', 'Fixed settings', ['Currency', 'Time zone']],
        ['text', 'Last updated'],
      ],
      mobile: [
        ['header', 'Settings', []],
        ['form', ['Bank name'], ['Discard', 'Save']],
        ['panel', 'Fixed settings', ['Currency', 'Time zone']],
      ],
    },
  });

  /* ---------- PRF-01 ---------- */
  BM.screen({
    id: 'PRF-01',
    name: 'My profile',
    area: 'Profile',
    route: '/profile',
    breadcrumbs: [['My profile', 'PRF-01']],
    permissions: [],
    width: 'form',
    states: saveStates,
    stateNotes: saveNotes,
    render(ctx) {
      const { ui, user } = ctx;
      const header = ui.pageHeader({
        title: 'My profile',
        subtitle: 'Your name and phone number, and your account information.',
      });
      return pageFrame(ctx, header, () => {
        const invalid = ctx.state === 'validation';
        const form = `<form class="stack" data-sim data-guard novalidate data-toast="Profile saved">${ui.errorSummary()}${saveNotice(ctx)}${ui.formGrid(
          ui.field({
            name: 'firstName',
            label: 'First name',
            required: true,
            max: 50,
            value: invalid ? '' : user.firstName,
            autocomplete: 'given-name',
            error: invalid ? 'First name is required.' : '',
          }) +
            ui.field({
              name: 'lastName',
              label: 'Last name',
              required: true,
              max: 50,
              value: user.lastName,
              autocomplete: 'family-name',
            }) +
            ui.field({
              name: 'phone',
              label: 'Phone',
              type: 'tel',
              validate: 'phone',
              required: true,
              value: invalid ? '12' : user.phone,
              autocomplete: 'tel',
              hint: '7 to 15 digits, with an optional leading +.',
              error: invalid ? 'Use 7 to 15 digits, with an optional leading +.' : '',
            }),
        )}${actionsRow(ctx)}</form>`;
        return (
          ui.card({ title: 'Personal information', body: form }) +
          ui.card({
            title: 'Account information',
            caption:
              'Managed by the bank. You cannot change these here; the sign-in email cannot be changed.',
            body: ui.details([
              ['Sign-in email', ui.text(user.email)],
              ['Employee number', ui.mono(user.employeeNumber)],
              ['Role', ui.text(ctx.roleName)],
              ['Status', ui.employeeStatus(user)],
              ['Last sign-in', ui.text(BM.formatDateTime(user.lastLoginAt))],
            ]),
          }) +
          ui.card({
            title: 'Password',
            body: `<p>Changing your password signs you out everywhere.</p><div class="row">${ui.button({ label: 'Change password', icon: 'key-round', go: 'PRF-02' })}</div>`,
          })
        );
      });
    },
    on: { discard },
    spec: {
      purpose: 'Let every active employee review their account and edit name and phone.',
      entry: 'User menu, My profile; landing page when no navigation item is permitted.',
      anatomy: [
        'Page header',
        'Editable personal information',
        'Read-only account information',
        'Password section',
      ],
      hierarchy: 'Editable fields, then account facts, then password.',
      layout: formLayout,
      components: ['PageHeader', 'Card', 'TextField', 'DescriptionList', 'Alert', 'ErrorSummary'],
      data: [
        'Me: firstName, lastName, phone, email, employeeNumber, role.name, lastLoginAt',
        'Status is Active by definition: only active employees can sign in',
      ],
      actions: [
        'Save changes — authentication only — updates the profile',
        'Change password — authentication only — PRF-02',
      ],
      validation: [
        'First and last name: required, 1 to 50.',
        'Phone: required, optional + and 7 to 15 digits.',
        'Only changed fields are sent; at least one is required.',
      ],
      interaction: ['Leaving with unsaved changes asks for confirmation.'],
      success: 'Toast; the user menu shows the new name.',
      a11y: [
        'Autocomplete tokens identify name and phone fields.',
        'Error summary links to fields.',
      ],
      rules: ['BR-EMP-05', 'BR-EMP-08', 'BR-AUD-01'],
      api: ['API-04', 'API-05'],
      acceptance: [
        'Only firstName, lastName, and phone can be sent.',
        'Email, employee number, role, and status are read-only.',
        'Available to every active employee.',
      ],
    },
    wire: {
      desktop: [
        ['header', 'My profile', []],
        ['form', ['First name', 'Last name', 'Phone'], ['Discard changes', 'Save changes']],
        [
          'panel',
          'Account information',
          ['Email', 'Employee number', 'Role', 'Status', 'Last sign-in'],
        ],
        ['panel', 'Password', ['Change password']],
      ],
      mobile: [
        ['header', 'My profile', []],
        ['form', ['First name', 'Last name', 'Phone'], ['Discard', 'Save']],
        ['panel', 'Account information', ['Email', 'Role', 'Status']],
        ['panel', 'Password', ['Change password']],
      ],
    },
  });

  /* ---------- PRF-02 ---------- */
  const passwordStates = [
    'default',
    'current-incorrect',
    'policy-violation',
    'too-long',
    'rate-limited',
    'submitting',
    'server-error',
    'outcome-unknown',
  ];
  BM.screen({
    id: 'PRF-02',
    name: 'Change password',
    area: 'Profile',
    kind: 'dialog',
    parent: 'PRF-01',
    route: 'dialog on /profile',
    permissions: [],
    states: passwordStates,
    stateNotes: {
      default: 'Empty fields with policy hints',
      'current-incorrect': 'CURRENT_PASSWORD_INCORRECT on the current password field',
      'policy-violation': 'PASSWORD_POLICY_VIOLATION, for example a common password',
      'too-long': 'Over 72 UTF-8 bytes: field error, nothing is truncated',
      'rate-limited': 'RATE_LIMITED: wait before trying again',
      submitting: 'Controls disabled; the dialog cannot be dismissed',
      'server-error': 'Request failed: message with request ID, retry allowed',
      'outcome-unknown': 'Unconfirmed result: sign in again to find out which password works',
    },
    dialog(ctx) {
      const { ui, state } = ctx;
      const alerts = {
        'rate-limited': {
          tone: 'warning',
          title: 'Too many attempts',
          text: 'Wait a few minutes before trying again. (RATE_LIMITED)',
        },
        'server-error': {
          tone: 'danger',
          title: 'We could not confirm the password change',
          text: 'The server could not complete the request. If your current password is then refused, sign in with the new one. Request ID req_7f3k29qa.',
        },
        'outcome-unknown': {
          tone: 'warning',
          title: 'We could not confirm the change',
          text: 'Do not submit again. Sign in with the new password; if that fails, use the old one.',
        },
      };
      const busy = state === 'submitting';
      const unknown = state === 'outcome-unknown';
      const newError =
        state === 'policy-violation'
          ? 'This password is blocked because it is too common or predictable. Choose another.'
          : state === 'too-long'
            ? 'This password is too long: the limit is 72 bytes, and non-Latin characters use more than one.'
            : '';
      return {
        size: 'sm',
        title: 'Change password',
        description: 'After the change you are signed out on every device and sign in again.',
        body:
          ui.errorSummary() +
          (alerts[state] ? ui.alert(Object.assign({ live: true }, alerts[state])) : '') +
          (unknown
            ? ''
            : ui.field({
                name: 'currentPassword',
                label: 'Current password',
                type: 'password',
                required: true,
                autocomplete: 'current-password',
                error: state === 'current-incorrect' ? 'The current password is not correct.' : '',
              }) +
              ui.field({
                name: 'newPassword',
                label: 'New password',
                type: 'password',
                required: true,
                validate: 'password',
                autocomplete: 'new-password',
                error: newError,
                hint: 'At least 15 characters and at most 72 bytes (about 72 Latin, or 36 Arabic or Hebrew, characters). Common passwords are blocked. No symbol or number rules.',
              }) +
              ui.field({
                name: 'confirmPassword',
                label: 'Confirm new password',
                type: 'password',
                required: true,
                match: 'newPassword',
                autocomplete: 'new-password',
              })),
        footer: unknown
          ? ui.button({ label: 'Go to sign in', variant: 'primary', go: 'AUTH-01' })
          : (busy ? ui.button({ label: 'Cancel', disabled: true }) : ui.cancelButton()) +
            ui.submit(busy ? 'Changing…' : 'Change password', { loading: busy, disabled: busy }),
        busy,
        form: { success: 'AUTH-01', successState: 'password-changed' },
      };
    },
    spec: {
      purpose: 'Replace the own password and end every session.',
      entry: 'User menu, Change password; password section of My profile.',
      anatomy: [
        'Title and sign-out warning',
        'Server message',
        'Current, new, and confirm fields with hints',
        'Cancel and Change password',
      ],
      hierarchy: 'Consequence first, then fields.',
      layout: {
        desktop: 'Small centred dialog.',
        tablet: 'Small centred dialog.',
        mobile: 'Bottom sheet with a reachable footer.',
        wide: 'Same small dialog.',
      },
      components: ['Dialog', 'PasswordField', 'Alert', 'ErrorSummary'],
      data: [
        'Request: currentPassword, newPassword. The confirmation is checked in the client and not sent',
      ],
      actions: [
        'Change password — authentication only — changes the password, signs out, opens sign in',
      ],
      validation: [
        'Current password: required.',
        'New password: at least 15 code points and at most 72 UTF-8 bytes after NFC; no NUL; never trimmed or truncated.',
        'Common passwords are rejected by the server.',
        'Confirmation must match.',
      ],
      interaction: [
        'Each field has a show or hide control.',
        'Passwords are cleared when the dialog closes and are never stored.',
        'All user caches are cleared on success.',
      ],
      success: 'Signed out; sign in shows that the password changed.',
      a11y: [
        'Hints and errors are associated with their fields.',
        'Password managers are supported through autocomplete and paste.',
      ],
      rules: ['BR-AUTH-06', 'BR-AUTH-09', 'BR-EMP-08'],
      api: ['API-08'],
      acceptance: [
        'Success opens sign in with the password-changed message.',
        'CURRENT_PASSWORD_INCORRECT and PASSWORD_POLICY_VIOLATION appear on their fields.',
        'No password appears in a URL, toast, or storage.',
      ],
    },
    wire: {
      desktop: [
        [
          'dialog',
          'sm',
          'Change password',
          [['form', ['Current password', 'New password', 'Confirm new password'], []]],
          ['Cancel', 'Change password'],
        ],
      ],
      mobile: [
        [
          'dialog',
          'sm',
          'Change password',
          [['form', ['Current password', 'New password', 'Confirm new password'], []]],
          ['Cancel', 'Change password'],
        ],
      ],
    },
  });
})();

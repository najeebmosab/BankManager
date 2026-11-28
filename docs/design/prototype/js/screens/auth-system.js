/* Authentication (AUTH-01..05), shell previews (SHL-01..05), and system states. */
/* global window */
(function () {
  const BM = window.BM;
  const ui = BM.ui;
  const e = BM.esc;

  /* ================= authentication ================= */
  const heading = (title, text) =>
    `<div class="stack stack--sm"><h1 tabindex="-1">${e(title)}</h1>${text ? `<p class="muted">${e(text)}</p>` : ''}</div>`;
  const form = (attrs, body) => `<form data-sim novalidate${ui.attrs(attrs)}>${body}</form>`;
  const submit = (label, busyLabel, busy) =>
    ui.button({
      label: busy ? busyLabel : label,
      type: 'submit',
      variant: 'primary',
      block: true,
      loading: busy,
      disabled: busy,
    });
  const backToSignIn = () =>
    `<p class="center">${ui.link({ label: 'Back to sign in', go: 'AUTH-01', icon: 'arrow-left' })}</p>`;

  /** Only a known, permitted page may be an intended route; anything else is ignored. */
  const intended = (ctx, fallback) => {
    const screen = BM.byId.get(ctx.params.next || fallback);
    if (!screen || screen.kind !== 'page' || screen.layout !== 'app') return null;
    return screen.permissions.every((key) => ctx.can(key)) ? screen : null;
  };

  const signInNotices = {
    error: {
      tone: 'danger',
      title: 'Sign-in failed',
      text: 'The email or password is not correct, or this account cannot sign in.',
    },
    'rate-limited': {
      tone: 'warning',
      title: 'Too many attempts',
      text: 'Sign-in is temporarily limited. Wait a while, then try again.',
    },
    'signed-out': { tone: 'success', title: 'You are signed out' },
    'password-changed': {
      tone: 'success',
      title: 'Your password was changed',
      text: 'Every session was ended. Sign in with your new password.',
    },
    unavailable: {
      tone: 'danger',
      title: 'Sign-in could not be completed',
      text: 'The server did not respond. Check your connection and try again.',
    },
  };

  const signIn = (ctx, notice, target) => {
    const busy = ctx.state === 'submitting';
    const filled = ['error', 'rate-limited', 'submitting', 'unavailable'].includes(ctx.state);
    return (
      heading('Sign in', 'Use your employee account.') +
      (notice ? ui.alert(Object.assign({ live: true }, notice)) : '') +
      form(
        { 'data-success': target ? target.id : BM.landing(ctx.roleKey) },
        ui.field({
          name: 'email',
          label: 'Email',
          type: 'email',
          validate: 'email',
          required: true,
          readonly: busy,
          autocomplete: 'username',
          value: filled ? ctx.user.email : '',
        }) +
          ui.field({
            name: 'password',
            label: 'Password',
            type: 'password',
            required: true,
            readonly: busy,
            autocomplete: 'current-password',
            value: busy ? 'synthetic-sample-value' : '',
          }) +
          ui.checkbox({
            name: 'rememberMe',
            label: 'Remember Me',
            hint: 'Keeps you signed in for up to 7 days. Without it, the session ends when the browser session ends, after 24 hours at most.',
            disabled: busy,
          }) +
          submit('Sign in', 'Signing in…', busy),
      ) +
      `<p class="center">${ui.link({ label: 'Forgot your password?', go: 'AUTH-02' })}</p>`
    );
  };

  BM.screen({
    id: 'AUTH-01',
    name: 'Sign in',
    area: 'Authentication',
    layout: 'auth',
    route: '/login',
    states: [
      'default',
      'error',
      'rate-limited',
      'signed-out',
      'session-expired',
      'password-changed',
      'submitting',
      'unavailable',
    ],
    stateNotes: {
      default: 'Empty form.',
      error: 'One generic message for every credential failure; email kept, password cleared.',
      'rate-limited': 'Server answered RATE_LIMITED; wait and try again, with no countdown.',
      'signed-out': 'Confirmation after sign-out.',
      'session-expired': 'Session ended; the intended route is restored after sign-in.',
      'password-changed': 'Shown after a password change revoked all sessions.',
      submitting: 'Fields read-only, button busy and disabled.',
      unavailable: 'Network failure or 5xx; retry by submitting again.',
    },
    render(ctx) {
      if (ctx.state === 'session-expired') {
        const target = intended(ctx, 'ACC-01');
        return signIn(ctx, expiredNotice(target), target);
      }
      return signIn(ctx, signInNotices[ctx.state]);
    },
    spec: {
      purpose: 'Let an active, activated employee sign in.',
      entry: 'Opening the application without a session, signing out, or a session ending.',
      anatomy: [
        'Brand panel (desktop) or brand line (smaller screens)',
        'Title and one-line explanation',
        'Status message when relevant',
        'Email, password with reveal, Remember Me',
        'Primary Sign in button',
        'Forgot password link',
      ],
      hierarchy: 'Title, then any status message, then the two fields and the primary button.',
      layout: {
        desktop: 'Brand panel on the left (5/12), centered card on the right.',
        tablet: 'Centered card below the brand line.',
        mobile: 'Full-width card with 16px gutters; the page scrolls if the keyboard covers it.',
        wide: 'Same two columns; the card keeps its maximum width.',
      },
      components: ['AuthLayout', 'TextField', 'PasswordField', 'Checkbox', 'Button', 'Alert'],
      data: ['Response: accessToken, expiresInSeconds, user (Me).'],
      actions: [
        'Sign in — public — opens the intended route, otherwise the first permitted page',
        'Forgot your password — public — opens /forgot-password',
        'Show or hide password — public — toggles the field type',
      ],
      validation: [
        'Email required and shaped like an email address, at most 254 characters.',
        'Password required; no policy hints or length rules are applied at sign-in.',
      ],
      interaction: [
        'Enter submits. The button is disabled while submitting.',
        'After a failure the password is cleared and focus moves to it.',
        'The intended route is accepted only as an internal application path.',
        'Auth requests are never retried through the refresh interceptor.',
      ],
      success: 'The employee lands on the intended or first permitted page.',
      a11y: [
        'autocomplete username and current-password so password managers work.',
        'Failure messages are announced (alert role) and never rely on colour.',
        'The reveal button has a name and a pressed state.',
      ],
      rules: ['BR-AUTH-01', 'BR-AUTH-02', 'BR-AUTH-03', 'BR-AUTH-09'],
      api: ['API-01'],
      acceptance: [
        'Unknown email, wrong password, inactive, pending, and over-long password show the same message.',
        'There is no registration link and no second factor.',
        'A session expiry causes one redirect and returns to the intended route after sign-in.',
        'Remember Me is unchecked by default and sent as rememberMe.',
      ],
    },
    wire: {
      desktop: [
        [
          'auth',
          'Sign in',
          [
            ['alert', 'Status message (when relevant)'],
            ['form', ['Email', 'Password (show)', 'Remember Me'], ['Sign in']],
            ['text', 'Forgot your password?'],
          ],
        ],
      ],
      mobile: [
        [
          'auth',
          'Sign in',
          [
            ['alert', 'Status message (when relevant)'],
            ['form', ['Email', 'Password (show)', 'Remember Me'], ['Sign in']],
            ['text', 'Forgot your password?'],
          ],
        ],
      ],
    },
  });

  function expiredNotice(target) {
    const item = target && BM.navigation.flatMap((s) => s.items).find((i) => i.id === target.id);
    return {
      tone: 'info',
      title: 'Your session ended',
      text: target
        ? `Sign in again to return to ${item ? item.label : target.name}.`
        : 'Sign in again to continue.',
    };
  }

  BM.screen({
    id: 'AUTH-02',
    name: 'Forgot password',
    area: 'Authentication',
    layout: 'auth',
    route: '/forgot-password',
    states: ['default', 'submitting', 'sent', 'rate-limited', 'unavailable'],
    stateNotes: {
      default: 'Email field.',
      submitting: 'Field read-only, button busy.',
      sent: 'The same neutral confirmation for every email.',
      'rate-limited': 'RATE_LIMITED; wording does not reveal whether the account exists.',
      unavailable: 'Network failure or 5xx; the request can be sent again.',
    },
    render(ctx) {
      if (ctx.state === 'sent') {
        return (
          heading('Check your email') +
          ui.alert({
            tone: 'success',
            live: true,
            text: 'If the account exists, instructions have been sent.',
          }) +
          '<p class="muted">Links expire and work only once. If nothing arrives, wait at least 5 minutes before asking again.</p>' +
          ui.button({ label: 'Back to sign in', variant: 'primary', block: true, go: 'AUTH-01' })
        );
      }
      const busy = ctx.state === 'submitting';
      const notices = {
        'rate-limited': {
          tone: 'warning',
          title: 'Too many requests',
          text: 'Wait a while, then try again.',
        },
        unavailable: {
          tone: 'danger',
          title: 'The request could not be completed',
          text: 'The server did not respond. Check your connection and try again.',
        },
      };
      return (
        heading(
          'Forgot your password?',
          'Enter your work email. We will send instructions to set a new password.',
        ) +
        (notices[ctx.state] ? ui.alert(Object.assign({ live: true }, notices[ctx.state])) : '') +
        form(
          { 'data-success': 'AUTH-02', 'data-success-state': 'sent' },
          ui.field({
            name: 'email',
            label: 'Email',
            type: 'email',
            validate: 'email',
            required: true,
            readonly: busy,
            autocomplete: 'username',
            value: ctx.state === 'default' ? '' : ctx.user.email,
          }) + submit('Send instructions', 'Sending…', busy),
        ) +
        backToSignIn()
      );
    },
    spec: {
      purpose: 'Request password-reset or activation instructions without revealing accounts.',
      entry: 'Forgot password link on sign-in, or the request-new-link action of an invalid link.',
      anatomy: [
        'Title and explanation',
        'Status message when relevant',
        'Email field',
        'Send button',
        'Back to sign in',
      ],
      hierarchy: 'Title, email field, primary button.',
      layout: {
        desktop: 'Same authentication layout as sign-in.',
        tablet: 'Centered card.',
        mobile: 'Full-width card.',
        wide: 'Card keeps its maximum width.',
      },
      components: ['AuthLayout', 'TextField', 'Button', 'Alert'],
      data: ['Request: email. Response 202: fixed message.'],
      actions: [
        'Send instructions — public — shows the neutral confirmation',
        'Back to sign in — public — opens /login',
      ],
      validation: ['Email required and shaped like an email address.'],
      interaction: [
        'On success the form is replaced by the confirmation and focus moves to its heading.',
        'The confirmation never differs by account existence, status, or cooldown.',
      ],
      success: 'The neutral confirmation is shown.',
      a11y: ['The confirmation is announced as a status.'],
      rules: ['BR-AUTH-07', 'BR-AUTH-08', 'BR-AUTH-10'],
      api: ['API-06'],
      acceptance: [
        'Existing, unknown, inactive, and pending emails produce identical screens.',
        'The confirmation text equals the API-06 message.',
        'No link or token is ever shown in the interface.',
      ],
    },
    wire: {
      desktop: [
        [
          'auth',
          'Forgot your password?',
          [
            ['form', ['Email'], ['Send instructions']],
            ['text', 'Back to sign in'],
          ],
        ],
      ],
      mobile: [
        [
          'auth',
          'Forgot your password?',
          [
            ['form', ['Email'], ['Send instructions']],
            ['text', 'Back to sign in'],
          ],
        ],
      ],
    },
  });

  /* Reset and activation share one route, one endpoint, and one component. */
  const passwordScreen = (copy) => (ctx) => {
    if (ctx.state === 'invalid') {
      return (
        heading('This link cannot be used') +
        ui.alert({
          tone: 'danger',
          live: true,
          text: 'The link is invalid or has expired. Links work only once.',
        }) +
        ui.button({ label: 'Request a new link', variant: 'primary', block: true, go: 'AUTH-02' }) +
        backToSignIn()
      );
    }
    if (ctx.state === 'success') {
      return (
        `<div class="success-mark">${ui.icon('check', 'xl')}</div>` +
        `<div class="center">${heading(copy.done, 'Sign in with your new password. You have not been signed in automatically.')}</div>` +
        ui.button({ label: 'Go to sign in', variant: 'primary', block: true, go: 'AUTH-01' })
      );
    }
    const busy = ctx.state === 'submitting';
    const errors = {
      'policy-error': 'This password is too common. Choose a different one.',
      'byte-limit':
        'This password is too long: the limit is 72 bytes, and non-Latin characters use more than one.',
    };
    const notices = {
      'rate-limited': {
        tone: 'warning',
        title: 'Too many attempts',
        text: 'Wait a while, then try again.',
      },
      unavailable: {
        tone: 'danger',
        title: 'We could not confirm the new password',
        text: 'The server did not respond. Try again. If the link is then refused, try signing in with the new password.',
      },
    };
    const sample =
      ctx.state === 'byte-limit' ? 'مثال'.repeat(10) : busy ? 'synthetic-sample-value' : '';
    return (
      heading(copy.title, copy.intro) +
      (notices[ctx.state] ? ui.alert(Object.assign({ live: true }, notices[ctx.state])) : '') +
      form(
        { 'data-success': ctx.screen.id, 'data-success-state': 'success' },
        ui.field({
          name: 'newPassword',
          label: 'New password',
          type: 'password',
          validate: 'password',
          required: true,
          readonly: busy,
          autocomplete: 'new-password',
          hint: 'At least 15 characters and at most 72 bytes: about 72 Latin characters, or about 36 Arabic or Hebrew characters. Common passwords are refused. No symbols or digits are required.',
          error: errors[ctx.state],
          value: sample,
        }) +
          ui.field({
            name: 'confirmPassword',
            label: 'Confirm new password',
            type: 'password',
            match: 'newPassword',
            required: true,
            readonly: busy,
            autocomplete: 'new-password',
            value: sample,
          }) +
          submit(copy.action, 'Saving…', busy),
      ) +
      backToSignIn()
    );
  };

  const passwordStates = [
    'default',
    'submitting',
    'policy-error',
    'byte-limit',
    'invalid',
    'success',
    'rate-limited',
    'unavailable',
  ];
  const passwordStateNotes = {
    default: 'New password and confirmation with policy hints.',
    submitting: 'Fields read-only, button busy.',
    'policy-error': 'PASSWORD_POLICY_VIOLATION shown inline on the new password.',
    'byte-limit': 'The 72-byte message for a non-Latin password that is too long.',
    invalid: 'INVALID_OR_EXPIRED_TOKEN or no token; one generic state with a new-link action.',
    success: 'Password saved; no automatic sign-in.',
    'rate-limited': 'RATE_LIMITED; wait and try again.',
    unavailable: 'Network failure or 5xx; the outcome may be unknown.',
  };
  const passwordWire = (title, action) => {
    const blocks = [
      [
        'auth',
        title,
        [
          ['text', 'Password policy: 15 characters minimum, 72 bytes maximum'],
          ['form', ['New password (show)', 'Confirm new password (show)'], [action]],
          ['text', 'Back to sign in'],
        ],
      ],
    ];
    return { desktop: blocks, mobile: blocks };
  };
  const passwordSpec = (purpose, entry, extraAcceptance) => ({
    purpose,
    entry,
    anatomy: [
      'Title and explanation',
      'New password with policy hint',
      'Confirmation',
      'Primary button',
      'Back to sign in',
    ],
    hierarchy: 'Title, policy hint, the two fields, primary button.',
    layout: {
      desktop: 'Same authentication layout as sign-in.',
      tablet: 'Centered card.',
      mobile: 'Full-width card; hints wrap.',
      wide: 'Card keeps its maximum width.',
    },
    components: ['AuthLayout', 'PasswordField', 'Button', 'Alert'],
    data: ['Request: token (from the URL fragment, body only), newPassword.'],
    actions: [
      'Save password — public with token — shows success',
      'Request a new link — public — opens /forgot-password',
      'Go to sign in — public — opens /login',
    ],
    validation: [
      'At least 15 characters (code points) and at most 72 UTF-8 bytes after NFC; no NUL.',
      'Confirmation must match; it is not sent to the server.',
      'Common passwords are refused by the server.',
    ],
    interaction: [
      'The token is read from the URL fragment, removed from the address bar immediately, and sent only in the request body.',
      'No truncation and no maxlength attribute that would silently cut input.',
      'Paste is allowed.',
    ],
    success: 'A success message with a sign-in button; the employee is not signed in.',
    a11y: [
      'The policy hint is linked to the field with aria-describedby.',
      'Errors are text with an icon and receive focus on the first invalid field.',
    ],
    rules: ['BR-AUTH-06', 'BR-AUTH-07', 'BR-AUTH-08', 'BR-AUTH-09'],
    api: ['API-07'],
    acceptance: [
      'Invalid, expired, used, and missing tokens show the same generic state.',
      'The 72-byte message appears for an over-long non-Latin password.',
      'Success never creates a session.',
    ].concat(extraAcceptance),
  });

  BM.screen({
    id: 'AUTH-03',
    name: 'Reset password',
    area: 'Authentication',
    layout: 'auth',
    route: '/reset-password',
    states: passwordStates,
    stateNotes: passwordStateNotes,
    render: passwordScreen({
      title: 'Set a new password',
      intro: 'Saving ends every session of this account.',
      action: 'Save new password',
      done: 'Password saved',
    }),
    spec: passwordSpec(
      'Set a new password with a single-use reset link.',
      'The link in a password-reset message.',
      ['The token is no longer visible in the address bar after the page loads.'],
    ),
    wire: passwordWire('Set a new password', 'Save new password'),
  });

  BM.screen({
    id: 'AUTH-04',
    name: 'Account activation',
    area: 'Authentication',
    layout: 'auth',
    route: '/reset-password',
    states: passwordStates,
    stateNotes: passwordStateNotes,
    render: passwordScreen({
      title: 'Activate your account',
      intro: 'Choose your password. An administrator has already created the account.',
      action: 'Set password',
      done: 'Account activated',
    }),
    spec: passwordSpec(
      'Let a new employee set the first password.',
      'The link in an activation message.',
      [
        'No registration fields (name, email, role) are offered.',
        'If the link cannot indicate activation, the neutral wording of AUTH-03 is used.',
      ],
    ),
    wire: passwordWire('Activate your account', 'Set password'),
  });

  BM.screen({
    id: 'AUTH-05',
    name: 'Session expired',
    area: 'Authentication',
    layout: 'auth',
    route: '/login (after a definitive 401)',
    states: ['default', 'no-return-route', 'submitting'],
    stateNotes: {
      default: 'Names the page to return to (the page name only, never record data).',
      'no-return-route': 'No usable intended route; continues to the first permitted page.',
      submitting: 'Signing in again.',
    },
    render(ctx) {
      const target = ctx.state === 'no-return-route' ? null : intended(ctx, 'ACC-01');
      return signIn(ctx, expiredNotice(target), target);
    },
    spec: {
      purpose: 'Explain that the session ended and resume where the employee was.',
      entry: 'A definitive 401 (expired, revoked, or reuse detected) during use or restoration.',
      anatomy: ['Sign-in card', 'Session-ended message naming the return page', 'Sign-in form'],
      hierarchy: 'Session-ended message, then the form.',
      layout: {
        desktop: 'Same as sign-in.',
        tablet: 'Same as sign-in.',
        mobile: 'Same as sign-in.',
        wide: 'Same as sign-in.',
      },
      components: ['AuthLayout', 'Alert', 'TextField', 'PasswordField', 'Checkbox', 'Button'],
      data: ['Intended internal route; no cached user data.'],
      actions: ['Sign in — public — returns to the intended route when permitted'],
      validation: ['Same as sign-in.'],
      interaction: [
        'Exactly one redirect; no refresh loop.',
        'All user-specific caches are cleared. Unresolved transaction entries are kept, hidden, for their owner.',
        'If another employee signs in, an unpermitted intended route falls back to the first permitted page.',
      ],
      success: 'The employee returns to the intended route.',
      a11y: ['The message is announced on arrival.'],
      rules: ['BR-AUTH-03', 'BR-AUTH-05', 'BR-IDM-07'],
      api: ['API-01', 'API-03'],
      acceptance: [
        'One redirect per ended session.',
        'The reason shown is the same for expiry, revocation, and reuse.',
        'An external or unknown return target is ignored.',
      ],
    },
    wire: {
      desktop: [
        [
          'auth',
          'Sign in',
          [
            ['alert', 'Your session ended. Sign in to return to Accounts.'],
            ['form', ['Email', 'Password', 'Remember Me'], ['Sign in']],
          ],
        ],
      ],
      mobile: [
        [
          'auth',
          'Sign in',
          [
            ['alert', 'Your session ended.'],
            ['form', ['Email', 'Password', 'Remember Me'], ['Sign in']],
          ],
        ],
      ],
    },
  });

  /* ================= application shell previews ================= */
  const previewPage = (ctx, title, note, extra = '') => {
    const rows = [];
    BM.navigation.forEach((section) => {
      const items = section.items.filter((item) => ctx.can(item.permission));
      if (items.length) rows.push([section.group, e(items.map((i) => i.label).join(', '))]);
    });
    return (
      ui.pageHeader({ title, subtitle: note }) +
      extra +
      ui.card({
        title: 'Navigation for this role',
        caption: `${ctx.roleName}. Items without permission and empty groups are hidden.`,
        body: ui.details(rows, { columns: 1 }),
      })
    );
  };

  const setSidebar = (root, collapsed) => {
    const app = root.querySelector('.app');
    const toggle = root.querySelector('[data-sidebar-toggle]');
    if (!app || !toggle) return;
    app.classList.toggle('app--collapsed', collapsed);
    toggle.setAttribute('aria-pressed', String(collapsed));
    toggle.dataset.tooltip = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
    toggle.querySelector('svg').outerHTML = ui.icon(
      collapsed ? 'panel-left-open' : 'panel-left-close',
    );
  };

  const shellSpec = (o) =>
    Object.assign(
      {
        entry: 'Any authenticated page.',
        components: ['AppShell', 'SidebarNav', 'Topbar', 'Breadcrumbs', 'UserMenu'],
        data: ['Me: firstName, lastName, email, role.name, permissions.', 'Settings: bankName.'],
        validation: [],
        success: 'Not applicable: navigation only.',
        rules: ['BR-RBAC-02', 'BR-RBAC-10'],
        api: ['API-04', 'API-48'],
      },
      o,
    );
  const shellLayout = {
    desktop: 'Full sidebar (collapsible), top bar with breadcrumbs and user menu, content area.',
    tablet: 'Icon rail with tooltips; top bar and content.',
    mobile: 'Top bar with menu button and brand; navigation in a drawer.',
    wide: 'Sidebar unchanged; content is centered up to its maximum width.',
  };
  const shellScreen = (o) =>
    BM.screen(
      Object.assign(
        {
          area: 'Shell',
          nav: 'DSH-01',
          route: 'every authenticated page',
          states: ['default'],
          stateNotes: { default: o.note },
          breadcrumbs: [['Overview', 'DSH-01'], [o.name]],
        },
        o,
      ),
    );
  const shellWire = (extraDesktop, extraMobile) => ({
    desktop: [
      ['text', 'Sidebar: grouped navigation | Top bar: breadcrumbs, user menu'],
      ...extraDesktop,
      ['header', 'Page title'],
      ['panel', 'Page content', ['Row', 'Row', 'Row']],
    ],
    mobile: [
      ['text', 'Top bar: menu, brand, user menu'],
      ...extraMobile,
      ['header', 'Page title'],
      ['panel', 'Page content', ['Row', 'Row']],
    ],
  });

  shellScreen({
    id: 'SHL-01',
    name: 'Shell with expanded sidebar',
    note: 'Desktop sidebar expanded with labels and group headings.',
    render: (ctx) =>
      previewPage(ctx, 'Expanded sidebar', 'Desktop default: icons, labels, and groups.'),
    onMount: (root) => setSidebar(root, false),
    spec: shellSpec({
      purpose: 'Frame every authenticated page with permission-aware navigation.',
      anatomy: [
        'Skip link',
        'Sidebar: brand, grouped navigation, collapse button',
        'Top bar: breadcrumbs, user menu',
        'Main content',
      ],
      hierarchy: 'Page title, then content; navigation stays visually quiet.',
      layout: shellLayout,
      actions: [
        'Open a navigation item — its view permission — opens the page',
        'Collapse sidebar — any — switches to the icon rail',
      ],
      interaction: [
        'The current item has aria-current and an accent bar.',
        'Collapse choice is remembered for the browser tab session as a convenience.',
      ],
      a11y: ['Skip to main content is the first focusable element.', 'Landmarks are labelled.'],
      acceptance: [
        'Each default role sees exactly the items of the visibility table.',
        'A group with no permitted item is not rendered.',
        'Until settings are available the product name is shown.',
      ],
    }),
    wire: shellWire([], []),
  });

  shellScreen({
    id: 'SHL-02',
    name: 'Shell with collapsed sidebar',
    note: 'Icon rail with tooltips on hover and focus.',
    render: (ctx) =>
      previewPage(
        ctx,
        'Collapsed sidebar',
        'Icons only. Names appear on hover and focus and stay available to assistive technology.',
      ),
    onMount: (root) => setSidebar(root, true),
    spec: shellSpec({
      purpose: 'Give content more width while keeping navigation one action away.',
      anatomy: ['Icon rail', 'Group separators', 'Expand button', 'Top bar', 'Main content'],
      hierarchy: 'Content first; the rail is secondary.',
      layout: shellLayout,
      actions: ['Expand sidebar — any — restores labels (desktop)'],
      interaction: ['Tooltips show on hover and keyboard focus.', 'Width change animates briefly.'],
      a11y: [
        'Each icon link keeps its accessible name.',
        'The toggle exposes its pressed state; reduced motion removes the animation.',
      ],
      acceptance: [
        'Tablet widths always use the rail.',
        'No label is clipped and every item is keyboard reachable.',
      ],
    }),
    wire: shellWire([['text', 'Icon rail instead of the full sidebar']], []),
  });

  shellScreen({
    id: 'SHL-03',
    name: 'Navigation drawer',
    note: 'Open drawer below 768px; wider screens show the sidebar instead.',
    render: (ctx) =>
      previewPage(
        ctx,
        'Navigation drawer',
        'Below 768px the navigation opens as a drawer. On wider screens the sidebar is shown.',
        `<div class="row">${ui.button({ label: 'Open navigation (mobile)', icon: 'menu', attrs: { 'data-action': 'drawer' } })}</div>`,
      ),
    on: {
      drawer() {
        const trigger = window.document.querySelector('[data-drawer-open]');
        if (window.innerWidth < 768) trigger.click();
        else BM.toast('The drawer applies below 768px. Narrow the window to see it.', 'info');
      },
    },
    onMount: (root) => {
      if (window.innerWidth < 768) root.querySelector('[data-drawer-open]')?.click();
    },
    spec: shellSpec({
      purpose: 'Provide navigation on small screens.',
      anatomy: ['Scrim', 'Drawer panel: brand, close button, grouped navigation'],
      hierarchy: 'Current item, then the other items.',
      layout: shellLayout,
      actions: [
        'Open navigation — any — opens the drawer',
        'Close, Escape, or scrim — any — closes it and returns focus to the menu button',
        'Choose an item — its view permission — navigates and closes',
      ],
      interaction: [
        'Focus is trapped in the drawer and the page behind is inert.',
        'The drawer slides in; reduced motion removes the movement.',
      ],
      a11y: ['Modal dialog named Navigation.', 'The menu button exposes aria-expanded.'],
      acceptance: [
        'The drawer exists only below 768px.',
        'All items are reachable by scrolling on a 320 by 568 screen.',
      ],
    }),
    wire: {
      desktop: [
        ['text', 'No drawer: the sidebar is visible'],
        ['header', 'Page title'],
      ],
      mobile: [
        [
          'dialog',
          'sm',
          'Navigation (drawer from the left)',
          [['panel', 'Groups', ['Workspace', 'Administration', 'System']]],
          ['Close'],
        ],
      ],
    },
  });

  shellScreen({
    id: 'SHL-04',
    name: 'User menu',
    note: 'Menu open with identity and three actions.',
    render: (ctx) =>
      previewPage(
        ctx,
        'User menu',
        'My profile, Change password, and Sign out, for every employee.',
      ),
    onMount: (root) => root.querySelector('.topbar [data-menu]')?.click(),
    spec: shellSpec({
      purpose: 'Give every employee access to profile, password, and sign-out.',
      anatomy: [
        'Trigger: initials, name, role',
        'Menu header: name, email, role',
        'My profile',
        'Change password',
        'Sign out',
      ],
      hierarchy: 'Identity, then actions; Sign out is last.',
      layout: shellLayout,
      actions: [
        'My profile — any active employee — opens /profile',
        'Change password — any active employee — opens the password form',
        'Sign out — any — revokes the session, clears user caches, opens sign-in',
      ],
      interaction: [
        'Arrow keys, Home, and End move; Escape closes and returns focus.',
        'On small screens the trigger shows only initials.',
      ],
      a11y: ['The trigger is named for the account and exposes the menu state.'],
      rules: ['BR-AUTH-09'],
      api: ['API-02', 'API-04'],
      acceptance: [
        'The menu is the same for every role.',
        'Sign out clears cached user data and shows the signed-out state.',
      ],
    }),
    wire: shellWire(
      [['panel', 'Open user menu', ['Identity', 'My profile', 'Change password', 'Sign out']]],
      [['panel', 'Open user menu', ['Identity', 'My profile', 'Change password', 'Sign out']]],
    ),
  });

  const bannerCopy = {
    offline: {
      tone: 'warning',
      title: 'You appear to be offline',
      text: 'Information may be out of date. Changes cannot be sent until the connection returns.',
    },
    permissions: {
      tone: 'info',
      title: 'Your permissions changed',
      text: 'The last action was refused. The menu and actions now reflect your current role.',
    },
  };
  shellScreen({
    id: 'SHL-05',
    name: 'Global feedback',
    states: ['default', 'offline', 'permissions-changed', 'unresolved-operation', 'inline-alerts'],
    unresolvedAfter: (state) => (state === 'unresolved-operation' ? true : undefined),
    note: '',
    stateNotes: {
      default: 'Toasts: success and information leave after a few seconds, errors stay.',
      offline: 'Page-level banner while the browser reports no connection.',
      'permissions-changed': 'Banner after a 403 caused permissions to be reloaded.',
      'unresolved-operation':
        'Warning on every page while the employee has a financial operation with no confirmed outcome.',
      'inline-alerts': 'The four alert tones inside page content.',
    },
    render(ctx) {
      const banner =
        ctx.state === 'offline'
          ? bannerCopy.offline
          : ctx.state === 'permissions-changed'
            ? bannerCopy.permissions
            : null;
      const buttons = `<div class="row">${ui.button({ label: 'Show success message', attrs: { 'data-toast': 'Customer saved' } })}${ui.button({ label: 'Show error message', attrs: { 'data-toast': 'The change could not be confirmed', 'data-tone': 'danger' } })}</div>`;
      const alerts = ['info', 'success', 'warning', 'danger']
        .map((tone) =>
          ui.alert({
            tone,
            title: {
              info: 'Information',
              success: 'Completed',
              warning: 'Check before continuing',
              danger: 'Action refused',
            }[tone],
            text: {
              info: 'Dates are shown in Asia/Jerusalem time.',
              success: 'The account was opened.',
              warning: 'This account is frozen.',
              danger: 'The customer still has open accounts.',
            }[tone],
          }),
        )
        .join('');
      return (
        (banner ? ui.alert(Object.assign({ live: true }, banner)) : '') +
        ui.pageHeader({
          title: 'Global feedback',
          subtitle: 'How the application reports results and conditions.',
        }) +
        (ctx.state === 'inline-alerts'
          ? `<div class="stack">${alerts}</div>`
          : ui.card({ title: 'Toasts', body: buttons }))
      );
    },
    onMount: (root, current) => {
      if ((current.params.state || 'default') !== 'default') return;
      BM.toast('Customer saved');
      BM.toast('The change could not be confirmed. Request ID req_7f3k29qa', 'danger');
    },
    spec: shellSpec({
      purpose: 'Report outcomes and global conditions consistently.',
      anatomy: ['Banner area above the page header', 'Inline alerts', 'Toast region'],
      hierarchy: 'Banner first when present; toasts never cover the primary action permanently.',
      layout: {
        desktop: 'Toasts in a corner; banners span the content width.',
        tablet: 'Same as desktop.',
        mobile: 'Toasts span the width; banner text wraps.',
        wide: 'Banners keep the content width.',
      },
      components: ['Toast', 'Alert', 'Banner'],
      data: ['Error envelope: code, message, requestId.'],
      actions: [
        'Dismiss toast — any — removes it',
        'Reload permissions after a 403 — automatic — updates navigation and actions',
      ],
      interaction: [
        'Success and information toasts disappear after about 6 seconds; errors stay until dismissed.',
        'Toasts never take focus.',
        'The offline banner clears when the connection returns.',
        'The unresolved-operation warning cannot be dismissed; it clears when every entry is resolved.',
      ],
      a11y: [
        'A polite live region announces toasts and banners.',
        'Every message has an icon and text.',
      ],
      rules: ['BR-RBAC-10', 'BR-IDM-07'],
      api: ['API-04'],
      acceptance: [
        'A 403 on an action reloads permissions and shows the permissions banner.',
        'While an entry is unresolved, every application page shows the warning with a route to recovery.',
        'Validation errors are shown inline, not only as toasts.',
      ],
    }),
    wire: shellWire(
      [['alert', 'Global banner (offline or permissions changed)']],
      [['alert', 'Global banner']],
    ),
  });

  /* ================= system states ================= */
  const home = (ctx, variant = 'primary') =>
    ui.button({ label: 'Go to your home page', variant, go: BM.landing(ctx.roleKey) });
  const retry = (busy) =>
    ui.button({
      label: busy ? 'Trying again…' : 'Try again',
      icon: 'refresh-cw',
      variant: 'primary',
      loading: busy,
      disabled: busy,
      attrs: { 'data-retry': true },
    });
  /* Page-level states own the h1, so it must be able to receive focus. */
  const focusableHeading = (root) => root.querySelector('h1')?.setAttribute('tabindex', '-1');

  const stateWire = (title, actions) => ({
    desktop: [['state', title, actions]],
    mobile: [['state', title, actions]],
  });
  const stateSpec = (o) =>
    Object.assign(
      {
        anatomy: ['Icon', 'Title (page heading)', 'Short explanation', 'Actions'],
        hierarchy: 'Title, explanation, primary action.',
        layout: {
          desktop: 'Centered block in the content area.',
          tablet: 'Centered block.',
          mobile: 'Centered block; actions wrap.',
          wide: 'Centered block with a limited text measure.',
        },
        components: ['EmptyState', 'Button'],
        data: [],
        validation: [],
        success: 'The employee recovers or reaches a permitted page.',
        a11y: [
          'The title is the page heading and receives focus.',
          'Meaning is given by text and icon.',
        ],
        interaction: [],
        rules: [],
        api: [],
      },
      o,
    );
  const systemScreen = (o) =>
    BM.screen(Object.assign({ area: 'System', states: ['default'], onMount: focusableHeading }, o));

  systemScreen({
    id: 'SYS-403',
    name: 'Access denied',
    route: '/403',
    breadcrumbs: [['Access denied']],
    stateNotes: { default: 'Explanation and a link to the first permitted page.' },
    render: (ctx) =>
      ui.emptyState({
        icon: 'shield-alert',
        headingLevel: 1,
        title: 'You do not have access to this page',
        text: 'Your role does not include the permission this page needs. Ask an administrator if you need it.',
        actions: [home(ctx)],
      }),
    spec: stateSpec({
      purpose: 'Explain a refused route and offer a permitted destination.',
      entry: 'Opening a route without its permission.',
      actions: [
        'Go to your home page — any authenticated — first permitted item, otherwise the profile',
      ],
      interaction: ['The page does not name or request the protected data.'],
      rules: ['BR-RBAC-01', 'BR-RBAC-02'],
      api: ['API-04'],
      acceptance: [
        'The link follows the landing rule for every role.',
        'No request for the protected resource is sent.',
      ],
    }),
    wire: stateWire('You do not have access to this page', ['Go to your home page']),
  });

  systemScreen({
    id: 'SYS-404',
    name: 'Not found',
    route: '* (unknown route)',
    breadcrumbs: [['Page not found']],
    stateNotes: { default: 'Explanation and a link to the first permitted page.' },
    render: (ctx) =>
      ui.emptyState({
        icon: 'file-question',
        headingLevel: 1,
        title: 'Page not found',
        text: 'The address does not match any page. It may be mistyped or out of date.',
        actions: [home(ctx)],
      }),
    spec: stateSpec({
      purpose: 'Explain an unknown address and offer a permitted destination.',
      entry: 'An unknown route.',
      actions: [
        'Go to your home page — any — first permitted item; signed-out visitors go to sign-in',
      ],
      interaction: [
        'Signed-in employees keep the application shell; signed-out visitors see the same message in the bare layout.',
      ],
      acceptance: ['The requested address is not echoed into the page.'],
    }),
    wire: stateWire('Page not found', ['Go to your home page']),
  });

  systemScreen({
    id: 'SYS-500',
    name: 'Unexpected error',
    route: 'in place of a page that failed',
    breadcrumbs: [['Something went wrong']],
    states: ['default', 'retrying', 'non-retryable'],
    stateNotes: {
      default: 'INTERNAL_ERROR on a read; retry and request ID.',
      retrying: 'Retry in progress.',
      'non-retryable': 'The application cannot recover by retrying; request ID and home link.',
    },
    render: (ctx) =>
      ctx.state === 'non-retryable'
        ? ui.errorState({
            headingLevel: 1,
            title: 'This page cannot be displayed',
            text: 'Trying again will not help. Give the request ID to support.',
            actions: [home(ctx)],
          })
        : ui.errorState({
            headingLevel: 1,
            title: 'Something went wrong',
            text: 'The server could not complete the request. Try again. If it keeps happening, give the request ID to support.',
            actions: [retry(ctx.state === 'retrying'), home(ctx, 'secondary')],
          }),
    spec: stateSpec({
      purpose: 'Report an unexpected failure safely and offer recovery.',
      entry: 'A 500 on a page read, or an error caught by the page boundary.',
      actions: [
        'Try again — page permission — repeats the read',
        'Go to your home page — any authenticated',
        'Copy request ID — any — copies it',
      ],
      data: ['Error envelope: code, requestId.'],
      interaction: [
        'No stack trace or technical detail is shown.',
        'This retry is for reads; financial submissions follow the recovery flow (TXN-03).',
      ],
      rules: ['BR-IDM-07'],
      acceptance: [
        'The request ID is shown and copyable when the server provides one.',
        'The non-retryable variant offers no retry.',
      ],
    }),
    wire: stateWire('Something went wrong', ['Try again', 'Go to your home page']),
  });

  systemScreen({
    id: 'SYS-503',
    name: 'Server unavailable',
    layout: 'bare',
    route: 'in place of the application',
    states: ['default', 'retrying'],
    stateNotes: {
      default: 'SERVICE_UNAVAILABLE; retry and request ID.',
      retrying: 'Retry in progress.',
    },
    render: (ctx) =>
      ui.errorState({
        icon: 'server-off',
        headingLevel: 1,
        title: 'The service is temporarily unavailable',
        text: 'Wait a moment, then try again.',
        actions: [retry(ctx.state === 'retrying')],
      }),
    spec: stateSpec({
      purpose: 'Explain that the service cannot answer and allow a retry.',
      entry: 'A 503 during startup or navigation.',
      actions: ['Try again — any — repeats the request'],
      data: ['Error envelope: code, requestId.'],
      interaction: [
        'The employee is not signed out by a 503.',
        'No automatic rapid retry; no promised recovery time.',
      ],
      api: ['API-03'],
      acceptance: ['A 503 never redirects to sign-in.'],
    }),
    wire: stateWire('The service is temporarily unavailable', ['Try again']),
  });

  systemScreen({
    id: 'SYS-NET',
    name: 'Network failure',
    route: 'where a request got no response',
    breadcrumbs: [['Connection problem']],
    states: ['default', 'retrying', 'unconfirmed-change'],
    stateNotes: {
      default: 'A page read got no response; retry. There is no request ID.',
      retrying: 'Retry in progress.',
      'unconfirmed-change':
        'A non-financial change got no response: check the record before submitting again.',
    },
    render: (ctx) =>
      ctx.state === 'unconfirmed-change'
        ? ui.emptyState({
            icon: 'wifi-off',
            tone: 'danger',
            headingLevel: 1,
            title: 'We do not know whether your change was saved',
            text: 'The connection was lost before the server answered. Check the record before submitting the change again.',
            actions: [
              ui.button({
                label: 'Reload and check',
                icon: 'refresh-cw',
                variant: 'primary',
                attrs: { 'data-retry': true },
              }),
            ],
          })
        : ui.errorState({
            icon: 'wifi-off',
            headingLevel: 1,
            title: 'The server cannot be reached',
            text: 'Check your network connection, then try again.',
            requestId: null,
            actions: [retry(ctx.state === 'retrying')],
          }),
    spec: stateSpec({
      purpose: 'Handle a request that received no response without claiming an outcome.',
      entry: 'A network error or timeout.',
      actions: [
        'Try again — page permission — repeats a read',
        'Reload and check — page permission — refetches the record',
      ],
      interaction: [
        'A change is never resubmitted automatically.',
        'Money operations use the unresolved-transaction recovery (TXN-03), not this screen.',
      ],
      rules: ['BR-IDM-07'],
      acceptance: [
        'No message says a change failed when the outcome is unknown.',
        'No request ID is invented when there was no response.',
      ],
    }),
    wire: stateWire('The server cannot be reached', ['Try again']),
  });

  BM.screen({
    id: 'SYS-LOAD',
    name: 'Session restore loading',
    area: 'System',
    layout: 'bare',
    route: 'application start',
    states: ['default', 'slow', 'failed'],
    stateNotes: {
      default: 'One refresh call restores the session.',
      slow: 'The call takes longer than usual.',
      failed: 'Transient failure; retry without signing out.',
    },
    render(ctx) {
      if (ctx.state === 'failed') {
        return ui.errorState({
          icon: 'wifi-off',
          headingLevel: 1,
          title: 'Your session could not be restored',
          text: 'The server cannot be reached. Try again.',
          requestId: null,
        });
      }
      return `<div class="stack center" role="status" aria-busy="true"><p>${ui.icon('loader-circle', 'xl').replace('class="icon', 'class="icon spin')}</p><h1 tabindex="-1" class="sr-only">Restoring your session</h1><p>Restoring your session…</p>${ctx.state === 'slow' ? '<p class="muted">This is taking longer than usual.</p>' : ''}</div><div class="auth__card" aria-hidden="true">${ui.skeleton('detail', 3)}</div>`;
    },
    onMount: focusableHeading,
    spec: stateSpec({
      purpose: 'Show progress while the session is restored after a reload.',
      entry: 'Application start or reload.',
      anatomy: ['Brand', 'Progress message', 'Placeholder rows'],
      hierarchy: 'Brand, then the progress message.',
      components: ['BareLayout', 'Spinner', 'Skeleton'],
      data: ['Response: accessToken, expiresInSeconds, user (Me).'],
      actions: ['Try again — public — repeats restoration after a transient failure'],
      interaction: [
        'Refresh is called once. A definitive 401 opens sign-in with the intended route.',
        'REFRESH_CONFLICT_RETRY is handled by tab coordination without showing an error.',
        'Protected content is not rendered before the identity is known.',
      ],
      success: 'The intended page appears.',
      a11y: ['The message is a status; the spinner is decorative and stops with reduced motion.'],
      rules: ['BR-AUTH-03', 'BR-AUTH-04', 'BR-AUTH-05'],
      api: ['API-03'],
      acceptance: [
        'No sign-in form flashes before restoration finishes.',
        'There is no refresh loop.',
      ],
    }),
    wire: {
      desktop: [
        ['state', 'Restoring your session', []],
        ['panel', 'Placeholder', ['—', '—', '—']],
      ],
      mobile: [
        ['state', 'Restoring your session', []],
        ['panel', 'Placeholder', ['—', '—']],
      ],
    },
  });

  BM.screen({
    id: 'SYS-STATES',
    name: 'Shared state patterns',
    area: 'System',
    route: 'reference: used inside every page',
    breadcrumbs: [['Shared state patterns']],
    states: ['default', 'loading', 'empty', 'no-results', 'error', 'updating'],
    stateNotes: {
      default: 'Permission, disabled, validation, and success patterns.',
      loading: 'Skeletons that match the final layout.',
      empty: 'No data yet, with the primary action when permitted.',
      'no-results': 'Filters exclude everything; offers to clear them.',
      error: 'Error with retry and request ID.',
      updating: 'Filter change keeps previous rows, marked as updating.',
    },
    render(ctx) {
      const header = ui.pageHeader({
        title: 'Shared state patterns',
        subtitle: 'One treatment for each condition, reused by every page.',
      });
      const createHtml = ctx.can('customers.create')
        ? ui.button({ label: 'Add customer', variant: 'primary', icon: 'plus', go: 'CUS-D1' })
        : undefined;
      const list = ui.listState(ctx.state, {
        noun: 'Customers',
        createHtml,
        emptyText: 'Customers appear here after they are registered.',
      });
      if (list) return header + list;
      if (ctx.state === 'updating') {
        return (
          header +
          ui.filterBar({
            search: { label: 'Search customers' },
            updating: true,
          }) +
          ui.table({
            caption: 'Customers',
            columns: [
              { label: 'Customer', render: (c) => e(BM.fullName(c)) },
              { label: 'Number', render: (c) => ui.mono(c.customerNumber) },
              { label: 'Status', render: (c) => ui.status('customer', c.status) },
            ],
            rows: ctx.can('customers.view') ? ctx.data.customers.slice(0, 5) : [],
          })
        );
      }
      return (
        header +
        '<div class="grid grid--2">' +
        ui.card({
          title: 'Permission',
          body: '<p>A route without permission shows Access denied. Inside a page, sections and actions without permission are absent, and their requests are not sent.</p>',
        }) +
        ui.card({
          title: 'Disabled, with a reason',
          body: `${ui.button({ label: 'Delete role', variant: 'destructive', disabled: true })}<p class="muted">This role is assigned to employees. Assign them another role first.</p>`,
        }) +
        ui.card({
          title: 'Validation',
          body: ui.field({
            name: 'sampleEmail',
            label: 'Email',
            type: 'email',
            value: 'name@',
            error: 'Enter an email address, such as name@example.com.',
          }),
        }) +
        ui.card({
          title: 'Success',
          body:
            ui.alert({ tone: 'success', text: 'The change was saved.' }) +
            ui.button({ label: 'Show toast', attrs: { 'data-toast': 'The change was saved' } }),
        }) +
        '</div>'
      );
    },
    spec: stateSpec({
      purpose: 'Define the shared loading, empty, error, permission, and feedback patterns.',
      entry: 'Reference screen of the design; not a product route.',
      anatomy: ['Header', 'One block per pattern'],
      hierarchy: 'Pattern name, then its example.',
      layout: {
        desktop: 'Two columns of pattern cards.',
        tablet: 'One or two columns.',
        mobile: 'One column.',
        wide: 'Cards fill the grid without stretching text lines excessively.',
      },
      components: ['Skeleton', 'EmptyState', 'ErrorState', 'Alert', 'Toast', 'DataTable'],
      data: ['Error envelope: code, message, requestId.'],
      actions: [
        'Try again — page permission — repeats the read',
        'Clear search and filters — page permission — resets to page 1',
      ],
      interaction: [
        'Skeletons match the final layout; there are no spinner-only pages.',
        'Filtered-empty differs from no-data.',
        'After TRANSACTION_OUTCOME_UNKNOWN on a non-financial save, refetch and verify before resubmitting.',
      ],
      success: 'Toast and refreshed data.',
      a11y: ['Loading and updating are announced.', 'Disabled controls have a visible reason.'],
      acceptance: [
        'Every list page implements loading, empty, filtered-empty, error, and updating.',
        'No pattern relies on colour alone.',
      ],
    }),
    wire: {
      desktop: [
        ['header', 'Shared state patterns'],
        [
          'columns',
          [['panel', 'Permission and disabled', ['Rule', 'Example']]],
          [['panel', 'Validation and success', ['Field error', 'Toast']]],
        ],
      ],
      mobile: [
        ['header', 'Shared state patterns'],
        ['panel', 'Pattern', ['Example']],
        ['panel', 'Pattern', ['Example']],
      ],
    },
  });
})();

/* Boot, rendering, and simulated interaction behaviour. */
/* global window, document, history, location, requestAnimationFrame */
(function () {
  const BM = window.BM;
  const ui = BM.ui;
  let root;
  let current = null;
  let returnTo = null;
  /* The control that opened the current dialog. Generated ids repeat for the same page. */
  let opener = null;
  let lastBase = null;
  /* The page last shown without a dialog, so closing a dialog restores its address. */
  let underlay = null;

  const store = {
    get: (key) => {
      try {
        return sessionStorage.getItem(key);
      } catch {
        return null;
      }
    },
    set: (key, value) => {
      try {
        sessionStorage.setItem(key, value);
      } catch {
        /* storage is optional in the prototype */
      }
    },
  };

  const context = (screen, params) => {
    const roleKey = BM.data.sessionRoles[params.role] ? params.role : 'admin';
    return {
      screen,
      params,
      state: params.state || screen.states[0],
      roleKey,
      roleName: BM.data.sessionRoles[roleKey].name,
      user: BM.data.currentUser(roleKey),
      can: (...keys) => BM.can(roleKey, ...keys),
      unresolved: Boolean(BM.sticky.unresolved),
      collapsed: params.sidebar
        ? params.sidebar === 'collapsed'
        : store.get('bm-sidebar') === 'collapsed',
      data: BM.data,
      ui,
    };
  };

  const forbidden = (ctx, screen) =>
    ui.emptyState({
      icon: 'shield-alert',
      headingLevel: 1,
      title: 'You do not have access to this page',
      text: `Your role does not include ${screen.permissions.join(' and ')}. Ask an administrator if you need it.`,
      actions: [
        ui.button({
          label: 'Go to your home page',
          variant: 'primary',
          go: BM.landing(ctx.roleKey),
        }),
      ],
    });

  const allowed = (ctx, screen) =>
    screen.permissions.every((key) => ctx.can(key)) &&
    (!screen.anyPermission || screen.anyPermission.some((key) => ctx.can(key)));

  const dialogMarkup = (spec) => {
    const body = `<div class="dialog__body">${spec.body}</div>${spec.footer ? `<div class="dialog__footer">${spec.footer}</div>` : ''}`;
    const form = spec.form
      ? `<form class="dialog__form" novalidate data-sim${ui.attrs({
          'data-success': spec.form.success,
          'data-success-state': spec.form.successState,
          'data-toast': spec.form.toast,
        })}>${body}</form>`
      : `<div class="dialog__form">${body}</div>`;
    return `<div class="overlay" data-overlay><div class="dialog dialog--${spec.size || 'md'}"${spec.static ? ' data-static' : ''} role="${spec.alert ? 'alertdialog' : 'dialog'}" aria-modal="true" aria-labelledby="dialog-title"${spec.description ? ' aria-describedby="dialog-description"' : ''}${spec.busy ? ' data-busy' : ''}><div class="dialog__header"><div><h2 id="dialog-title" tabindex="-1">${BM.esc(spec.title)}</h2>${spec.description ? `<p id="dialog-description">${BM.esc(spec.description)}</p>` : ''}</div>${spec.busy ? '' : ui.iconButton({ icon: 'x', label: 'Close dialog', attrs: { 'data-close': true } })}</div>${form}</div></div>`;
  };

  function render() {
    const { id, params } = BM.parseHash(location.hash);
    const screen = BM.byId.get(id) || BM.byId.get('SYS-404');
    BM.sticky = {};
    ['role', 'sidebar', 'unresolved'].forEach(
      (key) => params[key] && (BM.sticky[key] = params[key]),
    );
    /* Simulates the tab-session entry of an unresolved financial request. */
    const mark = screen.unresolvedAfter?.(params.state || screen.states[0], params);
    /* Entries recorded in this page keep the warning, whatever address is opened. */
    const live = BM.liveUnresolved?.();
    if (mark === true || live === true) BM.sticky.unresolved = '1';
    else if (mark === false || live === false) delete BM.sticky.unresolved;
    ui.resetIds();

    let base = screen;
    let dialog = null;
    if (screen.kind === 'dialog') {
      base = BM.byId.get(params.from) || BM.byId.get(screen.parent);
      dialog = screen;
    }
    const baseCtx = context(
      base,
      dialog ? Object.assign({}, params, { state: undefined, banner: undefined }) : params,
    );
    let content = allowed(baseCtx, base) ? base.render(baseCtx) : forbidden(baseCtx, base);
    let dialogHtml = '';
    let dialogNotice = '';
    if (dialog) {
      const ctx = context(dialog, params);
      if (allowed(ctx, dialog) && allowed(baseCtx, base))
        dialogHtml = dialogMarkup(dialog.dialog(ctx));
      else
        dialogNotice = ui.alert({
          tone: 'info',
          title: 'Action not offered',
          text: `The ${ctx.roleName} role does not see “${dialog.name}”. It needs ${dialog.permissions.join(' and ')}.`,
        });
    }
    const layout = BM.shell[base.layout];
    /* On the first load focus stays at the start of the document, before the skip link. */
    const firstRender = lastBase === null;
    const changedPage = lastBase !== base.id;
    lastBase = base.id;
    root.innerHTML = `<div id="app-root">${layout(baseCtx, base, dialogNotice + content)}</div>${dialogHtml}`;
    document.getElementById('toasts').replaceChildren();
    document.title = `${screen.name} · ${screen.id} · BankManager design`;
    current = { screen, base, params };
    if (screen.kind !== 'dialog') underlay = { id: screen.id, params };
    document.body.classList.toggle('has-dialog', Boolean(dialogHtml));
    document.body.classList.toggle('is-wireframe', params.fidelity === 'wire');
    if (changedPage) {
      root.querySelector('.page, .auth__card, .bare')?.classList.add('enter');
      window.scrollTo(0, 0);
    }
    if (dialogHtml) {
      root.querySelector('#app-root').inert = true;
      const dialogNode = root.querySelector('.dialog');
      const first =
        dialogNode.querySelector(
          '[data-autofocus], .dialog__body input:not([type=hidden]):not([readonly]), .dialog__body select, .dialog__body textarea',
        ) || dialogNode.querySelector('#dialog-title');
      first.focus({ preventScroll: true });
    } else if (returnTo) {
      const target = restoreTarget(returnTo);
      target?.focus({ preventScroll: true });
      returnTo = null;
      opener = null;
    } else if (changedPage && !firstRender) {
      root.querySelector('h1[tabindex="-1"]')?.focus({ preventScroll: true });
    }
    screen.onMount?.(root, current);
    announce();
    /* A dialog body that scrolls must be reachable by keyboard. */
    const scrolling = root.querySelector('.dialog__body');
    if (scrolling && scrolling.scrollHeight > scrolling.clientHeight) {
      scrolling.tabIndex = 0;
      scrolling.setAttribute('role', 'group');
      scrolling.setAttribute('aria-labelledby', 'dialog-title');
    }
    document.dispatchEvent(new window.CustomEvent('bm:rendered', { detail: { id: screen.id } }));
  }

  const shown = (node) => node.getClientRects().length > 0 && !node.closest('[hidden]');
  /* The opener if it still exists and is visible, else a visible trigger, else the heading. */
  const restoreTarget = (dialogId) => {
    const same = opener
      ? [...root.querySelectorAll(opener.selector)].filter(
          (n) => !opener.params || n.dataset.params === opener.params,
        )
      : [];
    return (
      same.find(shown) ||
      [...root.querySelectorAll(`[data-go="${dialogId}"]`)].find(shown) ||
      root.querySelector('h1[tabindex="-1"]')
    );
  };
  const remember = (target) => {
    const menu = target.closest('[role="menu"]');
    opener = menu
      ? { selector: `[data-menu="${menu.id}"]` }
      : { selector: `[data-go="${target.dataset.go}"]`, params: target.dataset.params };
  };
  /* Text marked data-announce is copied into the persistent live region. */
  const announce = () => {
    const region = document.getElementById('announcer');
    const text = [...root.querySelectorAll('[data-announce]')]
      .map((n) => n.innerText.trim())
      .join(' ');
    region.textContent = '';
    if (text) window.setTimeout(() => (region.textContent = text), 100);
  };

  const navigate = (id, params = {}, { replace = false } = {}) => {
    const target = BM.href(id, params);
    if (location.hash === target) render();
    else if (replace) location.replace(target);
    else location.hash = target;
  };
  BM.navigate = navigate;

  const toast = (message, tone = 'success') => {
    const host = document.getElementById('toasts');
    if (!host) return;
    const node = document.createElement('div');
    node.className = `toast toast--${tone}`;
    const icons = { success: 'circle-check', danger: 'circle-alert', warning: 'triangle-alert' };
    node.innerHTML = `${ui.icon(icons[tone] || 'info')}<p>${BM.esc(message)}</p>${ui.iconButton({ icon: 'x', label: 'Dismiss message', size: 'sm', attrs: { 'data-dismiss': true } })}`;
    host.append(node);
    /* Errors and warnings stay until dismissed. */
    if (tone !== 'danger' && tone !== 'warning') window.setTimeout(() => node.remove(), 6000);
  };
  BM.toast = toast;

  /* ---------- menus, drawer, dialog closing ---------- */
  const closeMenus = (except) => {
    root.querySelectorAll('[data-menu][aria-expanded="true"]').forEach((trigger) => {
      if (trigger === except) return;
      trigger.setAttribute('aria-expanded', 'false');
      document.getElementById(trigger.dataset.menu).hidden = true;
    });
  };
  const placeMenu = (list) => {
    list.classList.remove('menu__list--up', 'menu__list--start');
    const box = list.getBoundingClientRect();
    if (box.left < 8) list.classList.add('menu__list--start');
    if (box.bottom > window.innerHeight - 8 && box.top > box.height)
      list.classList.add('menu__list--up');
  };
  const setDrawer = (open) => {
    const drawer = document.getElementById('drawer');
    const trigger = root.querySelector('[data-drawer-open]');
    if (!drawer || drawer.hidden === !open) return;
    drawer.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
    root.querySelectorAll('.app__column, .sidebar').forEach((node) => (node.inert = open));
    (open ? drawer.querySelector('[data-drawer-close].icon-button') : trigger).focus();
  };
  const parentOf = () => {
    const { screen, base } = current;
    return screen.closeTo || base.id;
  };
  const restored = (id) => {
    if (underlay?.id !== id) return current.params.id ? { id: current.params.id } : {};
    return Object.assign({}, underlay.params, { state: undefined });
  };
  const closeDialog = (force) => {
    const node = root.querySelector('.dialog');
    if (!node || node.hasAttribute('data-busy')) return;
    if (!force && node.dataset.dirty === 'true') {
      confirmDiscard(() => closeDialog(true));
      return;
    }
    returnTo = current.screen.id;
    const parent = parentOf();
    navigate(parent, restored(parent));
  };
  function confirmDiscard(proceed) {
    const previous = document.activeElement;
    const host = document.createElement('div');
    host.innerHTML = `<div class="overlay overlay--top"><div class="dialog dialog--sm" role="alertdialog" aria-modal="true" aria-labelledby="discard-title" aria-describedby="discard-text"><div class="dialog__header"><div><h2 id="discard-title">Discard unsaved changes?</h2><p id="discard-text">Your changes have not been saved and will be lost.</p></div></div><div class="dialog__footer">${ui.button({ label: 'Keep editing', attrs: { 'data-keep': true } })}${ui.button({ label: 'Discard changes', variant: 'destructive', attrs: { 'data-discard': true } })}</div></div></div>`;
    const node = host.firstElementChild;
    const behind = Array.from(root.children).filter((c) => c.id !== 'toasts');
    const wasInert = behind.map((c) => c.inert);
    behind.forEach((c) => (c.inert = true));
    root.append(node);
    node.querySelector('[data-keep]').focus();
    const done = () => {
      node.remove();
      behind.forEach((c, i) => (c.inert = wasInert[i]));
    };
    node.addEventListener('click', (event) => {
      if (event.target.closest('[data-keep]')) {
        done();
        previous?.focus();
      } else if (event.target.closest('[data-discard]')) {
        done();
        proceed();
      }
    });
    node.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        done();
        previous?.focus();
      }
    });
  }
  BM.confirmDiscard = confirmDiscard;

  /* ---------- simulated validation ---------- */
  const rules = {
    nationalId: (v) => (/^\d{9}$/.test(v) ? '' : 'The national ID must be exactly 9 digits.'),
    email: (v) =>
      v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
        ? ''
        : 'Enter an email address, such as name@example.com.',
    phone: (v) =>
      /^\+?\d{7,15}$/.test(v) ? '' : 'Use 7 to 15 digits, with an optional leading +.',
    amount: (v) => BM.parseAmount(v).error || '',
    pastDate: (v) =>
      v < BM.data.today && v > '1906-11-27'
        ? ''
        : 'Enter a real date in the past, within 120 years.',
    password: (v) => {
      const normal = v.normalize('NFC');
      if (Array.from(normal).length < 15) return 'Use at least 15 characters.';
      if (new window.TextEncoder().encode(normal).length > 72)
        return 'This password is too long: the limit is 72 bytes, and non-Latin characters use more than one.';
      if (normal.includes('\0')) return 'The password contains a character that is not allowed.';
      return '';
    },
  };
  const checkField = (control, form) => {
    if (control.disabled || control.readOnly || !control.name) return '';
    /* Passwords are never trimmed: surrounding spaces are part of them. */
    const value =
      control.type === 'password' || control.dataset.validate === 'password'
        ? control.value
        : control.value.trim();
    const label = control.dataset.label || control.name;
    if (control.type === 'checkbox')
      return control.required && !control.checked ? `Confirm: ${label}` : '';
    if (control.required && value === '') return `${label} is required.`;
    if (value === '') return '';
    if (control.dataset.min && value.length < Number(control.dataset.min))
      return `${label} needs at least ${control.dataset.min} characters.`;
    if (control.dataset.max && value.length > Number(control.dataset.max))
      return `${label} can have at most ${control.dataset.max} characters.`;
    if (control.dataset.match) {
      const other = form.querySelector(`[name="${control.dataset.match}"]`);
      if (other && other.value !== control.value) return 'The two passwords do not match.';
    }
    return rules[control.dataset.validate]?.(value) || '';
  };
  const showError = (control, message) => {
    const field = control.closest('.field, .choice');
    const slot = field?.querySelector('.field__error');
    control.setAttribute('aria-invalid', message ? 'true' : 'false');
    field?.classList.toggle('field--invalid', Boolean(message));
    if (slot)
      slot.innerHTML = message
        ? `${ui.icon('circle-alert', 'sm')}<span>${BM.esc(message)}</span>`
        : '';
  };
  const validate = (form) => {
    /* A screen may add problems for controls the field rules cannot express. */
    const problems = current.screen.problems?.(form) || [];
    form.querySelectorAll('input, select, textarea').forEach((control) => {
      /* Account pickers report through the screen. */
      if (control.type === 'radio' && control.closest('.account-picker')) return;
      const message = checkField(control, form);
      showError(control, message);
      if (message) problems.push({ control, message });
    });
    const group = form.querySelector('[data-require-one]');
    if (group) {
      const missing = !group.querySelector('input:checked');
      let slot = group.querySelector(':scope > [data-require-slot]');
      if (!slot) {
        slot = document.createElement('p');
        slot.className = 'field__error';
        slot.dataset.requireSlot = '';
        slot.setAttribute('role', 'alert');
        group.prepend(slot);
      }
      slot.innerHTML = missing
        ? `${ui.icon('circle-alert', 'sm')}<span>${BM.esc(group.dataset.requireOne)}</span>`
        : '';
      if (missing) {
        problems.push({
          control: group.querySelector('input:not(:disabled)'),
          message: group.dataset.requireOne,
        });
      }
    }
    const summary = form.querySelector('[data-error-summary]');
    if (summary) {
      summary.hidden = problems.length < 2;
      summary.innerHTML =
        problems.length < 2
          ? ''
          : `<p><strong>${problems.length} fields need attention</strong></p><ul>${problems.map((p) => `<li><a href="#${p.control.id}" data-focus="${p.control.id}">${BM.esc(p.message)}</a></li>`).join('')}</ul>`;
    }
    if (problems.length) problems[0].control.focus();
    return problems.length === 0;
  };

  /* ---------- events ---------- */
  function onClick(event) {
    const target = event.target.closest('button, a, [data-drawer-close], [data-overlay]');
    if (!target) {
      closeMenus();
      /* A click anywhere on a table row follows its link, unless text is being selected. */
      const cell = event.target.closest('tr.clickable > td:not(.actions)');
      if (cell && !String(window.getSelection()))
        cell.parentElement.querySelector('.row-link').click();
      return;
    }
    const d = target.dataset;
    if (target.hasAttribute('data-overlay')) {
      if (event.target === target && !target.querySelector('[data-static]')) closeDialog(false);
      return;
    }
    if (d.menu) {
      const open = target.getAttribute('aria-expanded') !== 'true';
      closeMenus(target);
      target.setAttribute('aria-expanded', String(open));
      const list = document.getElementById(d.menu);
      list.hidden = !open;
      if (open) {
        placeMenu(list);
        list.querySelector('[role="menuitem"]').focus();
      }
      return;
    }
    closeMenus();
    if (d.skip !== undefined) {
      event.preventDefault();
      document.getElementById('main').focus();
    } else if (d.focus) {
      event.preventDefault();
      document.getElementById(d.focus).focus();
    } else if (d.go) {
      event.preventDefault();
      const params = Object.assign({ state: d.state }, d.params ? JSON.parse(d.params) : {});
      const go = () => {
        setDrawer(false);
        if (BM.byId.get(d.go)?.kind === 'dialog' && current.screen.kind !== 'dialog') {
          params.from = current.base.id;
          remember(target);
        }
        navigate(d.go, params);
      };
      const dirtyPage = root.querySelector('#app-root form[data-guard][data-dirty="true"]');
      if (dirtyPage) confirmDiscard(go);
      else go();
    } else if (target.hasAttribute('data-close')) {
      closeDialog(false);
    } else if (target.hasAttribute('data-drawer-open')) {
      setDrawer(true);
    } else if (target.hasAttribute('data-drawer-close')) {
      setDrawer(false);
    } else if (target.hasAttribute('data-sidebar-toggle')) {
      const app = root.querySelector('.app');
      const collapsed = !app.classList.contains('app--collapsed');
      app.classList.toggle('app--collapsed', collapsed);
      const name = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
      target.dataset.tooltip = name;
      target.querySelector('.nav__text').textContent = name;
      target.querySelector('svg').outerHTML = ui.icon(
        collapsed ? 'panel-left-open' : 'panel-left-close',
      );
      store.set('bm-sidebar', collapsed ? 'collapsed' : 'expanded');
    } else if (d.reveal) {
      const input = document.getElementById(d.reveal);
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      target.setAttribute('aria-pressed', String(show));
      target.querySelector('svg').outerHTML = ui.icon(show ? 'eye-off' : 'eye');
    } else if (d.copy) {
      navigator.clipboard?.writeText(d.copy).catch(() => {});
      toast('Copied to the clipboard', 'info');
    } else if (d.disclose) {
      const open = target.getAttribute('aria-expanded') !== 'true';
      target.setAttribute('aria-expanded', String(open));
      document.getElementById(d.disclose).classList.toggle('is-open', open);
    } else if (target.hasAttribute('data-switch')) {
      target.setAttribute('aria-checked', String(target.getAttribute('aria-checked') !== 'true'));
    } else if (target.hasAttribute('data-dismiss')) {
      target.closest('.toast').remove();
    } else if (target.hasAttribute('data-retry')) {
      navigate(current.screen.id, Object.assign({}, current.params, { state: undefined }));
    } else if (target.hasAttribute('data-clear-filter')) {
      navigate(current.screen.id, Object.assign({}, current.params, { state: undefined }));
      toast('Filters cleared (simulated)', 'info');
    } else if (d.sort) {
      toast('Sorting is performed by the server. Simulated here.', 'info');
    } else if (d.page) {
      toast('Paging is performed by the server. Simulated here.', 'info');
    } else if (d.toast) {
      toast(d.toast, d.tone);
    } else if (d.action) {
      current.screen.on?.[d.action]?.(target, current);
    }
  }

  function onKeydown(event) {
    const menuList = event.target.closest('[role="menu"]');
    if (menuList) {
      const items = Array.from(menuList.querySelectorAll('[role="menuitem"]'));
      const index = items.indexOf(document.activeElement);
      const moves = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 };
      if (event.key in moves) {
        event.preventDefault();
        items[(moves[event.key] + items.length) % items.length].focus();
        return;
      }
      if (event.key === 'Tab') closeMenus();
    }
    if (event.key === 'Escape') {
      const openMenu = root.querySelector('[data-menu][aria-expanded="true"]');
      if (openMenu) {
        closeMenus();
        openMenu.focus();
      } else if (!document.getElementById('drawer')?.hidden && document.getElementById('drawer')) {
        setDrawer(false);
      } else {
        closeDialog(false);
      }
    }
    if (event.key === 'Tab') {
      const trap = Array.from(
        root.querySelectorAll('.dialog, .drawer:not([hidden]) .drawer__panel'),
      ).pop();
      if (!trap) return;
      const focusable = Array.from(
        trap.querySelectorAll('button, a[href], input, select, textarea, [tabindex="0"]'),
      ).filter((n) => !n.disabled && n.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (
        event.shiftKey &&
        (document.activeElement === first || !trap.contains(document.activeElement))
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last || !trap.contains(document.activeElement))
      ) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  function onInput(event) {
    const form = event.target.closest('form');
    if (form) form.dataset.dirty = 'true';
    const dialog = event.target.closest('.dialog');
    if (dialog) dialog.dataset.dirty = 'true';
    if (event.target.getAttribute('aria-invalid') === 'true' && form) {
      if (!checkField(event.target, form)) showError(event.target, '');
    }
    current?.screen.onInput?.(event.target, current);
  }

  function onSubmit(event) {
    event.preventDefault();
    const form = event.target;
    if (!form.hasAttribute('data-sim') || form.dataset.busy === 'true') return;
    if (!validate(form)) return;
    if (current.screen.onSubmit && current.screen.onSubmit(form, current) === false) return;
    const button = form.querySelector('button[type="submit"]');
    form.dataset.busy = 'true';
    form.closest('.dialog')?.setAttribute('data-busy', '');
    if (button) {
      button.setAttribute('aria-busy', 'true');
      button.setAttribute('aria-disabled', 'true');
      button.innerHTML = `${ui.icon('loader-circle', 'sm').replace('class="icon', 'class="icon spin')}<span>Working…</span>`;
    }
    window.setTimeout(() => {
      if (!form.isConnected) return;
      form.dataset.dirty = 'false';
      const { success, successState, toast: message, toastTone } = form.dataset;
      if (success) navigate(success, Object.assign(restored(success), { state: successState }));
      else if (current.screen.kind === 'dialog') {
        form.closest('.dialog').removeAttribute('data-busy');
        closeDialog(true);
      } else navigate(current.screen.id, {});
      if (message)
        requestAnimationFrame(() => requestAnimationFrame(() => toast(message, toastTone)));
    }, 900);
  }

  BM.boot = () => {
    root = document.getElementById('root');
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKeydown);
    document.addEventListener('input', onInput);
    document.addEventListener('change', onInput);
    document.addEventListener('submit', onSubmit);
    window.addEventListener('hashchange', render);
    if (!location.hash) history.replaceState(null, '', '#/DSH-01');
    render();
  };
})();

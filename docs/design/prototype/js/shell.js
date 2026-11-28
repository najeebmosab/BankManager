/* Application, authentication, and bare layouts. */
/* global window */
(function () {
  const BM = window.BM;
  const e = BM.esc;
  const shell = (BM.shell = {});

  const brand = () =>
    `<span class="brand__mark" aria-hidden="true"><svg viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="var(--primary)"/><path d="M8 23V9l8 8 8-8v14" fill="none" stroke="#fff" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span class="brand__name" title="${e(BM.data.settings.bankName)}">${e(BM.data.settings.bankName)}</span>`;
  shell.brand = brand;

  const navList = (ctx, activeId) =>
    BM.navigation
      .map((section, s) => {
        const items = section.items.filter((item) => ctx.can(item.permission));
        if (!items.length) return '';
        return `<div class="nav__group"><p class="nav__label" id="nav-group-${s}-${ctx.navKey}">${e(section.group)}</p><ul aria-labelledby="nav-group-${s}-${ctx.navKey}">${items.map((item) => `<li><a class="nav__item" href="${e(BM.href(item.id))}" data-go="${item.id}" data-tooltip="${e(item.label)}"${item.id === activeId ? ' aria-current="page"' : ''}>${BM.ui.icon(item.icon)}<span class="nav__text">${e(item.label)}</span></a></li>`).join('')}</ul></div>`;
      })
      .join('');

  const userMenu = (ctx) => {
    const user = ctx.user;
    const initials = user.firstName[0] + user.lastName[0];
    return BM.ui.menu({
      label: `${BM.fullName(user)} ${ctx.roleName}, account menu`,
      triggerClass: 'user-trigger',
      triggerHtml: `<span class="avatar" aria-hidden="true" data-initials="${e(initials)}"></span><span class="user-trigger__text"><strong>${e(BM.fullName(user))}</strong> <span>${e(ctx.roleName)}</span></span>${BM.ui.icon('chevron-down', 'sm')}`,
      headerHtml: `<div class="menu__header" role="presentation"><strong>${e(BM.fullName(user))}</strong><span>${e(user.email)}</span><span>${e(ctx.roleName)}</span></div>`,
      items: [
        { label: 'My profile', icon: 'user-round', go: 'PRF-01' },
        { label: 'Change password', icon: 'key-round', go: 'PRF-02' },
        { label: 'Sign out', icon: 'log-out', go: 'AUTH-01', goState: 'signed-out' },
      ],
    });
  };

  const breadcrumbs = (trail) => {
    if (!trail.length) return '';
    return `<nav class="breadcrumbs" aria-label="Breadcrumb"><ol>${trail.map(([label, id], i) => `<li>${id && i < trail.length - 1 ? BM.ui.link({ label, go: id }) : `<span${i === trail.length - 1 ? ' aria-current="page"' : ''}>${e(label)}</span>`}</li>`).join('')}</ol></nav>`;
  };

  const simulationNote =
    '<p class="simulation-note">Design prototype · simulated actions · synthetic data · not a banking system</p>';

  shell.app = (ctx, screen, content) => {
    const crumbs =
      typeof screen.breadcrumbs === 'function' ? screen.breadcrumbs(ctx) : screen.breadcrumbs;
    const activeNav = screen.nav;
    ctx.navKey = 'side';
    const side = navList(ctx, activeNav);
    ctx.navKey = 'drawer';
    const drawer = navList(ctx, activeNav);
    const banner = ctx.params.banner;
    const banners = {
      offline: BM.ui.alert({
        tone: 'warning',
        live: true,
        title: 'You appear to be offline',
        text: 'Information may be out of date. Changes cannot be sent until the connection returns.',
      }),
      permissions: BM.ui.alert({
        tone: 'info',
        live: true,
        title: 'Your permissions changed',
        text: 'The last action was refused. The menu and actions now reflect your current role.',
      }),
    };
    /* Shown on every page while the employee has an unresolved financial entry (05 §7). */
    const unresolved =
      ctx.unresolved && screen.id !== 'TXN-03'
        ? BM.ui.alert({
            tone: 'warning',
            title: 'One of your operations has no confirmed outcome',
            text: 'It may or may not have been completed. Do not enter it again.',
            actions: [
              BM.ui.button({
                label: 'Resolve it',
                variant: 'secondary',
                size: 'sm',
                go: 'TXN-03',
                goState:
                  screen.id === 'TXN-01' && ctx.state === 'unresolved'
                    ? 'history-viewed'
                    : undefined,
              }),
            ],
          })
        : '';
    return `<div class="app${ctx.collapsed ? ' app--collapsed' : ''}">
<a class="skip-link" href="#main" data-skip>Skip to main content</a>
<aside class="sidebar" aria-label="Primary">
<div class="sidebar__brand">${brand()}</div>
<nav class="nav" aria-label="Main">${side}</nav>
<button type="button" class="sidebar__toggle nav__item" data-sidebar-toggle data-tooltip="${ctx.collapsed ? 'Expand sidebar' : 'Collapse sidebar'}">${BM.ui.icon(ctx.collapsed ? 'panel-left-open' : 'panel-left-close')}<span class="nav__text">${ctx.collapsed ? 'Expand sidebar' : 'Collapse sidebar'}</span></button>
</aside>
<div class="app__column">
<header class="topbar">
<button type="button" class="icon-button topbar__menu" aria-label="Open navigation" aria-expanded="false" aria-controls="drawer" data-drawer-open>${BM.ui.icon('menu')}</button>
<div class="topbar__brand">${brand()}</div>
${breadcrumbs(crumbs)}
<div class="topbar__end">${userMenu(ctx)}</div>
</header>
<main id="main" class="main" tabindex="-1">
<div class="page${screen.width ? ' page--' + screen.width : ''}">
${unresolved}
${banner && banners[banner] ? banners[banner] : ''}
${content}
${simulationNote}
</div>
</main>
</div>
<div class="drawer" id="drawer" hidden>
<div class="drawer__scrim" data-drawer-close></div>
<div class="drawer__panel" role="dialog" aria-modal="true" aria-label="Navigation">
<div class="drawer__head">${brand()}<button type="button" class="icon-button" aria-label="Close navigation" data-drawer-close>${BM.ui.icon('x')}</button></div>
<nav class="nav" aria-label="Main">${drawer}</nav>
</div>
</div>
</div>`;
  };

  shell.auth = (ctx, screen, content) => `<div class="auth">
<a class="skip-link" href="#main" data-skip>Skip to main content</a>
<div class="auth__aside" aria-hidden="true"><div class="auth__aside-inner">${brand()}<p class="auth__statement">Internal banking operations, with every shekel accounted for.</p><p class="auth__sub">Employee access only. Accounts are created by an administrator.</p></div></div>
<main id="main" class="auth__main" tabindex="-1"><div class="auth__brand">${brand()}</div><div class="auth__card">${content}</div>${simulationNote}</main>
</div>`;

  shell.bare = (ctx, screen, content) =>
    `<main id="main" class="bare" tabindex="-1"><div class="bare__brand">${brand()}</div>${content}${simulationNote}</main>`;
})();

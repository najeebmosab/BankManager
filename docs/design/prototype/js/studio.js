/* Design Studio: pick a screen, state, role, and viewport; the product renders in a frame. */
/* global window, document, history, location */
(function () {
  const BM = window.BM;
  const esc = BM.esc;
  const sizes = [
    ['fit', 'Fit window'],
    ['320x568', '320 × 568'],
    ['375x667', '375 × 667'],
    ['390x844', '390 × 844'],
    ['430x932', '430 × 932'],
    ['640x900', '640 × 900'],
    ['768x1024', '768 × 1024 tablet portrait'],
    ['1024x768', '1024 × 768 tablet landscape'],
    ['1280x720', '1280 × 720'],
    ['1366x768', '1366 × 768'],
    ['1440x900', '1440 × 900'],
    ['1536x864', '1536 × 864'],
    ['1920x1080', '1920 × 1080'],
    ['2560x1440', '2560 × 1440'],
    ['3440x1440', '3440 × 1440'],
    ['3840x2160', '3840 × 2160'],
  ];
  const compareSizes = ['390x844', '768x1024', '1440x900'];
  const state = Object.assign(
    { screen: 'DSH-01', variant: '', role: 'admin', size: 'fit', compare: '', wire: '' },
    Object.fromEntries(new window.URLSearchParams(location.hash.slice(1))),
  );
  if (!BM.byId.has(state.screen)) state.screen = BM.screens[0].id;
  /* The address is user input: accept only listed values. */
  if (!sizes.some(([value]) => value === state.size)) state.size = 'fit';
  if (!Object.hasOwn(BM.data.sessionRoles, state.role)) state.role = 'admin';

  const areaOrder = [
    'Authentication',
    'Application shell',
    'Dashboard',
    'Customers',
    'Accounts',
    'Transactions',
    'Employees',
    'Roles and permissions',
    'Reports',
    'Audit logs',
    'Settings and profile',
    'System states',
    'Design system',
  ];
  const rank = (area) => areaOrder.indexOf(area) + 1 || areaOrder.length + 1;
  const areas = [...new Set(BM.screens.map((s) => s.area))].sort((a, b) => rank(a) - rank(b));

  const documentLink = (href, code, label) =>
    `<li><a href="${href}" target="_blank" rel="noopener"><code>${code}</code><span>${label}</span></a></li>`;
  const screenList = areas
    .map(
      (area) =>
        `<section><h2>${esc(area)}</h2><ul>${BM.screens
          .filter((s) => s.area === area)
          .map(
            (s) =>
              `<li><a href="#screen=${s.id}" data-screen="${s.id}"><code>${s.id}</code><span>${esc(s.name)}</span></a></li>`,
          )
          .join('')}</ul></section>`,
    )
    .join('');
  const roleOptions = Object.entries(BM.data.sessionRoles)
    .filter(([key]) => key !== 'greeter')
    .map(([key, role]) => `<option value="${key}">${esc(role.name)}</option>`)
    .join('');

  const root = document.getElementById('studio');
  root.innerHTML = `<nav class="studio__nav" aria-label="Screens">
<div class="studio__brand"><h1>BankManager Design Studio</h1><p>Visual design approved 28 Nov 2026 · v0.2.0 · simulated actions, synthetic data</p></div>
<input class="studio__filter" type="search" aria-label="Filter screens" placeholder="Filter screens">
<div class="studio__list">${screenList}<section><h2>Documents</h2><ul>${documentLink('../references/visual-moodboard.html', 'REF', 'Moodboard')}${documentLink('../wireframes/index.html', 'WIRE', 'Wireframes')}${documentLink('../high-fidelity/index.html', 'HIFI', 'Screenshot gallery')}</ul></section></div>
</nav>
<main class="studio__main">
<div class="studio__bar">
<label>State<select data-key="variant"></select></label>
<label>Role<select data-key="role">${roleOptions}</select></label>
<label>Viewport (CSS px)<select data-key="size">${sizes.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
<button type="button" data-toggle="compare">Compare mobile · tablet · desktop</button>
<button type="button" data-toggle="wire">Grayscale structure</button>
<button type="button" data-reload>Reset preview</button>
<a class="studio__open" target="_blank" rel="noopener">Open full screen</a>
</div>
<div class="studio__info" aria-live="polite"></div>
<div class="studio__stage" tabindex="0" role="region" aria-label="Preview"></div>
</main>`;

  const stage = root.querySelector('.studio__stage');
  const info = root.querySelector('.studio__info');
  const url = () => {
    const params = new window.URLSearchParams({ role: state.role });
    if (state.variant) params.set('state', state.variant);
    if (state.wire) params.set('fidelity', 'wire');
    return `app.html#/${state.screen}?${params}`;
  };
  const layoutFrames = () => {
    stage.querySelectorAll('.device').forEach((device) => {
      const frame = device.querySelector('iframe');
      const box = device.querySelector('.device__box');
      const roomW = state.compare ? (stage.clientWidth - 80) / 3 : stage.clientWidth - 32;
      const roomH = stage.clientHeight - 60;
      const fit = device.dataset.size === 'fit';
      const [w, h] = fit
        ? [Math.max(320, Math.floor(roomW)), Math.max(400, Math.floor(roomH))]
        : device.dataset.size.split('x').map(Number);
      const scale = Math.min(1, roomW / w, fit ? 1 : roomH / h);
      frame.style.width = `${w}px`;
      frame.style.height = `${h}px`;
      frame.style.transform = `scale(${scale})`;
      box.style.width = `${Math.ceil(w * scale) + 2}px`;
      box.style.height = `${Math.ceil(h * scale) + 2}px`;
      device.querySelector('figcaption').textContent =
        `${w} × ${h} CSS px${scale < 1 ? ` · shown at ${Math.round(scale * 100)}%` : ''}`;
    });
  };
  const update = () => {
    const screen = BM.byId.get(state.screen);
    if (!screen.states.includes(state.variant)) state.variant = '';
    root
      .querySelectorAll('[data-screen]')
      .forEach((a) => a.setAttribute('aria-current', String(a.dataset.screen === state.screen)));
    root.querySelector('[data-key="variant"]').innerHTML = screen.states
      .map((s, i) => `<option value="${i ? s : ''}">${esc(s)}</option>`)
      .join('');
    root.querySelectorAll('[data-key]').forEach((c) => (c.value = state[c.dataset.key]));
    root
      .querySelectorAll('[data-toggle]')
      .forEach((b) => b.setAttribute('aria-pressed', String(Boolean(state[b.dataset.toggle]))));
    const note =
      screen.stateNotes?.[state.variant || screen.states[0]] || screen.spec?.purpose || '';
    const needs = screen.permissions.length ? ` · needs ${screen.permissions.join(' + ')}` : '';
    info.innerHTML = `<p><strong>${esc(screen.id)} · ${esc(screen.name)}</strong> — ${esc((screen.route || '') + needs)}</p><p>${esc(note)}</p>`;
    const list = state.compare ? compareSizes : [state.size];
    stage.innerHTML = list
      .map(
        (size) =>
          `<figure class="device" data-size="${esc(size)}"><figcaption></figcaption><div class="device__box"><iframe title="Preview of ${esc(screen.name)} at ${esc(size)}" src="${esc(url())}"></iframe></div></figure>`,
      )
      .join('');
    layoutFrames();
    root.querySelector('.studio__open').href = url();
    const hash = new window.URLSearchParams(Object.entries(state).filter(([, v]) => v));
    history.replaceState(null, '', `#${hash}`);
  };

  root.addEventListener('click', (event) => {
    const link = event.target.closest('[data-screen]');
    const toggle = event.target.closest('[data-toggle]');
    if (link) {
      event.preventDefault();
      state.screen = link.dataset.screen;
      state.variant = '';
      update();
    } else if (toggle) {
      state[toggle.dataset.toggle] = state[toggle.dataset.toggle] ? '' : '1';
      update();
    } else if (event.target.closest('[data-reload]')) update();
  });
  root.addEventListener('change', (event) => {
    const key = event.target.dataset.key;
    if (!key) return;
    state[key] = event.target.value;
    update();
  });
  root.querySelector('.studio__filter').addEventListener('input', (event) => {
    const query = event.target.value.trim().toLowerCase();
    root.querySelectorAll('.studio__list section').forEach((section) => {
      let shown = 0;
      section.querySelectorAll('li').forEach((li) => {
        li.hidden = !li.textContent.toLowerCase().includes(query);
        if (!li.hidden) shown += 1;
      });
      section.hidden = shown === 0;
    });
  });
  window.addEventListener('resize', layoutFrames);
  update();
})();

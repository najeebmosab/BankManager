/* Shared component library of the prototype. Every screen builds on these functions so
   the product keeps one design language. All functions return HTML strings; text values
   are escaped here, `*Html` options are trusted markup produced by other ui functions. */
/* global window */
(function () {
  const BM = window.BM;
  const e = BM.esc;
  const ui = (BM.ui = {});
  let counter = 0;
  const uid = (prefix) => `${prefix}-${(counter += 1)}`;
  ui.resetIds = () => (counter = 0);
  const attrs = (map = {}) =>
    Object.entries(map)
      .filter(([, v]) => v !== undefined && v !== null && v !== false)
      .map(([k, v]) => (v === true ? ` ${k}` : ` ${k}="${e(v)}"`))
      .join('');
  ui.attrs = attrs;

  ui.icon = (name, size = 'md') =>
    `<svg class="icon icon--${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${window.BM_ICONS[name] || window.BM_ICONS['circle-help']}</svg>`;

  /* ---------- actions ---------- */
  const goAttrs = (o) => ({
    'data-go': o.go,
    'data-state': o.goState,
    'data-params': o.params ? JSON.stringify(o.params) : undefined,
  });
  /** variant: primary | secondary | ghost | destructive; size: md | sm */
  ui.button = (o) => {
    const cls = `button button--${o.variant || 'secondary'}${o.size === 'sm' ? ' button--sm' : ''}${o.block ? ' button--block' : ''}`;
    const icon = o.loading
      ? ui.icon('loader-circle', 'sm').replace('class="icon', 'class="icon spin')
      : o.icon
        ? ui.icon(o.icon, 'sm')
        : '';
    return `<button class="${cls}"${attrs(Object.assign({ type: o.type || 'button', disabled: o.disabled, 'aria-busy': o.loading ? 'true' : undefined }, goAttrs(o), o.attrs))}>${icon}<span>${e(o.label)}</span></button>`;
  };
  ui.iconButton = (o) =>
    `<button class="icon-button${o.size === 'sm' ? ' icon-button--sm' : ''}"${attrs(Object.assign({ type: 'button', 'aria-label': o.label, 'data-tooltip': o.label, disabled: o.disabled }, goAttrs(o), o.attrs))}>${ui.icon(o.icon)}</button>`;
  ui.link = (o) =>
    `<a class="link${o.cls ? ' ' + o.cls : ''}" href="${e(BM.href(o.go, Object.assign({ state: o.goState }, o.params)))}"${attrs(Object.assign({ 'data-go': o.go, 'data-state': o.goState, 'data-params': o.params ? JSON.stringify(o.params) : undefined }, o.attrs))}>${o.icon ? ui.icon(o.icon, 'sm') : ''}${o.html || e(o.label)}</a>`;
  /** items: [{label, icon, go, goState, danger, attrs}] ; null entries are skipped. */
  ui.menu = (o) => {
    const items = o.items.filter(Boolean);
    if (!items.length) return '';
    const id = uid('menu');
    const trigger = o.triggerHtml
      ? `<button type="button" class="${o.triggerClass || 'menu-trigger'}" aria-haspopup="menu" aria-expanded="false" aria-controls="${id}" data-menu="${id}" aria-label="${e(o.label)}">${o.triggerHtml}</button>`
      : `<button type="button" class="icon-button" aria-haspopup="menu" aria-expanded="false" aria-controls="${id}" data-menu="${id}" aria-label="${e(o.label)}">${ui.icon(o.icon || 'ellipsis')}</button>`;
    return `<div class="menu">${trigger}<div class="menu__list" id="${id}" role="menu" hidden>${o.headerHtml || ''}${items
      .map(
        (item) =>
          `<button type="button" role="menuitem" tabindex="-1" class="menu__item${item.danger ? ' menu__item--danger' : ''}"${attrs(Object.assign({}, goAttrs(item), item.attrs))}>${item.icon ? ui.icon(item.icon, 'sm') : ''}<span>${e(item.label)}</span></button>`,
      )
      .join('')}</div></div>`;
  };

  /* ---------- page structure ---------- */
  /** {title, subtitle, metaHtml, actions: [html], back: {label, go}} */
  ui.pageHeader = (o) => {
    const actions = (o.actions || []).filter(Boolean);
    return `<header class="page-header">${o.back ? ui.link({ label: o.back.label, go: o.back.go, icon: 'arrow-left', cls: 'page-header__back' }) : ''}<div class="page-header__main"><h1 tabindex="-1">${e(o.title)}</h1>${o.metaHtml ? `<div class="page-header__meta">${o.metaHtml}</div>` : ''}${o.subtitle ? `<p class="page-header__subtitle">${e(o.subtitle)}</p>` : ''}</div>${actions.length ? `<div class="page-header__actions">${actions.join('')}</div>` : ''}</header>`;
  };
  ui.card = (o) =>
    `<section class="card${o.cls ? ' ' + o.cls : ''}"${o.label ? ` aria-label="${e(o.label)}"` : ''}>${o.title ? `<div class="card__header"><div><h2 class="card__title">${e(o.title)}</h2>${o.caption ? `<p class="card__caption">${e(o.caption)}</p>` : ''}</div>${o.actionsHtml ? `<div class="card__actions">${o.actionsHtml}</div>` : ''}</div>` : ''}<div class="card__body${o.flush ? ' card__body--flush' : ''}">${o.body}</div></section>`;
  ui.statCard = (o) =>
    `<div class="stat"><div class="stat__label">${o.icon ? ui.icon(o.icon, 'sm') : ''}<span>${e(o.label)}</span></div><div class="stat__value">${e(o.value)}</div>${o.caption ? `<div class="stat__caption">${e(o.caption)}</div>` : ''}${o.footerHtml || ''}</div>`;
  /** items: [[label, valueHtml]] */
  ui.details = (items, o = {}) =>
    `<dl class="details${o.columns === 1 ? ' details--single' : ''}">${items
      .filter(Boolean)
      .map(
        ([label, html]) => `<div class="details__item"><dt>${e(label)}</dt><dd>${html}</dd></div>`,
      )
      .join('')}</dl>`;
  ui.text = (value) => e(value === '' || value === undefined || value === null ? '—' : value);
  ui.mono = (value) => `<span class="mono">${e(value)}</span>`;
  ui.money = (minor, o = {}) =>
    `<span class="money${o.tone ? ' money--' + o.tone : ''}${o.size ? ' money--' + o.size : ''}">${e(BM.formatMoney(minor, o))}</span>`;
  ui.copyable = (value, label) =>
    `<span class="copyable">${ui.mono(value)}${ui.iconButton({ icon: 'copy', label: 'Copy ' + label, size: 'sm', attrs: { 'data-copy': value } })}</span>`;

  /* ---------- status (icon + text, never colour alone) ---------- */
  const statuses = {
    customer: {
      active: ['success', 'circle-check', 'Active'],
      suspended: ['warning', 'circle-pause', 'Suspended'],
      inactive: ['neutral', 'circle-minus', 'Inactive'],
    },
    account: {
      active: ['success', 'circle-check', 'Active'],
      frozen: ['info', 'snowflake', 'Frozen'],
      closed: ['neutral', 'circle-minus', 'Closed'],
    },
    employee: {
      active: ['success', 'circle-check', 'Active'],
      inactive: ['neutral', 'circle-minus', 'Inactive'],
      pending: ['warning', 'hourglass', 'Awaiting activation'],
    },
    transaction: {
      deposit: ['success', 'arrow-down-to-line', 'Deposit'],
      withdrawal: ['warning', 'arrow-up-from-line', 'Withdrawal'],
      transfer: ['primary', 'arrow-left-right', 'Transfer'],
    },
  };
  ui.badge = (label, tone = 'neutral', icon) =>
    `<span class="badge badge--${tone}">${icon ? ui.icon(icon, 'sm') : ''}<span>${e(label)}</span></span>`;
  ui.status = (kind, value) => {
    const [tone, icon, label] = statuses[kind][value] || ['neutral', 'circle-help', value];
    return ui.badge(label, tone, icon);
  };
  ui.employeeStatus = (employee) =>
    ui.status(
      'employee',
      employee.status === 'inactive'
        ? 'inactive'
        : employee.activationPending
          ? 'pending'
          : 'active',
    );

  /* ---------- feedback ---------- */
  const alertIcons = {
    info: 'info',
    success: 'circle-check',
    warning: 'triangle-alert',
    danger: 'circle-alert',
  };
  /** {tone, title, text, bodyHtml, actions: [html], live} */
  ui.alert = (o) => {
    const tone = o.tone || 'info';
    return `<div class="alert alert--${tone}"${o.live ? ` role="${tone === 'danger' ? 'alert' : 'status'}"` : ''}>${ui.icon(alertIcons[tone])}<div class="alert__content">${o.title ? `<p class="alert__title">${e(o.title)}</p>` : ''}${o.text ? `<p>${e(o.text)}</p>` : ''}${o.bodyHtml || ''}${o.actions ? `<div class="alert__actions">${o.actions.filter(Boolean).join('')}</div>` : ''}</div></div>`;
  };
  /** {icon, title, text, actions, requestId, tone, headingLevel} */
  ui.emptyState = (o) =>
    `<div class="empty${o.tone ? ' empty--' + o.tone : ''}"><div class="empty__icon">${ui.icon(o.icon || 'inbox', 'xl')}</div><h${o.headingLevel || 2} class="empty__title"${o.headingLevel === 1 ? ' tabindex="-1"' : ''}>${e(o.title)}</h${o.headingLevel || 2}><p class="empty__text">${e(o.text)}</p>${o.requestId ? `<p class="empty__ref">Request ID ${ui.copyable(o.requestId, 'request ID')}</p>` : ''}${o.actions ? `<div class="empty__actions">${o.actions.filter(Boolean).join('')}</div>` : ''}</div>`;
  ui.errorState = (o = {}) =>
    ui.emptyState({
      icon: o.icon || 'circle-alert',
      tone: 'danger',
      headingLevel: o.headingLevel,
      title: o.title || 'This information could not be loaded',
      text:
        o.text ||
        'The server returned an error. Try again. If it keeps happening, give the request ID to support.',
      requestId: o.requestId === null ? null : o.requestId || 'req_7f3k29qa',
      actions: o.actions || [
        ui.button({
          label: 'Try again',
          icon: 'refresh-cw',
          variant: 'primary',
          attrs: { 'data-retry': true },
        }),
      ],
    });
  ui.skeleton = (type = 'table', rows = 6) => {
    const bar = (w) => `<span class="skeleton" style="--w:${w}"></span>`;
    let inner = '';
    if (type === 'table')
      inner = `<div class="card"><div class="skeleton-rows">${Array.from({ length: rows }, (_, i) => `<div class="skeleton-row">${bar('18%')}${bar(i % 2 ? '28%' : '34%')}${bar('14%')}${bar('12%')}</div>`).join('')}</div></div>`;
    if (type === 'stats')
      inner = `<div class="grid grid--stats">${Array.from({ length: rows }, () => `<div class="stat">${bar('55%')}${bar('75%')}${bar('40%')}</div>`).join('')}</div>`;
    if (type === 'detail')
      inner = `<div class="card"><div class="skeleton-rows">${Array.from({ length: rows }, () => `<div class="skeleton-row">${bar('22%')}${bar('48%')}</div>`).join('')}</div></div>`;
    if (type === 'chart')
      inner = `<div class="card"><div class="skeleton-chart">${Array.from({ length: 14 }, (_, i) => `<span class="skeleton" style="--h:${30 + ((i * 37) % 60)}%"></span>`).join('')}</div></div>`;
    return `<div role="status" aria-busy="true"><span class="sr-only">Loading</span><div aria-hidden="true">${inner}</div></div>`;
  };

  /* ---------- forms ---------- */
  /**
   * {name, label, type: text|email|password|money|date|tel|search|textarea|select,
   *  value, hint, error, required, optional, readonly, disabled, options: [[value,label]],
   *  validate: 'nationalId|email|phone|amount|password|name', max, min, match, autocomplete}
   */
  ui.field = (o) => {
    const id = uid('field-' + o.name);
    const described = [o.hint && id + '-hint', id + '-error'].filter(Boolean).join(' ');
    const common = {
      id,
      name: o.name,
      required: o.required,
      readonly: o.readonly,
      disabled: o.disabled,
      'aria-describedby': described,
      'aria-invalid': o.error ? 'true' : undefined,
      'data-validate': o.validate,
      'data-max': o.max,
      'data-min': o.min,
      'data-match': o.match,
      'data-label': o.label,
      autocomplete: o.autocomplete || 'off',
    };
    let control;
    if (o.type === 'select') {
      control = `<div class="select"><select class="input"${attrs(common)}>${o.placeholder ? `<option value="">${e(o.placeholder)}</option>` : ''}${o.options.map(([v, l, dis]) => `<option value="${e(v)}"${v === o.value ? ' selected' : ''}${dis ? ' disabled' : ''}>${e(l)}</option>`).join('')}</select>${ui.icon('chevron-down', 'sm')}</div>`;
    } else if (o.type === 'textarea') {
      control = `<textarea class="input input--area" rows="${o.rows || 3}"${attrs(common)}>${e(o.value)}</textarea>`;
    } else if (o.type === 'money') {
      control = `<div class="input-affix"><span class="input-affix__text" aria-hidden="true">₪</span><input class="input input--money" inputmode="decimal" placeholder="0.00"${attrs(Object.assign({}, common, { type: 'text', value: o.value, 'data-validate': 'amount' }))}><span class="input-affix__suffix" aria-hidden="true">ILS</span></div>`;
    } else if (o.type === 'password') {
      control = `<div class="input-affix input-affix--end"><input class="input"${attrs(Object.assign({ type: 'password', value: o.value }, common))}>${ui.iconButton({ icon: 'eye', label: 'Show ' + o.label.toLowerCase(), size: 'sm', attrs: { 'data-reveal': id, 'aria-pressed': 'false' } })}</div>`;
    } else {
      control = `<input class="input"${attrs(Object.assign({ type: o.type || 'text', value: o.value, inputmode: o.inputmode }, common))}>`;
    }
    return `<div class="field${o.error ? ' field--invalid' : ''}${o.wide ? ' field--wide' : ''}"><label class="field__label" for="${id}">${e(o.label)}${o.optional ? ' <span class="field__optional">(optional)</span>' : ''}</label>${control}${o.hint ? `<p class="field__hint" id="${id}-hint">${e(o.hint)}</p>` : ''}<p class="field__error" id="${id}-error">${o.error ? ui.icon('circle-alert', 'sm') + `<span>${e(o.error)}</span>` : ''}</p></div>`;
  };
  ui.checkbox = (o) => {
    const id = uid('check-' + o.name);
    return `<div class="choice${o.disabled ? ' choice--disabled' : ''}"><input type="${o.type || 'checkbox'}" id="${id}"${attrs({ name: o.name, value: o.value, checked: o.checked, disabled: o.disabled, required: o.required, 'data-label': o.label, 'aria-describedby': o.hint ? id + '-hint' : undefined })}><div><label for="${id}">${e(o.label)}</label>${o.hint ? `<p class="field__hint" id="${id}-hint">${e(o.hint)}</p>` : ''}</div></div>`;
  };
  ui.radioGroup = (o) =>
    `<fieldset class="field"><legend class="field__label">${e(o.label)}</legend><div class="choice-cards">${o.options.map((opt) => `<label class="choice-card"><input type="radio" name="${e(o.name)}" value="${e(opt.value)}"${opt.value === o.value ? ' checked' : ''}><span><strong>${e(opt.label)}</strong>${opt.hint ? `<span class="field__hint">${e(opt.hint)}</span>` : ''}</span></label>`).join('')}</div></fieldset>`;
  ui.switchControl = (o) =>
    `<button type="button" role="switch" class="switch" aria-checked="${o.checked ? 'true' : 'false'}" data-switch${attrs({ disabled: o.disabled })}><span class="switch__track" aria-hidden="true"><span class="switch__thumb"></span></span><span>${e(o.label)}</span></button>`;
  ui.errorSummary = () =>
    '<div class="error-summary" data-error-summary role="alert" tabindex="-1" hidden></div>';
  ui.formGrid = (html) => `<div class="form-grid">${html}</div>`;

  /* ---------- navigation within a page ---------- */
  /** items: [{label, go, goState, params, current, count}] — link tabs that change the URL. */
  ui.tabs = (o) =>
    `<nav class="tabs" aria-label="${e(o.label)}"><ul>${o.items
      .filter(Boolean)
      .map(
        (t) =>
          `<li>${ui.link({ go: t.go, goState: t.goState, params: t.params, cls: 'tabs__tab', html: e(t.label) + (t.count !== undefined ? ` <span class="tabs__count">${e(t.count)}</span>` : ''), attrs: { 'aria-current': t.current ? 'page' : undefined } })}</li>`,
      )
      .join('')}</ul></nav>`;

  /**
   * {search: {label, placeholder, value}, filters: [{name,label,options,value}],
   *  dateRange: {from,to}, chips: [label], updating}
   */
  ui.filterBar = (o) => {
    const chips = o.chips || [];
    const filterCount = (o.filters || []).length + (o.dateRange ? 1 : 0);
    const panel = uid('filters');
    const search = o.search
      ? `<div class="filter-bar__search">${ui.icon('search', 'sm')}<input class="input" type="search" aria-label="${e(o.search.label)}" placeholder="${e(o.search.placeholder || o.search.label)}" value="${e(o.search.value || '')}" maxlength="100" data-search></div>`
      : '';
    const selects = (o.filters || [])
      .map((f) =>
        ui.field({
          name: f.name,
          label: f.label,
          type: 'select',
          value: f.value,
          options: f.options,
        }),
      )
      .join('');
    const range = o.dateRange ? ui.dateRange(o.dateRange) : '';
    return `<div class="filter-bar">${search}${filterCount ? `<button type="button" class="button button--secondary filter-bar__toggle" aria-expanded="false" aria-controls="${panel}" data-disclose="${panel}">${ui.icon('filter', 'sm')}<span>Filters${chips.length ? ` (${chips.length})` : ''}</span></button><div class="filter-bar__filters" id="${panel}">${selects}${range}</div>` : ''}</div>${chips.length ? `<div class="chips" role="group" aria-label="Active filters"><span class="chips__label">Active filters</span>${chips.map((c) => `<button type="button" class="chip" data-clear-filter aria-label="Remove filter ${e(c)}"><span>${e(c)}</span>${ui.icon('x', 'sm')}</button>`).join('')}<button type="button" class="button button--ghost button--sm" data-clear-filter><span>Clear all</span></button></div>` : ''}${o.updating ? `<div class="updating" role="status">${ui.icon('loader-circle', 'sm').replace('class="icon', 'class="icon spin')}<span>Updating results — showing previous rows</span></div>` : ''}`;
  };
  ui.dateRange = (o = {}) =>
    `<fieldset class="date-range"><legend class="sr-only">Date range (Asia/Jerusalem)</legend>${ui.field({ name: 'from', label: 'From', type: 'date', value: o.from, error: o.fromError })}${ui.field({ name: 'to', label: 'To', type: 'date', value: o.to, error: o.error })}</fieldset>`;

  /* ---------- data table ---------- */
  /**
   * {caption, columns: [{label, render(row), num, sort, sortDir, priority: 2|3, primary}],
   *  rows, rowGo(row) -> {go, params, label}, actions(row) -> menu items, card(row) -> {title, meta, valueHtml, badgeHtml}}
   * priority 2 columns hide below 64rem of container width, priority 3 below 80rem.
   * Below 40rem the table is replaced by a list that keeps every column.
   */
  ui.table = (o) => {
    const cls = (c) => [c.num && 'num', c.priority && 'p' + c.priority].filter(Boolean).join(' ');
    const nameCell = (c, row, i) => {
      const html = c.render(row);
      if (i !== 0 || !o.rowGo) return html;
      const t = o.rowGo(row);
      return ui.link({
        go: t.go,
        goState: t.goState,
        params: t.params,
        html,
        cls: 'row-link',
      });
    };
    const head = o.columns
      .map(
        (c) =>
          `<th scope="col" class="${cls(c)}"${c.sortDir ? ` aria-sort="${c.sortDir === 'asc' ? 'ascending' : 'descending'}"` : ''}>${c.sort ? `<button type="button" class="sort" data-sort="${e(c.sort)}"><span>${e(c.label)}</span>${ui.icon(c.sortDir === 'asc' ? 'arrow-up' : c.sortDir === 'desc' ? 'arrow-down' : 'chevrons-up-down', 'sm')}</button>` : e(c.label)}</th>`,
      )
      .join('');
    const body = o.rows
      .map(
        (row) =>
          `<tr${o.rowGo ? ' class="clickable"' : ''}>${o.columns.map((c, i) => `<td class="${cls(c)}">${nameCell(c, row, i)}</td>`).join('')}${o.actions ? `<td class="actions">${ui.menu({ label: 'Actions for row', items: o.actions(row) })}</td>` : ''}</tr>`,
      )
      .join('');
    const items = o.rows.map((row) => {
      const card = o.card ? o.card(row) : { title: o.columns[0].render(row) };
      const rest =
        o.card && card.fields
          ? card.fields
          : o.columns.slice(1).map((c) => [c.label, c.render(row)]);
      const target = o.rowGo && o.rowGo(row);
      return `<li class="record"><div class="record__top"><div class="record__title">${target ? ui.link({ go: target.go, goState: target.goState, params: target.params, html: card.title, cls: 'row-link' }) : card.title}</div>${card.badgeHtml || ''}${o.actions ? ui.menu({ label: 'Actions for row', items: o.actions(row) }) : ''}</div>${card.valueHtml ? `<p class="record__value">${card.valueHtml}</p>` : ''}<dl class="record__fields">${rest.map(([label, html]) => `<div><dt>${e(label)}</dt><dd>${html}</dd></div>`).join('')}</dl></li>`;
    });
    return `<div class="table"><div class="table__scroll" tabindex="0" role="region" aria-label="${e(o.caption)}"><table><caption class="sr-only">${e(o.caption)}</caption><thead><tr>${head}${o.actions ? '<th scope="col" class="actions"><span class="sr-only">Actions</span></th>' : ''}</tr></thead><tbody>${body}</tbody></table></div><ul class="table__records" aria-label="${e(o.caption)}">${items.join('')}</ul></div>`;
  };
  ui.pagination = (o) => {
    const from = (o.page - 1) * o.pageSize + 1;
    const to = Math.min(o.page * o.pageSize, o.total);
    const pages = Math.max(1, Math.ceil(o.total / o.pageSize));
    return `<nav class="pagination" aria-label="Pagination"><p>${e(BM.formatCount(from))}–${e(BM.formatCount(to))} of ${e(BM.formatCount(o.total))}</p><div class="pagination__controls">${ui.field(
      {
        name: 'pageSize',
        label: 'Rows per page',
        type: 'select',
        value: String(o.pageSize),
        options: [
          ['20', '20'],
          ['50', '50'],
          ['100', '100'],
        ],
      },
    )}<div class="pagination__nav">${ui.iconButton({ icon: 'chevron-left', label: 'Previous page', disabled: o.page <= 1, attrs: { 'data-page': 'prev' } })}<span class="pagination__page">Page ${e(o.page)} of ${e(BM.formatCount(pages))}</span>${ui.iconButton({ icon: 'chevron-right', label: 'Next page', disabled: o.page >= pages, attrs: { 'data-page': 'next' } })}</div></div></nav>`;
  };
  /**
   * Standard list behaviour. Returns null when the state is not a list state.
   * {noun, createHtml, emptyText}
   */
  ui.listState = (state, o) => {
    if (state === 'loading') return ui.skeleton('table', 8);
    if (state === 'error')
      return ui.card({ body: ui.errorState({ title: `${o.noun} could not be loaded` }) });
    if (state === 'empty')
      return ui.card({
        body: ui.emptyState({
          icon: o.icon || 'inbox',
          title: `No ${o.noun.toLowerCase()} yet`,
          text: o.emptyText,
          actions: o.createHtml ? [o.createHtml] : undefined,
        }),
      });
    if (state === 'no-results')
      return ui.card({
        body: ui.emptyState({
          icon: 'search-x',
          title: 'No matching results',
          text: 'Nothing matches the current search and filters. Change or clear them to see more.',
          actions: [
            ui.button({ label: 'Clear search and filters', attrs: { 'data-clear-filter': true } }),
          ],
        }),
      });
    return null;
  };

  /* ---------- charts (always paired with a data table) ---------- */
  /** {title, series: [{key,label,tone}], points: [{label, values: {key: number}}], format(n)} */
  ui.barChart = (o) => {
    const peak = Math.max(0, ...o.points.flatMap((p) => o.series.map((s) => p.values[s.key] || 0)));
    /* Small counts get an even axis maximum so that the middle label is distinct. */
    const max = peak < 2 ? 2 : peak < 10 ? peak + (peak % 2) : peak;
    const every = Math.ceil(o.points.length / 7);
    /* Narrow containers draw only the last seven periods of a long series. */
    const long = o.points.length > 14;
    const label = (p, i) => {
      const regular = i % every === 0;
      const tail = long && i >= o.points.length - 7;
      return `<span class="chart__label${tail && !regular ? ' chart__label--tail' : ''}">${regular || tail ? e(p.label) : ''}</span>`;
    };
    const legend = `<ul class="legend">${o.series.map((s) => `<li><span class="swatch swatch--${s.tone}" aria-hidden="true"></span>${e(s.label)}</li>`).join('')}</ul>`;
    const plot = `<div class="chart-box" aria-hidden="true"><div class="chart"><div class="chart__axis"><span>${e(o.format(max))}</span><span>${e(o.format(Math.round(max / 2)))}</span><span>${e(o.format(0))}</span></div><div class="chart__plot${o.points.length > 31 ? ' chart__plot--dense' : ''}${long ? ' chart__plot--long' : ''}">${o.points.map((p, i) => `<div class="chart__group" title="${e(p.label + ': ' + o.series.map((s) => s.label + ' ' + o.format(p.values[s.key] || 0)).join(', '))}"><div class="chart__bars">${o.series.map((s) => `<span class="chart__bar chart__bar--${s.tone}" style="--v:${((p.values[s.key] || 0) / max).toFixed(4)}"></span>`).join('')}</div>${label(p, i)}</div>`).join('')}</div></div></div>`;
    const table = `<details class="chart-table"><summary>View as table</summary><div class="table__scroll" tabindex="0" role="region" aria-label="${e(o.title)} data"><table><caption class="sr-only">${e(o.title)}</caption><thead><tr><th scope="col">Date</th>${o.series.map((s) => `<th scope="col" class="num">${e(s.label)}</th>`).join('')}</tr></thead><tbody>${o.points.map((p) => `<tr><th scope="row">${e(p.label)}</th>${o.series.map((s) => `<td class="num">${e(o.format(p.values[s.key] || 0))}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
    const note = long
      ? `<p class="chart__note">This chart shows the last 7 of ${o.points.length} periods. The table has all of them.</p>`
      : '';
    return `<figure class="chart-figure"><figcaption class="sr-only">${e(o.title)}. The same values are available in the table below.</figcaption>${legend}${plot}${note}${table}</figure>`;
  };
  /** Proportional distribution with a labelled list; items: [{label, value, tone, display}] */
  ui.distribution = (items, label) => {
    const total = items.reduce((s, i) => s + i.value, 0) || 1;
    return `<div class="distribution"><div class="distribution__bar" role="img" aria-label="${e(label + ': ' + items.map((i) => `${i.label} ${i.display}`).join(', '))}">${items
      .filter((i) => i.value)
      .map(
        (i) =>
          `<span class="distribution__part swatch--${i.tone}" style="--v:${(i.value / total).toFixed(4)}"></span>`,
      )
      .join(
        '',
      )}</div><ul class="distribution__list">${items.map((i) => `<li><span class="swatch swatch--${i.tone}" aria-hidden="true"></span><span>${e(i.label)}</span><strong>${e(i.display)}</strong><span class="distribution__share">${Math.round((i.value / total) * 100)}%</span></li>`).join('')}</ul></div>`;
  };

  /* ---------- financial and audit patterns ---------- */
  ui.steps = (labels, current) =>
    `<ol class="steps">${labels.map((l, i) => `<li class="steps__item${i < current ? ' is-done' : ''}"${i === current ? ' aria-current="step"' : ''}><span class="steps__marker" aria-hidden="true">${i < current ? ui.icon('check', 'sm') : i + 1}</span><span>${e(l)}</span></li>`).join('')}</ol>`;
  /** {operation, amountMinor, rows: [[label, html]]} */
  ui.review = (o) =>
    `<div class="review"><div class="review__amount"><span>${e(o.operation)} amount</span>${ui.money(o.amountMinor, { size: 'xl' })}<span>Israeli new shekel (ILS)</span></div>${ui.details(o.rows, { columns: 1 })}</div>`;
  const show = (v) => {
    if (v === undefined) return '<span class="muted">—</span>';
    if (Array.isArray(v))
      return `<ul class="plain">${v.map((x) => `<li>${ui.mono(x)}</li>`).join('')}</ul>`;
    return typeof v === 'number' ? ui.money(v) : e(v);
  };
  /** changes: audit `changes` object; redacted fields never show a value (BR-AUD-03). */
  ui.diff = (changes) => {
    const rows = Object.entries(changes || {});
    if (!rows.length) return '<p class="muted">This event records no field changes.</p>';
    return `<div class="diff"><table><caption class="sr-only">Recorded field changes</caption><thead><tr><th scope="col">Field</th><th scope="col">Before</th><th scope="col">After</th></tr></thead><tbody>${rows.map(([field, c]) => (c === '[REDACTED]' ? `<tr><th scope="row">${ui.mono(field)}</th><td colspan="2"><span class="redacted">${ui.icon('eye-off', 'sm')}Changed — value not recorded</span></td></tr>` : `<tr><th scope="row">${ui.mono(field)}</th><td class="diff__before">${show(c.from)}</td><td class="diff__after">${show(c.to)}</td></tr>`)).join('')}</tbody></table></div>`;
  };

  /* ---------- dialog content helpers ---------- */
  ui.cancelButton = (label = 'Cancel') => ui.button({ label, attrs: { 'data-close': true } });
  /** Footer submit button of a simulated form. */
  ui.submit = (label, o = {}) =>
    ui.button({
      label,
      type: 'submit',
      variant: o.variant || 'primary',
      loading: o.loading,
      disabled: o.disabled,
      icon: o.icon,
    });
  /** Context shown at the top of confirmation dialogs. */
  ui.subject = (title, meta, badgeHtml = '') =>
    `<div class="subject"><div><p class="subject__title">${e(title)}</p><p class="subject__meta">${meta}</p></div>${badgeHtml}</div>`;
})();

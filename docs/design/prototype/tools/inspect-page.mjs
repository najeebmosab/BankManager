// Layout and naming checks executed inside the rendered page. Must stay self-contained:
// Playwright serializes this function into the browser.
export const inspectPage = ({ touch = false } = {}) => {
  const doc = globalThis.document;
  const view = { width: doc.documentElement.clientWidth, height: globalThis.innerHeight };
  const issues = [];
  const label = (node) =>
    `${node.tagName.toLowerCase()}${node.className && typeof node.className === 'string' ? '.' + node.className.trim().split(/\s+/).join('.') : ''}`.slice(
      0,
      80,
    );
  const visible = (node) => {
    const style = globalThis.getComputedStyle(node);
    const box = node.getBoundingClientRect();
    return (
      style.visibility !== 'hidden' &&
      style.display !== 'none' &&
      box.width > 1 &&
      box.height > 1 &&
      !node.closest('[hidden], [inert], .sr-only, .skip-link')
    );
  };
  const overflow = doc.documentElement.scrollWidth - view.width;
  if (overflow > 0) issues.push({ type: 'page-overflow', detail: `${overflow}px` });

  const scroller = (node) => {
    for (let n = node.parentElement; n && n !== doc.body; n = n.parentElement) {
      if (
        /(auto|scroll)/.test(globalThis.getComputedStyle(n).overflowX) &&
        n.scrollWidth > n.clientWidth
      )
        return n;
    }
    return null;
  };
  doc.querySelectorAll('#root *').forEach((node) => {
    if (!visible(node) || node.closest('svg')) return;
    const box = node.getBoundingClientRect();
    if ((box.right > view.width + 1 || box.left < -1) && !scroller(node)) {
      issues.push({ type: 'outside-viewport', detail: label(node) });
    }
    const style = globalThis.getComputedStyle(node);
    const clips = style.overflowX === 'hidden' && style.textOverflow !== 'ellipsis';
    if (
      clips &&
      node.scrollWidth > node.clientWidth + 1 &&
      node.textContent.trim() &&
      !node.matches('.table, .app__column, .nav__item, .distribution__bar')
    ) {
      issues.push({ type: 'clipped-content', detail: label(node) });
    }
    // Text cut with an ellipsis must keep its full value available.
    if (
      style.textOverflow === 'ellipsis' &&
      node.scrollWidth > node.clientWidth + 1 &&
      !node.closest('[title]')
    ) {
      issues.push({ type: 'truncated-without-title', detail: label(node) });
    }
  });

  // Controls that cover one another.
  const boxes = [
    ...doc.querySelectorAll('#root button, #root input, #root select, #root textarea, #root a'),
  ]
    .filter(visible)
    .filter((n) => !n.closest('.toasts'))
    .map((node) => ({ node, box: node.getBoundingClientRect() }));
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i];
      const b = boxes[j];
      if (a.node.contains(b.node) || b.node.contains(a.node)) continue;
      const x = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
      const y = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
      if (x > 4 && y > 4) {
        // Controls on different layers or in different scrolling panes may share coordinates.
        const layer = (n) => n.closest('.menu__list, .dialog, .topbar, .sidebar');
        const pane = (n) => {
          for (let p = n.parentElement; p && p !== doc.body; p = p.parentElement) {
            if (/(auto|scroll)/.test(globalThis.getComputedStyle(p).overflowY)) return p;
          }
          return null;
        };
        if (layer(a.node) !== layer(b.node) || pane(a.node) !== pane(b.node)) continue;
        // A control placed inside its own input is intended.
        const affix = a.node.closest('.money-input, .input-affix');
        if (affix && affix.contains(b.node)) continue;
        issues.push({
          type: 'overlapping-controls',
          detail: `${label(a.node)} / ${label(b.node)}`,
        });
      }
    }
  }

  // Text cut off vertically by a box that cannot scroll.
  doc.querySelectorAll('#root *').forEach((node) => {
    if (!visible(node) || node.closest('svg')) return;
    const style = globalThis.getComputedStyle(node);
    if (
      style.overflowY === 'hidden' &&
      node.scrollHeight > node.clientHeight + 2 &&
      node.textContent.trim() &&
      !node.matches('.table, .app__column, .nav__item, .distribution__bar')
    )
      issues.push({ type: 'clipped-vertically', detail: label(node) });
  });

  // Touch screens: the documented minimum is 44px (responsive-layouts/README.md).
  if (touch) {
    if (!globalThis.matchMedia('(pointer: coarse)').matches)
      issues.push({ type: 'touch-not-emulated', detail: '' });
    doc
      .querySelectorAll(
        '#root :is(.button, .icon-button, .input, .chip, .tabs__tab, .nav__item, [role="menuitem"], .user-trigger, .account-option, .check)',
      )
      .forEach((node) => {
        if (!visible(node) || node.matches('textarea, input[type="checkbox"], input[type="radio"]'))
          return;
        const box = node.getBoundingClientRect();
        if (box.height < 43.5 || box.width < 43.5)
          issues.push({
            type: 'touch-target',
            detail: `${label(node)} ${Math.round(box.width)}x${Math.round(box.height)}`,
          });
      });
  }

  // Wide tables that need sideways scrolling inside their own region.
  doc.querySelectorAll('.table__scroll, .diff').forEach((node) => {
    if (visible(node) && node.scrollWidth > node.clientWidth + 1)
      issues.push({ type: 'table-scrolls', detail: `${node.scrollWidth - node.clientWidth}px` });
  });

  const controls = doc.querySelectorAll(
    'a[href], button, input, select, textarea, summary, [role="menuitem"]',
  );
  controls.forEach((node) => {
    if (!visible(node)) return;
    let box = node.getBoundingClientRect();
    if (node.matches('input[type="checkbox"], input[type="radio"]')) {
      const wrapper = node.closest('label') || node.parentElement;
      box = wrapper.getBoundingClientRect();
    }
    if (box.width < 23.5 || box.height < 23.5) {
      // Inline links inside running text are exempt from target size (WCAG 2.5.8).
      if (!(node.tagName === 'A' && node.closest('p')))
        issues.push({
          type: 'small-target',
          detail: `${label(node)} ${Math.round(box.width)}x${Math.round(box.height)}`,
        });
    }
    const name =
      node.getAttribute('aria-label') ||
      node.getAttribute('aria-labelledby') ||
      node.textContent.trim() ||
      node.labels?.[0]?.textContent.trim() ||
      node.getAttribute('title') ||
      '';
    if (!name) issues.push({ type: 'unnamed-control', detail: label(node) });
  });

  const ids = [...doc.querySelectorAll('[id]')].map((n) => n.id);
  [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))].forEach((id) =>
    issues.push({ type: 'duplicate-id', detail: id }),
  );
  const headings = [...doc.querySelectorAll('#app-root h1')].filter((n) => !n.closest('[hidden]'));
  if (headings.length !== 1) issues.push({ type: 'h1-count', detail: String(headings.length) });

  const dialog = doc.querySelector('.dialog');
  if (dialog) {
    const box = dialog.getBoundingClientRect();
    if (box.left < -1 || box.top < -1 || box.right > view.width + 1 || box.bottom > view.height + 1)
      issues.push({
        type: 'dialog-outside',
        detail: `${Math.round(box.width)}x${Math.round(box.height)}`,
      });
    const scrollsWhole = /(auto|scroll)/.test(globalThis.getComputedStyle(dialog).overflowY);
    const footer = dialog.querySelector('.dialog__footer');
    if (footer && !scrollsWhole && footer.getBoundingClientRect().bottom > view.height + 1)
      issues.push({ type: 'dialog-footer-hidden', detail: '' });
    const body = dialog.querySelector('.dialog__body');
    if (body && !scrollsWhole && body.clientHeight < 80 && body.scrollHeight > body.clientHeight)
      issues.push({ type: 'dialog-body-cramped', detail: `${body.clientHeight}px` });
  }
  return issues;
};

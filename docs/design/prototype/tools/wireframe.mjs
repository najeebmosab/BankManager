// Renders a screen's hand-authored block blueprint (SCREEN_CONTRACT.md) to a low-fidelity SVG.
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );
const rect = (x, y, w, h, fill = '#fff', stroke = '#9aa0ab', r = 6) =>
  `<rect x="${x}" y="${y}" width="${Math.max(0, w)}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}"/>`;
const text = (x, y, value, size = 13, extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="#222" ${extra}>${esc(value)}</text>`;
const fit = (value, width, size = 13) => {
  const limit = Math.max(3, Math.floor(width / (size * 0.56)));
  const s = String(value ?? '');
  return s.length > limit ? s.slice(0, limit - 1) + '…' : s;
};
const bar = (x, y, w) =>
  `<rect x="${x}" y="${y}" width="${Math.max(0, w)}" height="8" rx="4" fill="#c9cdd5"/>`;
const button = (x, y, label, primary) => {
  const w = Math.max(72, String(label).length * 8 + 24);
  return {
    w,
    svg:
      rect(x, y, w, 34, primary ? '#555b66' : '#fff', '#555b66') +
      `<text x="${x + w / 2}" y="${y + 22}" font-size="13" text-anchor="middle" fill="${primary ? '#fff' : '#222'}">${esc(label)}</text>`,
  };
};
const buttons = (right, y, left, labels, primaryLast = true) => {
  let out = '';
  let x = right;
  let row = y;
  const ordered = primaryLast ? [...labels].reverse() : labels;
  ordered.forEach((label, i) => {
    const w = button(0, 0, label).w;
    if (x - w < left) {
      x = right;
      row += 42;
    }
    x -= w;
    out += button(x, row, label, primaryLast ? i === 0 : false).svg;
    x -= 8;
  });
  return { svg: out, height: labels.length ? row - y + 34 : 0 };
};

/* The tab a screen shows, where it is not the first one. */
const activeTab = {
  'ACC-03': 1,
  'CUS-03': 1,
  'CUS-04': 2,
  'CUS-05': 3,
  'ROL-03': 1,
  'RPT-02': 1,
  'RPT-03': 2,
  'RPT-04': 3,
};

/** Draws blocks inside a column; returns {svg, height}. */
function column(blocks, x, y, width, tab = 0) {
  let svg = '';
  let top = y;
  const gap = 14;
  for (const [type, a, b, c, d] of blocks) {
    let height;
    if (type === 'header') {
      svg += text(x, top + 24, fit(a, width, 22), 22, 'font-weight="700"');
      const narrow = width < 600;
      const actions = buttons(x + width, narrow && b?.length ? top + 40 : top, x, b || []);
      svg += actions.svg;
      height = narrow && b?.length ? 40 + actions.height : Math.max(34, actions.height);
    } else if (type === 'filters') {
      let cx = x;
      let row = top;
      (a || []).forEach((label, i) => {
        const w = Math.min(width, i === 0 ? Math.min(280, width) : 130);
        if (cx + w > x + width) {
          cx = x;
          row += 44;
        }
        svg += rect(cx, row, w, 34) + text(cx + 10, row + 22, fit(label, w - 16));
        cx += w + 10;
      });
      height = row - top + 34;
    } else if (type === 'table') {
      const cols = a || [];
      const rows = Math.min(b || 6, 12);
      height = 36 + rows * 34;
      svg += rect(x, top, width, height) + rect(x, top, width, 36, '#eceef2');
      const cw = width / Math.max(1, cols.length);
      cols.forEach(
        (label, i) =>
          (svg += text(
            x + i * cw + 10,
            top + 23,
            fit(label, cw - 12, 12),
            12,
            'font-weight="700"',
          )),
      );
      for (let r = 0; r < rows; r += 1) {
        const ry = top + 36 + r * 34;
        svg += `<line x1="${x}" x2="${x + width}" y1="${ry}" y2="${ry}" stroke="#dde0e6"/>`;
        cols.forEach(
          (_, i) =>
            (svg += bar(x + i * cw + 10, ry + 13, (cw - 24) * (0.5 + ((r + i) % 3) * 0.18))),
        );
      }
    } else if (type === 'cards') {
      for (let i = 0; i < (a || 3); i += 1) {
        const cy = top + i * 94;
        svg +=
          rect(x, cy, width, 84) +
          bar(x + 12, cy + 14, width * 0.5) +
          bar(x + 12, cy + 36, width * 0.3) +
          bar(x + width * 0.55, cy + 36, width * 0.3) +
          bar(x + 12, cy + 58, width * 0.25) +
          bar(x + width * 0.55, cy + 58, width * 0.25);
      }
      height = (a || 3) * 94 - 10;
    } else if (type === 'stats') {
      const labels = a || [];
      const per = Math.max(1, Math.min(labels.length, Math.floor(width / 170)));
      const w = (width - (per - 1) * 10) / per;
      labels.forEach((label, i) => {
        const cx = x + (i % per) * (w + 10);
        const cy = top + Math.floor(i / per) * 90;
        svg +=
          rect(cx, cy, w, 80) +
          text(cx + 12, cy + 22, fit(label, w - 20, 12), 12) +
          `<rect x="${cx + 12}" y="${cy + 38}" width="${w * 0.6}" height="18" rx="4" fill="#aeb3bd"/>`;
      });
      height = Math.ceil(labels.length / per) * 90 - 10;
    } else if (type === 'chart') {
      height = 220;
      svg +=
        rect(x, top, width, height) +
        text(x + 12, top + 24, fit(a, width - 20), 13, 'font-weight="700"');
      const n = Math.max(5, Math.floor((width - 40) / 34));
      for (let i = 0; i < n; i += 1) {
        const h = 40 + ((i * 53) % 110);
        svg += `<rect x="${x + 20 + i * ((width - 40) / n)}" y="${top + height - 20 - h}" width="${Math.max(4, (width - 40) / n - 8)}" height="${h}" fill="#c9cdd5"/>`;
      }
    } else if (type === 'panel') {
      const rows = b || [];
      height = 40 + rows.length * 30 + 8;
      svg +=
        rect(x, top, width, height) +
        text(x + 12, top + 25, fit(a, width - 20), 14, 'font-weight="700"');
      rows.forEach((label, i) => {
        const ry = top + 56 + i * 30;
        svg +=
          text(x + 12, ry, fit(label, width * 0.45, 12), 12) +
          bar(x + width * 0.55, ry - 8, width * 0.35);
      });
    } else if (type === 'columns') {
      const left = column(a || [], x, top, (width - 14) * 0.66);
      const right = column(b || [], x + (width - 14) * 0.66 + 14, top, (width - 14) * 0.34);
      svg += left.svg + right.svg;
      height = Math.max(left.height, right.height);
    } else if (type === 'tabs') {
      let cx = x;
      let row = top;
      (a || []).forEach((label, i) => {
        const w = Math.min(width, String(label).length * 8 + 24);
        if (cx + w > x + width) {
          cx = x;
          row += 36;
        }
        svg +=
          text(cx + 12, row + 18, label, 13, i === tab ? 'font-weight="700"' : '') +
          (i === tab
            ? `<rect x="${cx}" y="${row + 28}" width="${w}" height="3" fill="#333"/>`
            : '');
        cx += w + 4;
      });
      height = row - top + 32;
      svg += `<line x1="${x}" x2="${x + width}" y1="${row + 31}" y2="${row + 31}" stroke="#c9cdd5"/>`;
    } else if (type === 'form') {
      const fields = a || [];
      fields.forEach((label, i) => {
        const fy = top + i * 62;
        svg +=
          text(x, fy + 14, fit(label, width, 12), 12, 'font-weight="700"') +
          rect(x, fy + 20, width, 34);
      });
      const actions = buttons(x + width, top + fields.length * 62 + 6, x, b || []);
      svg += actions.svg;
      height = fields.length * 62 + (actions.height ? actions.height + 6 : 0);
    } else if (type === 'alert') {
      height = 44;
      svg +=
        rect(x, top, width, height, '#eceef2', '#555b66') +
        text(x + 14, top + 27, '! ' + fit(a, width - 40), 13);
    } else if (type === 'state') {
      height = 200;
      svg +=
        rect(x, top, width, height, '#fff', '#c9cdd5') +
        `<circle cx="${x + width / 2}" cy="${top + 55}" r="26" fill="#dde0e6"/>` +
        text(
          x + width / 2,
          top + 110,
          fit(a, width - 20, 15),
          15,
          'text-anchor="middle" font-weight="700"',
        ) +
        bar(x + width * 0.25, top + 124, width * 0.5);
      let cx = x + width / 2 - (b || []).reduce((n, l) => n + button(0, 0, l).w + 8, -8) / 2;
      (b || []).forEach((label, i) => {
        const made = button(cx, top + 148, label, i === 0);
        svg += made.svg;
        cx += made.w + 8;
      });
    } else if (type === 'text') {
      height = 20;
      svg += text(x, top + 14, fit(a, width), 13);
    } else if (type === 'steps') {
      const w = width / (a || []).length;
      (a || []).forEach(
        (label, i) =>
          (svg +=
            `<circle cx="${x + i * w + 11}" cy="${top + 12}" r="11" fill="${i === 0 ? '#555b66' : '#fff'}" stroke="#555b66"/>` +
            text(x + i * w + 28, top + 16, fit(label, w - 32, 12), 12)),
      );
      height = 24;
    } else if (type === 'auth') {
      const w = Math.min(400, width);
      const cx = x + (width - w) / 2;
      const inner = column(b || [], cx + 24, top + 60, w - 48);
      height = inner.height + 84;
      svg +=
        rect(cx, top, w, height, '#fff', '#9aa0ab', 10) +
        text(cx + 24, top + 36, fit(a, w - 40, 18), 18, 'font-weight="700"') +
        inner.svg;
    } else if (type === 'dialog') {
      throw new Error('A dialog block must be the only top-level block');
    } else {
      throw new Error(`Unknown wireframe block: ${type} ${c ?? ''}${d ?? ''}`);
    }
    top += height + gap;
  }
  return { svg, height: Math.max(0, top - y - gap) };
}

export function renderWireframe(screen, variant) {
  const blocks = screen.wire[variant];
  const mobile = variant === 'mobile';
  const width = mobile ? 390 : 1280;
  const minimum = mobile ? 780 : 800;
  const dialog = blocks.find((b) => b[0] === 'dialog');
  const chrome = !['auth', 'bare'].includes(screen.layout) && !blocks.some((b) => b[0] === 'auth');
  const sidebar = chrome && !mobile ? 220 : 0;
  const pad = mobile ? 16 : 28;
  let body = '';
  let height;
  if (dialog) {
    const [, size, title, inner, actions] = dialog;
    const w = mobile ? width : { sm: 400, md: 560, lg: 800 }[size];
    const x = (width - w) / 2;
    const content = column(inner, x + 20, 0, w - 40);
    const footer = buttons(x + w - 20, 0, x + 20, actions || []);
    const total = 58 + content.height + 24 + footer.height + 18;
    height = Math.max(minimum, total + 80);
    const y = mobile ? height - total : Math.max(40, (height - total) / 2);
    const placed = column(inner, x + 20, y + 58, w - 40);
    const placedFooter = buttons(x + w - 20, y + total - footer.height - 14, x + 20, actions || []);
    body = `<rect width="${width}" height="${height}" fill="#8b909a"/>${rect(x, y, w, total, '#fff', '#333', 10)}${text(x + 20, y + 34, fit(title, w - 60, 18), 18, 'font-weight="700"')}${text(x + w - 30, y + 34, '×', 20)}${placed.svg}<line x1="${x}" x2="${x + w}" y1="${y + total - footer.height - 28}" y2="${y + total - footer.height - 28}" stroke="#c9cdd5"/>${placedFooter.svg}`;
  } else {
    const content = column(
      blocks,
      sidebar + pad,
      chrome ? 76 : 40,
      width - sidebar - pad * 2,
      activeTab[screen.id],
    );
    height = Math.max(minimum, content.height + (chrome ? 100 : 80));
    if (chrome) {
      if (sidebar) {
        body +=
          rect(0, 0, sidebar, height, '#4a505b', '#4a505b', 0) +
          text(20, 38, 'BankManager', 15, 'font-weight="700" style="fill:#fff"');
        [
          'Overview',
          'Customers',
          'Accounts',
          'Transactions',
          'Employees',
          'Roles',
          'Reports',
          'Audit Logs',
          'Settings',
        ].forEach(
          (item, i) =>
            (body += `<text x="20" y="${90 + i * 36}" font-size="13" fill="#fff">${item}</text>`),
        );
      }
      body +=
        rect(sidebar, 0, width - sidebar, 56, '#fff', '#c9cdd5', 0) +
        (mobile
          ? text(16, 35, '☰  BankManager', 14)
          : text(sidebar + pad, 35, 'Breadcrumbs', 12)) +
        `<circle cx="${width - 30}" cy="28" r="14" fill="#c9cdd5"/>`;
    }
    body += content.svg;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="system-ui, sans-serif" role="img">
<title>${esc(`${screen.id} ${screen.name} — ${variant} wireframe`)}</title>
<rect width="${width}" height="${height}" fill="#f4f5f7"/>
${body}
</svg>
`;
}

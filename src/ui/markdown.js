// Tiny Markdown-to-HTML converter for the subset CREDITS.md uses: # headings, paragraphs, "- " lists
// (with indented continuation lines), pipe tables, `inline code`, [text](url) links and bare URLs.
// All text is HTML-escaped before any markup is added. Not a general Markdown parser.

const escapeHtml = (text) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Short, readable label for a URL: host plus, for long paths, the last segment.
function urlLabel(url) {
  try {
    const { host, pathname } = new URL(url);
    const path = pathname.replace(/\/$/, '');
    if (path.length <= 24) return host + path;
    const parts = path.split('/').filter(Boolean);
    return `${host}/…/${parts.slice(-2).join('/')}`;
  } catch { return url; }
}

const link = (url, label) => `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">${escapeHtml(label)}</a>`;

function inline(text) {
  // Split on code spans first so URLs inside code stay literal.
  return text.split(/(`[^`]+`)/).map((part) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 1) return `<code>${escapeHtml(part.slice(1, -1))}</code>`;
    let html = '';
    let last = 0;
    const pattern = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|(https?:\/\/[^\s<>()|]+[^\s<>()|.,;:])/g;
    for (const match of part.matchAll(pattern)) {
      html += escapeHtml(part.slice(last, match.index));
      html += match[1] ? link(match[2], match[1]) : link(match[3], urlLabel(match[3]));
      last = match.index + match[0].length;
    }
    return html + escapeHtml(part.slice(last));
  }).join('');
}

const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());

export function markdownToHtml(source) {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      const level = Math.min(6, heading[1].length + 1); // the panel's own title is the h2-level header
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      i++;
      continue;
    }
    if (line.trim().startsWith('|') && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1] ?? '')) {
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(cells(lines[i++]));
      const stacked = head.length > 3 ? ' class="stacked"' : ''; // wide tables become cards (see ui.css)
      out.push(`<table${stacked}><thead><tr>${head.map((h) => `<th scope="col">${inline(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell, c) => `<td data-label="${escapeHtml(head[c] ?? '')}"><span>${inline(cell)}</span></td>`).join('')}</tr>`).join('')}</tbody></table>`);
      continue;
    }
    if (/^\s*-\s+/.test(line)) {
      const items = [];
      while (i < lines.length && lines[i].trim()) {
        if (/^\s*-\s+/.test(lines[i])) items.push(lines[i].replace(/^\s*-\s+/, ''));
        else items[items.length - 1] += ` ${lines[i].trim()}`;
        i++;
      }
      out.push(`<ul>${items.map((item) => `<li>${inline(item)}</li>`).join('')}</ul>`);
      continue;
    }
    const paragraph = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\s*-\s|\s*\|)/.test(lines[i])) paragraph.push(lines[i++].trim());
    if (!paragraph.length) paragraph.push(lines[i++].trim()); // e.g. a stray "|" line: keep it as text
    out.push(`<p>${inline(paragraph.join(' '))}</p>`);
  }
  return out.join('\n');
}

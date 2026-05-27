#!/usr/bin/env node
/**
 * render-draft.js — Render a markdown draft file as a clean HTML preview.
 *
 * Usage:
 *   node scripts/render-draft.js outreach/drafts/contrarian-ventures-email-2026-05-06.md
 *   node scripts/render-draft.js reports/contrarian-ventures-thesis.md
 *
 * Opens the rendered HTML in the default browser.
 * Output file written to /tmp/pitch-ops-preview.html (reused each run).
 */

const fs   = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');

// --- Args ---
const args = process.argv.slice(2);
const noOpen  = args.includes('--no-open');
const outIdx  = args.indexOf('--out');
const customOut = outIdx !== -1 ? args[outIdx + 1] : null;
const relPath = args.find(a => !a.startsWith('--') && a !== (customOut));

if (!relPath) {
  console.error('Usage: node scripts/render-draft.js <path-to-markdown-file> [--out <html-path>] [--no-open]');
  process.exit(1);
}
const absPath = path.isAbsolute(relPath) ? relPath : path.join(ROOT, relPath);
if (!fs.existsSync(absPath)) {
  console.error(`File not found: ${absPath}`);
  process.exit(1);
}

const raw = fs.readFileSync(absPath, 'utf8');
const filename = path.basename(absPath);

// --- Minimal markdown → HTML ---
function mdToHtml(md) {
  // Escape HTML entities first
  function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // Split into blocks (paragraph-level)
  const lines = md.split('\n');
  const out = [];
  let inList = false;
  let inMeta = false; // metadata footer block (Status:, Word Count:, etc.)
  let inHtmlComment = false;

  function closeList() {
    if (inList) { out.push('</ul>'); inList = false; }
  }

  function inlineFormat(text) {
    // HTML comments (metadata tags) — render as pill
    text = text.replace(/<!--(.+?)-->/g, (_, c) =>
      `<span class="meta-tag">${esc(c.trim())}</span>`);
    // Bold+italic
    text = text.replace(/\*\*\*(.+?)\*\*\*/g, (_, t) => `<strong><em>${esc(t)}</em></strong>`);
    // Bold
    text = text.replace(/\*\*(.+?)\*\*/g, (_, t) => `<strong>${esc(t)}</strong>`);
    // Italic
    text = text.replace(/(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g, (_, t) => `<em>${esc(t)}</em>`);
    // Code
    text = text.replace(/`([^`]+)`/g, (_, t) => `<code>${esc(t)}</code>`);
    // Links
    text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) =>
      `<a href="${esc(href)}" target="_blank">${esc(label)}</a>`);
    return text;
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const raw_line = line;

    // HTML comment (single-line metadata tag at bottom)
    if (/^\s*<!--/.test(line)) {
      closeList();
      const commentContent = line.replace(/^\s*<!--\s*/, '').replace(/\s*-->\s*$/, '');
      out.push(`<div class="meta-comment">${esc(commentContent)}</div>`);
      continue;
    }

    // HR
    if (/^---+$/.test(line.trim())) {
      closeList();
      out.push('<hr>');
      continue;
    }

    // Blank line
    if (/^\s*$/.test(line)) {
      closeList();
      continue;
    }

    // Headings
    const h1 = line.match(/^#\s+(.+)/);
    const h2 = line.match(/^##\s+(.+)/);
    const h3 = line.match(/^###\s+(.+)/);
    if (h1) { closeList(); out.push(`<h1>${inlineFormat(h1[1])}</h1>`); continue; }
    if (h2) { closeList(); out.push(`<h2>${inlineFormat(h2[1])}</h2>`); continue; }
    if (h3) { closeList(); out.push(`<h3>${inlineFormat(h3[1])}</h3>`); continue; }

    // Table (simple — just render as pre-formatted)
    if (/^\|/.test(line)) {
      closeList();
      // Collect table lines
      const tablelines = [line];
      while (i + 1 < lines.length && /^\|/.test(lines[i + 1])) {
        i++;
        tablelines.push(lines[i]);
      }
      // Parse table
      const rows = tablelines.filter(l => !/^\|[-:| ]+\|$/.test(l.trim()));
      out.push('<table>');
      rows.forEach((r, ri) => {
        const cells = r.split('|').filter((_, ci, arr) => ci > 0 && ci < arr.length - 1);
        const tag = ri === 0 ? 'th' : 'td';
        out.push(`<tr>${cells.map(c => `<${tag}>${inlineFormat(c.trim())}</${tag}>`).join('')}</tr>`);
      });
      out.push('</table>');
      continue;
    }

    // Unordered list
    const li = line.match(/^[-*]\s+(.+)/);
    if (li) {
      if (!inList) { out.push('<ul>'); inList = true; }
      out.push(`<li>${inlineFormat(li[1])}</li>`);
      continue;
    }

    // Numbered list
    const oli = line.match(/^\d+\.\s+(.+)/);
    if (oli) {
      if (!inList) { out.push('<ul>'); inList = true; } // treat as ul for simplicity
      out.push(`<li>${inlineFormat(oli[1])}</li>`);
      continue;
    }

    // Metadata field lines (**Key:** value)
    const metaField = line.match(/^\*\*([^*:]+):\*\*\s*(.*)/);
    if (metaField) {
      closeList();
      out.push(`<p class="meta-field"><span class="meta-key">${esc(metaField[1])}:</span> ${inlineFormat(metaField[2])}</p>`);
      continue;
    }

    // Regular paragraph line — group consecutive non-blank lines
    closeList();
    const paraLines = [line];
    while (i + 1 < lines.length && !/^\s*$/.test(lines[i + 1]) &&
           !/^#/.test(lines[i + 1]) && !/^[-*]\s/.test(lines[i + 1]) &&
           !/^\d+\./.test(lines[i + 1]) && !/^\|/.test(lines[i + 1]) &&
           !/^---/.test(lines[i + 1]) && !/^<!--/.test(lines[i + 1])) {
      i++;
      paraLines.push(lines[i]);
    }
    out.push(`<p>${paraLines.map(inlineFormat).join('<br>')}</p>`);
  }
  closeList();
  return out.join('\n');
}

// --- Determine file type for label ---
function fileTypeLabel(name) {
  if (name.includes('-email')) return 'Email Draft';
  if (name.includes('-thesis')) return 'Thesis Report';
  if (name.includes('-scorecard')) return 'Scorecard';
  if (name.includes('one-pager')) return 'One-Pager';
  return 'Document';
}

const typeLabel = fileTypeLabel(filename);
const bodyHtml = mdToHtml(raw);

// --- HTML output ---
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${filename} — pitch-ops preview</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  body {
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    background: #0f172a;
    color: #e2e8f0;
    line-height: 1.7;
    font-size: 15px;
    padding: 2rem 1rem;
  }

  .topbar {
    max-width: 740px;
    margin: 0 auto 1.5rem;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding-bottom: 1rem;
    border-bottom: 1px solid #1e293b;
  }
  .topbar .logo {
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    background: linear-gradient(135deg, #22c55e, #3b82f6);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
  }
  .topbar .divider { color: #334155; }
  .topbar .type-label {
    font-size: 0.7rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #64748b;
    padding: 0.2rem 0.5rem;
    background: #1e293b;
    border-radius: 4px;
  }
  .topbar .filename {
    font-size: 0.8rem;
    color: #64748b;
    font-family: 'SF Mono', 'Fira Code', monospace;
    margin-left: auto;
  }

  .card {
    max-width: 740px;
    margin: 0 auto;
    background: #1e293b;
    border-radius: 12px;
    padding: 2.5rem 3rem;
    box-shadow: 0 4px 24px rgba(0,0,0,0.4);
  }

  h1 {
    font-size: 1.4rem;
    font-weight: 700;
    color: #f1f5f9;
    margin-bottom: 1.25rem;
    padding-bottom: 0.75rem;
    border-bottom: 1px solid #334155;
  }
  h2 {
    font-weight: 600;
    color: #94a3b8;
    margin: 1.75rem 0 0.6rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    font-size: 0.75rem;
  }
  h3 {
    font-size: 0.95rem;
    font-weight: 600;
    color: #cbd5e1;
    margin: 1.25rem 0 0.4rem;
  }

  p {
    color: #cbd5e1;
    margin: 0.6rem 0;
  }

  strong { color: #f1f5f9; font-weight: 600; }
  em { color: #93c5fd; font-style: italic; }

  ul {
    margin: 0.5rem 0 0.75rem 0;
    padding-left: 1.5rem;
  }
  li {
    color: #cbd5e1;
    margin-bottom: 0.3rem;
    padding-left: 0.25rem;
  }
  li::marker { color: #22c55e; }

  hr {
    border: none;
    border-top: 1px solid #334155;
    margin: 1.5rem 0;
  }

  code {
    font-family: 'SF Mono', 'Fira Code', monospace;
    font-size: 0.85em;
    background: #0f172a;
    color: #34d399;
    padding: 0.15em 0.4em;
    border-radius: 4px;
  }

  a { color: #60a5fa; text-decoration: none; }
  a:hover { text-decoration: underline; }

  table {
    width: 100%;
    border-collapse: collapse;
    margin: 0.75rem 0;
    font-size: 0.85rem;
  }
  th, td {
    text-align: left;
    padding: 0.5rem 0.75rem;
    border-bottom: 1px solid #334155;
  }
  th {
    color: #64748b;
    font-weight: 600;
    font-size: 0.7rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    background: #0f172a;
  }
  td { color: #cbd5e1; }
  tr:last-child td { border-bottom: none; }

  .meta-field { font-size: 0.88rem; color: #94a3b8; }
  .meta-key { color: #64748b; font-weight: 600; }

  .meta-comment {
    margin-top: 1rem;
    padding: 0.6rem 0.9rem;
    background: #0f172a;
    border-radius: 6px;
    border-left: 3px solid #334155;
    font-size: 0.78rem;
    font-family: 'SF Mono', 'Fira Code', monospace;
    color: #94a3b8;
  }

  .meta-tag {
    display: inline-block;
    padding: 0.1em 0.5em;
    background: #0f172a;
    border-radius: 4px;
    font-size: 0.78em;
    font-family: 'SF Mono', 'Fira Code', monospace;
    color: #475569;
  }

  /* Email-specific: highlight subject line */
  p:has(strong:first-child) .meta-key { color: #94a3b8; }
</style>
</head>
<body>
<div class="topbar">
  <span class="logo">pitch-ops</span>
  <span class="divider">›</span>
  <span class="type-label">${typeLabel}</span>
  <span class="filename">${filename}</span>
</div>
<div class="card">
${bodyHtml}
</div>
</body>
</html>`;

// --- Write and open ---
const outFile = customOut || path.join('/tmp', 'pitch-ops-preview.html');
if (customOut) fs.mkdirSync(path.dirname(customOut), { recursive: true });
fs.writeFileSync(outFile, html, 'utf8');

if (!noOpen) {
  // Open in default browser (macOS: open, Linux: xdg-open, Windows: start)
  const opener = process.platform === 'darwin' ? 'open'
    : process.platform === 'win32' ? 'start'
    : 'xdg-open';
  try {
    execSync(`${opener} "${outFile}"`, { stdio: 'ignore' });
    console.log(`Rendered: ${outFile}`);
    console.log(`Source:   ${absPath}`);
  } catch (_) {
    console.log(`Rendered to: ${outFile}`);
    console.log('Open the file manually in your browser.');
  }
}

// Export for programmatic use
module.exports = { mdToHtml, fileTypeLabel };

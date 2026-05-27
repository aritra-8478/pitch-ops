#!/usr/bin/env node
/**
 * dashboard.js — Pipeline Dashboard Generator
 * Reads investors.yml, ranking TSV, outreach drafts/PDFs
 * Generates a single dashboard.html with full pipeline visibility
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'dashboard.html');

// --- Data Readers ---

function readInvestorsYml() {
  const raw = fs.readFileSync(path.join(ROOT, 'investors.yml'), 'utf8');
  const investors = [];
  let current = null;

  for (const line of raw.split('\n')) {
    if (line.trim().startsWith('- id:')) {
      if (current) investors.push(current);
      current = { id: line.trim().replace('- id:', '').trim() };
    } else if (current && line.includes(':')) {
      const match = line.match(/^\s+(\w+):\s*(.+)/);
      if (match) {
        const [, key, val] = match;
        current[key] = val.replace(/^["']|["']$/g, '');
      }
    }
  }
  if (current) investors.push(current);
  return investors;
}

function readRankingTsv() {
  const files = fs.readdirSync(path.join(ROOT, 'reports'))
    .filter(f => f.startsWith('investor-ranking') && f.endsWith('.tsv'))
    .sort()
    .reverse();

  if (!files.length) return {};

  const raw = fs.readFileSync(path.join(ROOT, 'reports', files[0]), 'utf8');
  const lines = raw.trim().split('\n');
  const rankings = {};

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split('\t');
    const id = cols[1];
    rankings[id] = {
      rank: parseInt(cols[0]),
      firm: cols[2],
      score: parseInt(cols[3]),
      grade: cols[4],
      thesis: parseInt(cols[5]),
      stage: parseInt(cols[6]),
      geo: parseInt(cols[7]),
      check: parseInt(cols[8]),
      portfolio: parseInt(cols[9]),
      impact: parseInt(cols[10]),
      network: parseInt(cols[11])
    };
  }
  return rankings;
}

// Returns Map<id, {filename, content}> — latest email per investor
function readEmailDrafts() {
  const dir = path.join(ROOT, 'outreach', 'drafts');
  if (!fs.existsSync(dir)) return new Map();

  const map = new Map();
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.md') && f !== '.gitkeep')) {
    const id = f.replace(/-email.*\.md$/, '');
    const existing = map.get(id);
    // Keep the lexicographically latest file (dated files sort correctly)
    if (!existing || f > existing.filename) {
      const content = fs.readFileSync(path.join(dir, f), 'utf8');
      map.set(id, { filename: f, content });
    }
  }
  return map;
}

function readOnePagers() {
  const dir = path.join(ROOT, 'outreach', 'one-pagers');
  if (!fs.existsSync(dir)) return new Set();
  return new Set(
    fs.readdirSync(dir)
      .filter(f => f.endsWith('.pdf'))
      .map(f => f.replace(/-exec-summary\.pdf$/, ''))
  );
}

function readThesisReports() {
  const dir = path.join(ROOT, 'reports');
  if (!fs.existsSync(dir)) return new Set();
  return new Set(
    fs.readdirSync(dir)
      .filter(f => f.endsWith('-thesis.md'))
      .map(f => f.replace(/-thesis\.md$/, ''))
  );
}

function readConflicts() {
  const cacheDir = path.join(ROOT, 'cache');
  const conflicts = new Map();
  if (!fs.existsSync(cacheDir)) return conflicts;
  for (const f of fs.readdirSync(cacheDir).filter(f => f.endsWith('.json'))) {
    try {
      const data = JSON.parse(fs.readFileSync(path.join(cacheDir, f), 'utf8'));
      if (data.portfolio_conflict) {
        conflicts.set(data.id || f.replace('.json', ''), {
          hasConflict: true,
          companies: data.conflict_companies || []
        });
      }
    } catch (_) {}
  }
  return conflicts;
}

function readOutcomes() {
  const f = path.join(ROOT, 'pipeline', 'outcomes.json');
  if (!fs.existsSync(f)) return {};
  try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return {}; }
}

// Returns { qualityScores: Map<id, number>, rejectionReasons: Map<id, string> } from cache files
function readCacheData() {
  const cacheDir = path.join(ROOT, 'cache');
  const qualityScores = new Map();
  const rejectionReasons = new Map();
  if (!fs.existsSync(cacheDir)) return { qualityScores, rejectionReasons };
  for (const f of fs.readdirSync(cacheDir).filter(f => f.endsWith('.json'))) {
    try {
      const data = JSON.parse(fs.readFileSync(path.join(cacheDir, f), 'utf8'));
      const id = data.id || f.replace('.json', '');
      if (typeof data.data_quality_score === 'number') qualityScores.set(id, data.data_quality_score);
      if (data.rejection_reason) rejectionReasons.set(id, data.rejection_reason);
    } catch (_) {}
  }
  return { qualityScores, rejectionReasons };
}

// Keep old name as alias so no other call sites break
function readQualityScores() { return readCacheData().qualityScores; }

// --- HTML Generator ---

function gradeColor(grade) {
  switch (grade) {
    case 'A': return { bg: '#dcfce7', text: '#166534', badge: '#22c55e' };
    case 'B': return { bg: '#dbeafe', text: '#1e40af', badge: '#3b82f6' };
    case 'C': return { bg: '#fef9c3', text: '#854d0e', badge: '#eab308' };
    case 'D': return { bg: '#fee2e2', text: '#991b1b', badge: '#ef4444' };
    default:  return { bg: '#f3f4f6', text: '#374151', badge: '#6b7280' };
  }
}

function reviewBadge(status) {
  const map = { draft: '✉ draft', reviewed: '👁 reviewed', approved: '✓ approved', sent: '→ sent' };
  return map[status] || '✓';
}

function statusIcon(has) { return has ? '&#10003;' : '&#8212;'; }
function statusClass(has) { return has ? 'status-yes' : 'status-no'; }

function readStartupName() {
  const profilePath = path.join(ROOT, 'config', 'profile.yml');
  if (!fs.existsSync(profilePath)) return 'Startup';
  const yml = fs.readFileSync(profilePath, 'utf8');
  const m = yml.match(/^startup:\s*\n(?:[^\n]*\n)*?\s*name:\s*([^\n#]+)/m);
  return m ? m[1].trim() : 'Startup';
}

function qualityDot(score) {
  if (score === null || score === undefined) return '';
  if (score >= 80) return '🟢';
  if (score >= 40) return '🟡';
  return '🔴';
}

function generateHtml(investors, rankings, emails, pdfs, theses, conflicts, outcomes, qualityScores, firmGroups, rejectionReasons) {
  const startupName = readStartupName();
  // Build email content map for clipboard (JSON-safe)
  const emailContents = {};
  for (const [id, { content }] of emails) emailContents[id] = content;

  const CONTACTED_STATUSES = new Set(['outreach_drafted','outreach_sent','replied','meeting_scheduled','term_sheet','closed_won','closed_lost']);

  // Merge data
  const rows = [];
  for (const inv of investors) {
    const rank = rankings[inv.id] || {};
    const conflict = conflicts.get(inv.id);
    const emailData = emails.get(inv.id);
    const dqs = qualityScores.has(inv.id) ? qualityScores.get(inv.id) : null;
    const siblings = (firmGroups && firmGroups.get(inv.id)) || [];
    const hasFirmConflict = siblings.some(sibId => {
      const sib = investors.find(x => x.id === sibId);
      return sib && CONTACTED_STATUSES.has(sib.status || '');
    });
    const grade = rank.grade || inv.fit_grade || '—';
    // Read rejection reason from cache regardless of grade — rendering only shows it for C/D/F
    const rejectionReason = rejectionReasons ? (rejectionReasons.get(inv.id) || null) : null;
    rows.push({
      id: inv.id,
      firm: rank.firm || inv.firm || inv.id,
      score: rank.score || parseInt(inv.fit_score) || 0,
      grade: rank.grade || inv.fit_grade || '—',
      thesis: rank.thesis || 0,
      status: inv.status || 'not_contacted',
      hasEmail: emails.has(inv.id),
      emailFile: emailData ? emailData.filename : null,
      hasPdf: pdfs.has(inv.id),
      hasThesis: theses.has(inv.id),
      rank: rank.rank || 99,
      website: inv.website || '#',
      hasConflict: conflict ? conflict.hasConflict : false,
      conflictCompanies: conflict ? conflict.companies : [],
      reviewStatus: inv.review_status || (emails.has(inv.id) ? 'draft' : null),
      dataQuality: dqs,
      firmSiblings: siblings,
      hasFirmConflict,
      rejectionReason
    });
  }

  rows.sort((a, b) => a.rank - b.rank);

  // Counts
  const total = rows.length;
  const gradeA = rows.filter(r => r.grade === 'A').length;
  const gradeB = rows.filter(r => r.grade === 'B').length;
  const gradeC = rows.filter(r => r.grade === 'C').length;
  const gradeD = rows.filter(r => r.grade === 'D' || r.grade === 'F').length;
  const withEmail = rows.filter(r => r.hasEmail).length;
  const withPdf = rows.filter(r => r.hasPdf).length;
  const withThesis = rows.filter(r => r.hasThesis).length;
  const withConflict = rows.filter(r => r.hasConflict).length;
  const firmConflicts = rows.filter(r => r.hasFirmConflict).length;
  const lowQuality   = rows.filter(r => r.dataQuality !== null && r.dataQuality < 40).length;
  const noQuality    = rows.filter(r => r.dataQuality === null).length;
  const reviewDraft    = rows.filter(r => r.reviewStatus === 'draft').length;
  const reviewReviewed = rows.filter(r => r.reviewStatus === 'reviewed').length;
  const reviewApproved = rows.filter(r => r.reviewStatus === 'approved').length;
  const reviewSent     = rows.filter(r => r.reviewStatus === 'sent').length;

  // Funnel counts from outcomes + investors.yml statuses
  const POSITIVE_OUTCOMES = new Set(['replied','meeting_booked','follow_up_requested','term_sheet']);
  const funnelDrafted   = rows.filter(r => r.status === 'outreach_drafted').length;
  const funnelSent      = rows.filter(r => ['outreach_sent','replied','meeting_scheduled','term_sheet','closed_won','closed_lost'].includes(r.status)).length;
  const funnelReplied   = Object.values(outcomes).filter(o => POSITIVE_OUTCOMES.has(o.status)).length;
  const funnelMeetings  = Object.values(outcomes).filter(o => o.status === 'meeting_booked' || o.status === 'term_sheet').length;
  const funnelTermSheet = Object.values(outcomes).filter(o => o.status === 'term_sheet').length;

  // Action summary stats
  const readyToSend   = reviewApproved;
  const missingPdf    = rows.filter(r => (r.grade === 'A' || r.grade === 'B') && !r.hasPdf).length;
  const noEmail       = rows.filter(r => (r.grade === 'A' || r.grade === 'B') && !r.hasEmail).length;

  // Build table rows
  const tableRows = rows.map(r => {
    const colors = gradeColor(r.grade);
    const conflictTooltip = r.hasConflict
      ? ` title="⚠ PORTFOLIO CONFLICT: ${r.conflictCompanies.join(', ')} competes with ${startupName} — score capped at 50"`
      : '';
    const conflictIcon = r.hasConflict
      ? ` <span class="conflict-icon"${conflictTooltip}>⚠</span>`
      : '';
    const firmConflictIcon = r.hasFirmConflict
      ? ` <span class="firm-conflict-badge" title="Same-firm outreach: ${r.firmSiblings.join(', ')} also at this fund">↗ same fund</span>`
      : (r.firmSiblings.length > 0 ? ` <span class="firm-group-badge" title="Also at this fund: ${r.firmSiblings.join(', ')}">+${r.firmSiblings.length}</span>` : '');
    const rowClass = r.hasConflict ? 'investor-row conflict-row' : (r.hasFirmConflict ? 'investor-row firm-conflict-row' : 'investor-row');
    const dqDot = r.dataQuality !== null ? qualityDot(r.dataQuality) : '';
    const dqTitle = r.dataQuality !== null
      ? ` title="Data quality: ${r.dataQuality}/100${r.dataQuality < 40 ? ' — LOW QUALITY: run /research first' : ''}"` : '';
    const dqCell = r.dataQuality !== null
      ? `<span class="dq-dot"${dqTitle}>${dqDot}</span>`
      : '<span style="color:#334155">—</span>';

    // Action buttons
    const pdfBtn = r.hasPdf
      ? `<a class="action-btn btn-pdf" href="outreach/one-pagers/${r.id}-exec-summary.pdf" target="_blank" onclick="event.stopPropagation()">PDF</a>`
      : '';
    const emailBtn = r.hasEmail
      ? `<a class="action-btn btn-email" href="cache/previews/${r.emailFile}.html" target="_blank" onclick="event.stopPropagation()">Email</a>`
      : '';
    const thesisBtn = r.hasThesis
      ? `<a class="action-btn btn-thesis" href="cache/previews/${r.id}-thesis.md.html" target="_blank" onclick="event.stopPropagation()">Thesis</a>`
      : '';
    const copyBtn = r.hasEmail
      ? `<button class="action-btn btn-copy" id="copy-${r.id}" onclick="event.stopPropagation(); copyEmail('${r.id}', this)">Copy</button>`
      : '';

    return `
      <tr class="${rowClass}" data-grade="${r.grade}" data-status="${r.status}" data-firm="${r.firm.replace(/"/g, '&quot;')}" onclick="window.open('${r.website}', '_blank')">
        <td class="rank-cell">${r.rank}</td>
        <td class="firm-cell">
          <span class="firm-name">${r.firm}</span>${conflictIcon}${firmConflictIcon}
        </td>
        <td class="score-cell">${r.score || '—'}</td>
        <td class="grade-cell">
          ${(r.rejectionReason && ['C','D','F'].includes(r.grade))
            ? `<span class="grade-badge grade-badge-filtered" style="background:${colors.badge}" title="Filtered: ${r.rejectionReason.replace(/"/g, '&quot;')}">${r.grade}</span>`
            : `<span class="grade-badge" style="background:${colors.badge}">${r.grade}</span>`
          }
        </td>
        <td class="thesis-cell hide-mobile">${r.thesis || '—'}</td>
        <td class="${statusClass(r.hasThesis)} hide-mobile">${statusIcon(r.hasThesis)}</td>
        <td class="email-cell ${r.reviewStatus ? 'review-' + r.reviewStatus : (r.hasEmail ? 'review-draft' : 'status-no')}">${r.hasEmail ? reviewBadge(r.reviewStatus) : '&#8212;'}</td>
        <td class="${statusClass(r.hasPdf)} hide-mobile">${statusIcon(r.hasPdf)}</td>
        <td class="status-cell hide-mobile"><span class="status-tag status-${r.status.replace(/_/g, '-')}">${r.status.replace(/_/g, ' ')}</span></td>
        <td class="dq-cell hide-mobile">${dqCell}</td>
        <td class="actions-cell" onclick="event.stopPropagation()">${pdfBtn}${emailBtn}${thesisBtn}${copyBtn}</td>
      </tr>`;
  }).join('\n');

  const now = new Date().toISOString().slice(0, 16).replace('T', ' ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${startupName} — Investor Pipeline Dashboard</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: #0f172a;
      color: #e2e8f0;
      min-height: 100vh;
      padding: 2rem;
    }

    /* Header */
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 2rem;
      padding-bottom: 1.5rem;
      border-bottom: 1px solid #1e293b;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .header h1 {
      font-size: 1.75rem;
      font-weight: 700;
      background: linear-gradient(135deg, #22c55e, #3b82f6);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    .header .timestamp { font-size: 0.8rem; color: #64748b; }

    /* Summary grid */
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
      gap: 1rem;
      margin-bottom: 1.5rem;
    }
    .summary-card {
      background: #1e293b;
      border-radius: 12px;
      padding: 1.25rem;
      text-align: center;
      border: 1px solid #334155;
      transition: transform 0.15s;
    }
    .summary-card:hover { transform: translateY(-2px); }
    .summary-card .number { font-size: 2rem; font-weight: 800; margin-bottom: 0.25rem; }
    .summary-card .label { font-size: 0.7rem; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.05em; }
    .card-total .number    { color: #e2e8f0; }
    .card-a .number        { color: #22c55e; }
    .card-b .number        { color: #3b82f6; }
    .card-c .number        { color: #eab308; }
    .card-d .number        { color: #ef4444; }
    .card-email .number    { color: #a78bfa; }
    .card-pdf .number      { color: #f472b6; }
    .card-thesis .number   { color: #2dd4bf; }
    .card-conflict .number { color: #ef4444; }
    .card-low-quality .number { color: #f97316; }
    .card-r-draft .number    { color: #eab308; }
    .card-r-reviewed .number { color: #3b82f6; }
    .card-r-approved .number { color: #22c55e; }
    .card-r-sent .number     { color: #a78bfa; }

    /* Action summary banners */
    .action-summary {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 1rem;
      margin-bottom: 1.5rem;
    }
    .action-banner {
      border-radius: 10px;
      padding: 1rem 1.25rem;
      display: flex;
      align-items: center;
      gap: 0.75rem;
      font-size: 0.85rem;
      border: 1px solid;
    }
    .action-banner .icon { font-size: 1.25rem; flex-shrink: 0; }
    .action-banner .text strong { display: block; font-weight: 600; margin-bottom: 0.15rem; }
    .action-banner .text span { color: #94a3b8; font-size: 0.78rem; }
    .banner-green  { background: #052e16cc; border-color: #166534; }
    .banner-orange { background: #431407cc; border-color: #9a3412; }
    .banner-red    { background: #450a0acc; border-color: #991b1b; }

    /* Filter bar */
    .filter-bar {
      background: #1e293b;
      border-radius: 10px;
      border: 1px solid #334155;
      padding: 1rem 1.25rem;
      margin-bottom: 1rem;
      display: flex;
      align-items: center;
      gap: 1rem;
      flex-wrap: wrap;
    }
    .filter-group { display: flex; align-items: center; gap: 0.5rem; }
    .filter-label { font-size: 0.7rem; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; white-space: nowrap; }
    .filter-btn {
      padding: 0.3rem 0.75rem;
      border-radius: 999px;
      border: 1px solid #334155;
      background: transparent;
      color: #94a3b8;
      font-size: 0.75rem;
      cursor: pointer;
      transition: all 0.15s;
    }
    .filter-btn:hover { background: #334155; color: #e2e8f0; }
    .filter-btn.active { background: #3b82f6; border-color: #3b82f6; color: #fff; font-weight: 600; }
    .filter-btn.active-a { background: #22c55e; border-color: #22c55e; color: #fff; }
    .filter-btn.active-b { background: #3b82f6; border-color: #3b82f6; color: #fff; }
    .filter-btn.active-c { background: #eab308; border-color: #eab308; color: #000; }
    .search-input {
      padding: 0.3rem 0.75rem;
      border-radius: 8px;
      border: 1px solid #334155;
      background: #0f172a;
      color: #e2e8f0;
      font-size: 0.8rem;
      min-width: 160px;
      outline: none;
    }
    .search-input:focus { border-color: #3b82f6; }
    .filter-count { font-size: 0.75rem; color: #64748b; margin-left: auto; }

    /* Table */
    .table-container {
      background: #1e293b;
      border-radius: 12px;
      border: 1px solid #334155;
      overflow: hidden;
    }
    .table-header {
      padding: 1.25rem 1.5rem;
      border-bottom: 1px solid #334155;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .table-header h2 { font-size: 1.1rem; font-weight: 600; }
    .table-scroll { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; min-width: 600px; }
    thead th {
      padding: 0.75rem 1rem;
      font-size: 0.7rem;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #64748b;
      text-align: left;
      border-bottom: 1px solid #334155;
      position: sticky;
      top: 0;
      background: #1e293b;
      white-space: nowrap;
    }
    tbody tr { border-bottom: 1px solid #1e293b; transition: background 0.1s; }
    .investor-row { cursor: pointer; }
    .investor-row:hover { background: #334155; }
    td { padding: 0.75rem 1rem; font-size: 0.85rem; }

    .rank-cell { font-weight: 700; color: #64748b; width: 40px; text-align: center; }
    .firm-name { font-weight: 600; }
    .score-cell { font-weight: 700; font-variant-numeric: tabular-nums; }
    .grade-cell { text-align: center; }
    .grade-badge {
      display: inline-block;
      width: 26px; height: 26px; line-height: 26px;
      border-radius: 50%;
      text-align: center;
      font-weight: 800;
      font-size: 0.7rem;
      color: #fff;
    }
    .grade-badge-filtered {
      cursor: help;
      position: relative;
      box-shadow: 0 0 0 2px rgba(255,255,255,0.15);
    }
    .grade-badge-filtered::after {
      content: '?';
      position: absolute;
      bottom: -2px; right: -2px;
      width: 10px; height: 10px; line-height: 10px;
      border-radius: 50%;
      background: #1e293b;
      color: #94a3b8;
      font-size: 0.45rem;
      font-weight: 900;
      text-align: center;
    }
    .thesis-cell { color: #94a3b8; font-variant-numeric: tabular-nums; }
    .status-yes { color: #22c55e; text-align: center; font-weight: 700; font-size: 1.1rem; }
    .status-no  { color: #334155; text-align: center; font-size: 1rem; }

    /* Status tags */
    .status-tag {
      display: inline-block;
      padding: 0.2rem 0.6rem;
      border-radius: 9999px;
      font-size: 0.7rem;
      font-weight: 500;
      text-transform: capitalize;
      white-space: nowrap;
    }
    .status-not-contacted    { background: #374151; color: #9ca3af; }
    .status-identified       { background: #292524; color: #a8a29e; }
    .status-researched       { background: #1e3a5f; color: #7dd3fc; }
    .status-outreach-drafted { background: #3b0764; color: #c084fc; }
    .status-outreach-sent    { background: #4c1d95; color: #a78bfa; }
    .status-replied          { background: #064e3b; color: #6ee7b7; }
    .status-meeting-scheduled { background: #065f46; color: #34d399; }

    /* Data quality */
    .dq-cell { text-align: center; font-size: 1rem; }
    .dq-dot { cursor: default; }

    /* Conflict */
    .conflict-row { border-left: 3px solid #ef4444; }
    .conflict-icon { display: inline-block; margin-left: 6px; color: #ef4444; font-size: 0.85rem; cursor: help; vertical-align: middle; }

    /* Same-fund grouping */
    .firm-conflict-row { border-left: 3px solid #f59e0b; }
    .firm-conflict-badge {
      display: inline-block; margin-left: 6px;
      font-size: 0.6rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em;
      color: #f59e0b; background: rgba(245,158,11,0.12); border: 1px solid rgba(245,158,11,0.3);
      border-radius: 3px; padding: 0.05rem 0.3rem; cursor: help; vertical-align: middle;
    }
    .firm-group-badge {
      display: inline-block; margin-left: 6px;
      font-size: 0.6rem; font-weight: 600;
      color: #64748b; background: #1e293b; border: 1px solid #334155;
      border-radius: 3px; padding: 0.05rem 0.3rem; cursor: help; vertical-align: middle;
    }
    .card-firm-conflict .number { color: #f59e0b; }
    .card-firm-conflict { border-top: 2px solid #f59e0b; }
    .card-ok .number { color: #22c55e; }
    .banner-purple { background: #2e1065cc; border-color: #6d28d9; }
    .banner-purple .icon { font-size: 1.1rem; }

    /* Review status — email cell */
    .email-cell { font-size: 0.75rem; font-weight: 500; text-align: center; }
    .review-draft    { color: #fbbf24; background: rgba(251,191,36,0.12); }
    .review-reviewed { color: #1d4ed8; background: #1e3a5f22; }
    .review-approved { color: #166534; background: #dcfce733; }
    .review-sent     { color: #6b21a8; background: #3b076422; }

    /* Action buttons */
    .actions-cell { white-space: nowrap; }
    .action-btn {
      display: inline-block;
      padding: 0.2rem 0.55rem;
      border-radius: 6px;
      font-size: 0.7rem;
      font-weight: 500;
      text-decoration: none;
      cursor: pointer;
      border: 1px solid;
      margin-right: 3px;
      margin-bottom: 2px;
      transition: opacity 0.1s;
      vertical-align: middle;
    }
    .action-btn:hover { opacity: 0.75; }
    .btn-pdf    { background: #1e3a5f; border-color: #2563eb; color: #93c5fd; }
    .btn-email  { background: #3b0764; border-color: #7c3aed; color: #c4b5fd; }
    .btn-thesis { background: #052e16; border-color: #16a34a; color: #86efac; }
    .btn-copy   { background: #1c1917; border-color: #57534e; color: #a8a29e; font-family: inherit; }

    /* Conversion funnel */
    .funnel-section {
      background: #1e293b;
      border-radius: 12px;
      border: 1px solid #334155;
      padding: 1.25rem 1.5rem;
      margin-bottom: 1.5rem;
    }
    .funnel-title { font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; margin-bottom: 1rem; }
    .funnel-stages {
      display: flex;
      align-items: center;
      gap: 0;
      overflow-x: auto;
      padding-bottom: 0.25rem;
    }
    .funnel-stage {
      flex: 1;
      min-width: 90px;
      text-align: center;
    }
    .funnel-num { font-size: 1.6rem; font-weight: 800; }
    .funnel-label { font-size: 0.65rem; text-transform: uppercase; letter-spacing: 0.04em; color: #64748b; margin-top: 0.2rem; }
    .funnel-pct { font-size: 0.7rem; color: #475569; margin-top: 0.1rem; }
    .funnel-arrow {
      flex-shrink: 0;
      color: #334155;
      font-size: 1.25rem;
      padding: 0 0.5rem;
      padding-bottom: 1.4rem; /* align with numbers */
    }
    .funnel-drafted   .funnel-num { color: #a78bfa; }
    .funnel-sent      .funnel-num { color: #60a5fa; }
    .funnel-replied   .funnel-num { color: #34d399; }
    .funnel-meetings  .funnel-num { color: #fbbf24; }
    .funnel-termsheet .funnel-num { color: #f87171; }

    /* Progress bar */
    .progress-bar {
      display: flex;
      height: 6px;
      border-radius: 3px;
      overflow: hidden;
      margin-bottom: 1.5rem;
      background: #1e293b;
    }
    .progress-bar .seg-a { background: #22c55e; }
    .progress-bar .seg-b { background: #3b82f6; }
    .progress-bar .seg-c { background: #eab308; }
    .progress-bar .seg-d { background: #ef4444; }

    .footer { margin-top: 2rem; text-align: center; font-size: 0.7rem; color: #475569; }

    /* Mobile responsive */
    @media (max-width: 768px) {
      body { padding: 1rem; }
      .header h1 { font-size: 1.3rem; }
      .summary-grid { grid-template-columns: repeat(3, 1fr); gap: 0.6rem; }
      .summary-card { padding: 0.75rem; }
      .summary-card .number { font-size: 1.5rem; }
      .action-summary { grid-template-columns: 1fr; }
      .filter-bar { gap: 0.6rem; }
      .filter-count { margin-left: 0; }
      .hide-mobile { display: none; }
      table { min-width: 360px; }
      td, th { padding: 0.6rem 0.5rem; }
      .action-btn { padding: 0.15rem 0.4rem; font-size: 0.65rem; }
    }

    @media (max-width: 480px) {
      .summary-grid { grid-template-columns: repeat(2, 1fr); }
    }
  </style>
</head>
<body>

  <div class="header">
    <h1>${startupName} Investor Pipeline</h1>
    <span class="timestamp">Generated ${now} · Run /dashboard to refresh</span>
  </div>

  <div class="progress-bar">
    <div class="seg-a" style="width:${(gradeA/total*100).toFixed(1)}%"></div>
    <div class="seg-b" style="width:${(gradeB/total*100).toFixed(1)}%"></div>
    <div class="seg-c" style="width:${(gradeC/total*100).toFixed(1)}%"></div>
    <div class="seg-d" style="width:${(gradeD/total*100).toFixed(1)}%"></div>
  </div>

  <div class="summary-grid">
    <div class="summary-card card-total"><div class="number">${total}</div><div class="label">Total</div></div>
    <div class="summary-card card-a"><div class="number">${gradeA}</div><div class="label">Grade A</div></div>
    <div class="summary-card card-b"><div class="number">${gradeB}</div><div class="label">Grade B</div></div>
    <div class="summary-card card-c"><div class="number">${gradeC}</div><div class="label">Grade C</div></div>
    <div class="summary-card card-d"><div class="number">${gradeD}</div><div class="label">Grade D/F</div></div>
    <div class="summary-card card-thesis"><div class="number">${withThesis}</div><div class="label">Thesis Reports</div></div>
    <div class="summary-card card-email"><div class="number">${withEmail}</div><div class="label">Emails Drafted</div></div>
    <div class="summary-card card-pdf"><div class="number">${withPdf}</div><div class="label">One-Pagers</div></div>
    <div class="summary-card card-conflict"><div class="number">${withConflict}</div><div class="label">Conflicts ⚠</div></div>
    <div class="summary-card ${firmConflicts > 0 ? 'card-firm-conflict' : 'card-ok'}"><div class="number">${firmConflicts}</div><div class="label">Same-Fund ↗</div></div>
    <div class="summary-card card-low-quality"><div class="number">${lowQuality}</div><div class="label">Low Quality 🔴</div></div>
    <div class="summary-card card-r-draft"><div class="number">${reviewDraft}</div><div class="label">Needs Review</div></div>
    <div class="summary-card card-r-reviewed"><div class="number">${reviewReviewed}</div><div class="label">Reviewed</div></div>
    <div class="summary-card card-r-approved"><div class="number">${reviewApproved}</div><div class="label">Approved ✓</div></div>
    <div class="summary-card card-r-sent"><div class="number">${reviewSent}</div><div class="label">Sent →</div></div>
  </div>

  <div class="action-summary">
    <div class="action-banner banner-green">
      <span class="icon">✅</span>
      <div class="text">
        <strong>Ready to send: ${readyToSend} email${readyToSend !== 1 ? 's' : ''} approved</strong>
        <span>${readyToSend ? 'Run /review approved to see send-ready list' : 'Run /review all to start approving drafts'}</span>
      </div>
    </div>
    <div class="action-banner banner-orange">
      <span class="icon">📄</span>
      <div class="text">
        <strong>Missing materials: ${missingPdf} A/B investor${missingPdf !== 1 ? 's' : ''} need PDFs</strong>
        <span>${missingPdf ? 'Run /one-pager {id} for each missing' : 'All A/B investors have one-pagers ✓'}</span>
      </div>
    </div>
    <div class="action-banner banner-red">
      <span class="icon">✍️</span>
      <div class="text">
        <strong>Action needed: ${noEmail} A/B investor${noEmail !== 1 ? 's' : ''} have no email draft</strong>
        <span>${noEmail ? 'Run /outreach-gen {id} to generate emails' : 'All A/B investors have email drafts ✓'}</span>
      </div>
    </div>
    ${firmConflicts > 0 ? `
    <div class="action-banner banner-purple">
      <span class="icon">↗</span>
      <div class="text">
        <strong>Same-fund outreach: ${firmConflicts} investor${firmConflicts !== 1 ? 's' : ''} share a fund with another contacted entry</strong>
        <span>Review the ↗ same fund badges in the table. Run /outreach-gen dedup-firms to clean up.</span>
      </div>
    </div>` : ''}
  </div>

  <div class="funnel-section">
    <div class="funnel-title">Conversion Funnel</div>
    <div class="funnel-stages">
      <div class="funnel-stage funnel-drafted">
        <div class="funnel-num">${funnelDrafted}</div>
        <div class="funnel-label">Drafted</div>
        <div class="funnel-pct">awaiting review</div>
      </div>
      <div class="funnel-arrow">→</div>
      <div class="funnel-stage funnel-sent">
        <div class="funnel-num">${funnelSent}</div>
        <div class="funnel-label">Sent</div>
        <div class="funnel-pct">${funnelSent + funnelDrafted > 0 ? Math.round(funnelSent/(funnelSent+funnelDrafted)*100) : 0}% of drafted</div>
      </div>
      <div class="funnel-arrow">→</div>
      <div class="funnel-stage funnel-replied">
        <div class="funnel-num">${funnelReplied}</div>
        <div class="funnel-label">Replied</div>
        <div class="funnel-pct">${funnelSent > 0 ? Math.round(funnelReplied/funnelSent*100) : 0}% reply rate</div>
      </div>
      <div class="funnel-arrow">→</div>
      <div class="funnel-stage funnel-meetings">
        <div class="funnel-num">${funnelMeetings}</div>
        <div class="funnel-label">Meeting</div>
        <div class="funnel-pct">${funnelReplied > 0 ? Math.round(funnelMeetings/funnelReplied*100) : 0}% of replied</div>
      </div>
      <div class="funnel-arrow">→</div>
      <div class="funnel-stage funnel-termsheet">
        <div class="funnel-num">${funnelTermSheet}</div>
        <div class="funnel-label">Term Sheet</div>
        <div class="funnel-pct">${funnelMeetings > 0 ? Math.round(funnelTermSheet/funnelMeetings*100) : 0}% of meetings</div>
      </div>
    </div>
  </div>

  <div class="filter-bar">
    <div class="filter-group">
      <span class="filter-label">Grade</span>
      <button class="filter-btn grade-btn active" onclick="setGrade('all', this)">All</button>
      <button class="filter-btn grade-btn" onclick="setGrade('A', this)">A</button>
      <button class="filter-btn grade-btn" onclick="setGrade('B', this)">B</button>
      <button class="filter-btn grade-btn" onclick="setGrade('C', this)">C</button>
    </div>
    <div class="filter-group">
      <span class="filter-label">Status</span>
      <button class="filter-btn status-btn active" onclick="setStatus('all', this)">All</button>
      <button class="filter-btn status-btn" onclick="setStatus('drafted', this)">Drafted</button>
      <button class="filter-btn status-btn" onclick="setStatus('contacted', this)">Contacted</button>
      <button class="filter-btn status-btn" onclick="setStatus('replied', this)">Replied</button>
    </div>
    <div class="filter-group">
      <span class="filter-label">Search</span>
      <input id="search-input" class="search-input" type="text" placeholder="Investor name…" oninput="applyFilters()">
    </div>
    <span class="filter-count">Showing <span id="filter-count">${total}</span> of ${total}</span>
  </div>

  <div class="table-container">
    <div class="table-header">
      <h2>Ranked Investor Table</h2>
      <span style="font-size:0.75rem;color:#64748b">Click row → open website &nbsp;|&nbsp; PDF/Email/Thesis → open file</span>
    </div>
    <div class="table-scroll">
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Firm</th>
            <th>Score</th>
            <th>Grade</th>
            <th class="hide-mobile">Thesis</th>
            <th class="hide-mobile">Research</th>
            <th>Email</th>
            <th class="hide-mobile">PDF</th>
            <th class="hide-mobile">Status</th>
            <th class="hide-mobile">Quality</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${tableRows}
        </tbody>
      </table>
    </div>
  </div>

  <div class="footer">
    pitch-ops pipeline dashboard &middot; generated by /dashboard &middot; run again to refresh
  </div>

  <script>
    // Email contents for clipboard (embedded at generation time)
    const emailContents = ${JSON.stringify(emailContents)};

    function copyEmail(id, btn) {
      const content = emailContents[id];
      if (!content) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(content).then(() => {
          const orig = btn.textContent;
          btn.textContent = 'Copied!';
          btn.style.background = '#052e16';
          btn.style.borderColor = '#16a34a';
          btn.style.color = '#86efac';
          setTimeout(() => {
            btn.textContent = orig;
            btn.style.background = '';
            btn.style.borderColor = '';
            btn.style.color = '';
          }, 2000);
        });
      } else {
        // Fallback for older browsers / file:// protocol
        const ta = document.createElement('textarea');
        ta.value = content;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        btn.textContent = 'Copied!';
        setTimeout(() => { btn.textContent = 'Copy'; }, 2000);
      }
    }

    // Filters
    let activeGrade = 'all';
    let activeStatus = 'all';

    function applyFilters() {
      const search = (document.getElementById('search-input').value || '').toLowerCase();
      let visible = 0;
      document.querySelectorAll('.investor-row').forEach(row => {
        const grade  = row.dataset.grade;
        const status = row.dataset.status;
        const firm   = (row.dataset.firm || '').toLowerCase();

        const gOk = activeGrade === 'all' || grade === activeGrade;
        const sOk = activeStatus === 'all' || matchStatus(status, activeStatus);
        const qOk = !search || firm.includes(search);

        const show = gOk && sOk && qOk;
        row.style.display = show ? '' : 'none';
        if (show) visible++;
      });
      document.getElementById('filter-count').textContent = visible;
    }

    function matchStatus(status, filter) {
      if (filter === 'drafted')   return status === 'outreach_drafted';
      if (filter === 'contacted') return status === 'outreach_sent';
      if (filter === 'replied')   return status === 'replied';
      return true;
    }

    function setGrade(grade, btn) {
      activeGrade = grade;
      document.querySelectorAll('.grade-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      applyFilters();
    }

    function setStatus(status, btn) {
      activeStatus = status;
      document.querySelectorAll('.status-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      applyFilters();
    }
  </script>
</body>
</html>`;
}

// --- Firm Deduplication ---

const FIRM_ALIASES_DASH = {
  'a16z': 'andreessen-horowitz', 'andreessen horowitz': 'andreessen-horowitz',
  'y combinator': 'y-combinator', 'yc': 'y-combinator',
  'google ventures': 'gv', 'sequoia': 'sequoia-capital',
  'kpcb': 'kleiner-perkins', 'first round': 'first-round-capital',
};
const VC_SUFFIX_RE_DASH = /\b(capital|ventures|venture|vc|fund|funds|partners|group|investments|investment|management|equity|growth)\b/g;

function normalizeFirmName(name) {
  let n = String(name || '').toLowerCase().trim().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const pre = FIRM_ALIASES_DASH[n] || FIRM_ALIASES_DASH[n.replace(/\s+/g, '-')];
  if (pre) return pre;
  const stripped = n.replace(VC_SUFFIX_RE_DASH, '').replace(/\s+/g, ' ').trim();
  const post = FIRM_ALIASES_DASH[stripped] || FIRM_ALIASES_DASH[stripped.replace(/\s+/g, '-')];
  if (post) return post;
  return stripped || n;
}

// Returns Map<id, string[]> — for each investor id, the list of sibling ids at the same firm
function buildFirmGroups(investors) {
  const keyToIds = new Map();
  for (const inv of investors) {
    const key = normalizeFirmName(inv.firm || inv.id);
    if (!keyToIds.has(key)) keyToIds.set(key, []);
    keyToIds.get(key).push(inv.id);
  }
  const result = new Map();
  for (const ids of keyToIds.values()) {
    for (const id of ids) {
      result.set(id, ids.filter(x => x !== id));
    }
  }
  return result;
}

// --- Preview Generator ---

const PREVIEW_DIR = path.join(ROOT, 'cache', 'previews');
const RENDER_SCRIPT = path.join(ROOT, 'scripts', 'render-draft.js');

function generatePreviews(emails, theses) {
  if (!fs.existsSync(RENDER_SCRIPT)) return;
  fs.mkdirSync(PREVIEW_DIR, { recursive: true });
  for (const [, { filename }] of emails) {
    const src = path.join(ROOT, 'outreach', 'drafts', filename);
    const out = path.join(PREVIEW_DIR, filename + '.html');
    if (!fs.existsSync(src)) continue;
    try { execSync(`node "${RENDER_SCRIPT}" "${src}" --out "${out}" --no-open`, { stdio: 'ignore' }); } catch (_) {}
  }
  const reportsDir = path.join(ROOT, 'reports');
  if (!fs.existsSync(reportsDir)) return;
  for (const id of theses) {
    const src = path.join(reportsDir, `${id}-thesis.md`);
    const out = path.join(PREVIEW_DIR, `${id}-thesis.md.html`);
    if (!fs.existsSync(src)) continue;
    try { execSync(`node "${RENDER_SCRIPT}" "${src}" --out "${out}" --no-open`, { stdio: 'ignore' }); } catch (_) {}
  }
}

// --- Main ---

try {
  const investors = readInvestorsYml();
  const rankings = readRankingTsv();
  const emails = readEmailDrafts();
  const pdfs = readOnePagers();
  const theses = readThesisReports();
  const conflicts = readConflicts();

  const outcomes = readOutcomes();
  const { qualityScores, rejectionReasons } = readCacheData();
  const firmGroups = buildFirmGroups(investors);
  generatePreviews(emails, theses);
  const html = generateHtml(investors, rankings, emails, pdfs, theses, conflicts, outcomes, qualityScores, firmGroups, rejectionReasons);
  fs.writeFileSync(OUT, html, 'utf8');

  console.log(`Dashboard generated: ${OUT}`);
  console.log(`  Investors: ${investors.length}`);
  console.log(`  Ranked: ${Object.keys(rankings).length}`);
  console.log(`  Emails: ${emails.size}`);
  console.log(`  PDFs: ${pdfs.size}`);
  console.log(`  Theses: ${theses.size}`);
  if (conflicts.size) console.log(`  Conflicts: ${conflicts.size} ⚠`);
  if (qualityScores.size) console.log(`  Quality scores: ${qualityScores.size} cached`);

  // Auto-open in browser
  const platform = process.platform;
  if (platform === 'darwin') {
    execSync(`open "${OUT}"`);
  } else if (platform === 'linux') {
    execSync(`xdg-open "${OUT}"`);
  } else if (platform === 'win32') {
    execSync(`start "" "${OUT}"`);
  }
} catch (err) {
  console.error('Dashboard generation failed:', err.message);
  process.exit(1);
}

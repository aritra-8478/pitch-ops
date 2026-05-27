#!/usr/bin/env node
/**
 * cache-manager.js — Investor research cache
 * Prevents re-scraping investors within 7 days.
 *
 * Usage:
 *   node scripts/cache-manager.js check <investor-id>
 *   node scripts/cache-manager.js read  <investor-id>
 *   node scripts/cache-manager.js write <investor-id> <json-file>
 *   node scripts/cache-manager.js list
 *   node scripts/cache-manager.js stale          # investors needing refresh
 *   node scripts/cache-manager.js uncached        # investors with no cache
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CACHE_DIR = path.join(ROOT, 'cache');
const INVESTORS_YML = path.join(ROOT, 'investors.yml');
const MAX_AGE_DAYS = 7;
const MAX_AGE_MS = MAX_AGE_DAYS * 24 * 60 * 60 * 1000;

function cacheFile(id) {
  return path.join(CACHE_DIR, `${id}.json`);
}

function isFresh(id) {
  const file = cacheFile(id);
  if (!fs.existsSync(file)) return false;
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const age = Date.now() - new Date(data.last_updated).getTime();
  return age < MAX_AGE_MS;
}

function readCache(id) {
  const file = cacheFile(id);
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function writeCache(id, data) {
  if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
  const payload = { ...data, last_updated: new Date().toISOString() };
  fs.writeFileSync(cacheFile(id), JSON.stringify(payload, null, 2));
  return payload;
}

function listAll() {
  if (!fs.existsSync(CACHE_DIR)) return [];
  return fs.readdirSync(CACHE_DIR)
    .filter(f => f.endsWith('.json'))
    .map(f => {
      const id = f.replace('.json', '');
      const data = readCache(id);
      const ageMs = Date.now() - new Date(data.last_updated).getTime();
      const ageDays = (ageMs / 86400000).toFixed(1);
      const fresh = ageMs < MAX_AGE_MS;
      return { id, firm: data.firm || id, ageDays, fresh, last_updated: data.last_updated };
    });
}

function getInvestorIds() {
  const raw = fs.readFileSync(INVESTORS_YML, 'utf8');
  const ids = [];
  for (const line of raw.split('\n')) {
    const m = line.match(/^\s+- id:\s*(.+)/);
    if (m) ids.push(m[1].trim());
  }
  return ids;
}

function getUncached() {
  const all = getInvestorIds();
  return all.filter(id => !isFresh(id));
}

function getStale() {
  if (!fs.existsSync(CACHE_DIR)) return [];
  return fs.readdirSync(CACHE_DIR)
    .filter(f => f.endsWith('.json'))
    .map(f => f.replace('.json', ''))
    .filter(id => !isFresh(id));
}

// --- BUG 1 FIX: Cache validation ---
function validateCache(id) {
  const data = readCache(id);
  if (!data) return [{ level: 'ERROR', msg: `No cache for ${id}` }];

  const warnings = [];
  const stage = String(data.stage || '');
  const checkStr = String(data.check_size || '');
  const hasPreSeed = stage.includes('pre-seed');

  // Parse lower bound of check_size (e.g. "€500K–€2M" → 500000)
  const lowerMatch = checkStr.match(/€\s*([\d.]+)\s*(K|M)/i);
  let lowerEuros = null;
  if (lowerMatch) {
    const val = parseFloat(lowerMatch[1]);
    lowerEuros = lowerMatch[2].toUpperCase() === 'M' ? val * 1e6 : val * 1e3;
  }

  // Rule 1: non-pre-seed fund with suspiciously low check_size
  if (lowerEuros !== null && !hasPreSeed && lowerEuros < 300_000) {
    warnings.push({ level: 'WARN', field: 'check_size',
      msg: `check_size lower bound ${checkStr} seems too low for a non-pre-seed fund (stage: ${stage}) — likely scraped wrong` });
  }
  // Rule 2: check_size >> our €150K ask (score should reflect this)
  if (lowerEuros !== null && lowerEuros > 1_000_000) {
    warnings.push({ level: 'INFO', field: 'check_size',
      msg: `check_size floor ${checkStr} exceeds €150K ask — Check Size dimension should score ≤40` });
  }
  // Rule 3: high score despite large check mismatch
  if (lowerEuros !== null && lowerEuros > 1_000_000 && data.fit_score) {
    const score = parseInt(data.fit_score);
    if (!isNaN(score) && score > 85) {
      warnings.push({ level: 'WARN', field: 'fit_score',
        msg: `Score ${score}/100 seems inflated — check_size floor ${checkStr} vs €150K ask should lower Check Size dimension` });
    }
  }
  // Rule 4: required fields missing
  for (const field of ['thesis', 'check_size', 'stage', 'geography']) {
    if (!data[field] || data[field] === 'null' || data[field] === 'None') {
      warnings.push({ level: 'ERROR', field, msg: `Missing required field: ${field}` });
    }
  }
  return warnings;
}

// --- BUG 2 FIX: Sync cache → investors.yml ---
function updateYmlField(content, id, field, value) {
  const blockStart = content.indexOf(`  - id: ${id}\n`);
  if (blockStart === -1) return content;
  const nextBlock = content.indexOf('\n  - id: ', blockStart + 1);
  const blockEnd = nextBlock === -1 ? content.length : nextBlock + 1;

  let block = content.slice(blockStart, blockEnd);
  const fieldRe = new RegExp(`(    ${field}:)\\s*.*`, 'g');
  if (fieldRe.test(block)) {
    block = block.replace(new RegExp(`(    ${field}:)\\s*.*`), `    ${field}: ${value}`);
  } else {
    // append before end of block
    block = block.trimEnd() + `\n    ${field}: ${value}\n`;
  }
  return content.slice(0, blockStart) + block + content.slice(blockEnd);
}

function syncToYml(id) {
  const data = readCache(id);
  if (!data) { console.error(`No cache for ${id}`); return false; }

  let content = fs.readFileSync(INVESTORS_YML, 'utf8');
  const updates = [];

  if (data.fit_score && data.fit_score !== 'null' && data.fit_score !== 'None') {
    content = updateYmlField(content, id, 'fit_score', data.fit_score);
    updates.push(`fit_score=${data.fit_score}`);
  }
  if (data.fit_grade && data.fit_grade !== 'null' && data.fit_grade !== 'None') {
    content = updateYmlField(content, id, 'fit_grade', data.fit_grade);
    // Also fix the legacy "grade:" field if present
    content = updateYmlField(content, id, 'grade', data.fit_grade);
    updates.push(`fit_grade=${data.fit_grade}`);
  }
  if (data.check_size) {
    content = updateYmlField(content, id, 'check_size', `"${data.check_size}"`);
    updates.push(`check_size`);
  }

  fs.writeFileSync(INVESTORS_YML, content);
  return updates;
}

// --- BUG 5 FIX: Advance status in investors.yml (never regress) ---
const STATUS_ORDER = [
  'identified','researched','scored','outreach_drafted','outreach_sent',
  'replied','meeting_scheduled','meeting_done','dd_requested','term_sheet',
  'closed_won','closed_lost','on_hold'
];

function syncStatus(id, newStatus) {
  let content = fs.readFileSync(INVESTORS_YML, 'utf8');
  const blockStart = content.indexOf(`  - id: ${id}\n`);
  if (blockStart === -1) { console.error(`Investor ${id} not in investors.yml`); return false; }
  const nextBlock = content.indexOf('\n  - id: ', blockStart + 1);
  const blockEnd = nextBlock === -1 ? content.length : nextBlock + 1;
  const block = content.slice(blockStart, blockEnd);

  const currentMatch = block.match(/    status:\s*(\S+)/);
  const currentStatus = currentMatch ? currentMatch[1] : 'identified';
  const currentIdx = STATUS_ORDER.indexOf(currentStatus);
  const newIdx = STATUS_ORDER.indexOf(newStatus);

  if (newIdx <= currentIdx) {
    console.log(`Status unchanged: ${id} already at ${currentStatus} (≥ ${newStatus})`);
    return false;
  }
  const updated = block.replace(/    status:\s*\S+/, `    status: ${newStatus}`);
  content = content.slice(0, blockStart) + updated + content.slice(blockEnd);
  fs.writeFileSync(INVESTORS_YML, content);
  return true;
}

// --- BUG 6+7 FIX: TSV upsert ---
function getLatestTsvPath() {
  const reportsDir = path.join(ROOT, 'reports');
  if (!fs.existsSync(reportsDir)) return null;
  const files = fs.readdirSync(reportsDir)
    .filter(f => f.startsWith('investor-ranking') && f.endsWith('.tsv'))
    .sort().reverse();
  if (files.length) return path.join(reportsDir, files[0]);
  // Create new TSV for today
  const today = new Date().toISOString().slice(0, 10);
  const newPath = path.join(reportsDir, `investor-ranking-${today}.tsv`);
  const hdr = 'Rank\tID\tFirm\tScore\tGrade\tThesis\tStage\tGeo\tCheck\tPortfolio\tImpact\tNetwork';
  fs.writeFileSync(newPath, hdr + '\n');
  return newPath;
}

function upsertTsv(id, firm, score, grade) {
  const tsvPath = getLatestTsvPath();
  const raw = fs.readFileSync(tsvPath, 'utf8').trimEnd();
  const lines = raw.split('\n');
  const header = lines[0];
  let rows = lines.slice(1).filter(Boolean).map(l => l.split('\t'));

  const idx = rows.findIndex(r => r[1] === id);
  // Preserve existing sub-scores if present
  const existing = idx >= 0 ? rows[idx] : new Array(12).fill('');
  const newRow = [
    '0', id, firm || id, String(score || ''), String(grade || ''),
    existing[5] || '', existing[6] || '', existing[7] || '',
    existing[8] || '', existing[9] || '', existing[10] || '', existing[11] || ''
  ];

  if (idx >= 0) rows[idx] = newRow; else rows.push(newRow);

  // Sort by score desc (treat '' as -1), reassign ranks
  rows.sort((a, b) => (parseInt(b[3]) || -1) - (parseInt(a[3]) || -1));
  rows = rows.map((r, i) => { r[0] = String(i + 1); return r; });

  fs.writeFileSync(tsvPath, header + '\n' + rows.map(r => r.join('\t')).join('\n') + '\n');
  return tsvPath;
}

// --- Portfolio Conflict Detection ---

const PITCH_MD = path.join(ROOT, 'pitch.md');

/**
 * Parse pitch.md and return solution keywords + full text.
 * Keywords are extracted from the Solution and One Line sections.
 */
function parsePitchConflictKeywords() {
  if (!fs.existsSync(PITCH_MD)) return { keywords: [], text: '' };
  const text = fs.readFileSync(PITCH_MD, 'utf8');

  // Static competitor signal terms derived from PrānaPure's solution space.
  // A portfolio company whose name contains any of these is a likely direct competitor.
  const keywords = [
    'air purif', 'air filter', 'air clean', 'air quality',
    'atmospheric water', 'water generat', 'water harvest', 'water-from-air',
    'awg', 'biofilm filter', 'bio-filter', 'phytoremedia',
    'voc remov', 'indoor air', 'living wall air', 'plant-based air'
  ];
  return { keywords, text };
}

/**
 * Read portfolio companies for an investor.
 * Primary source: investors.yml (has portfolio: [...] for most).
 * Fallback: cache's portfolio array field (future-proofing).
 */
function getPortfolioForId(id) {
  // Try cache first (future research runs will populate this)
  const cached = readCache(id);
  if (cached && Array.isArray(cached.portfolio) && cached.portfolio.length) {
    return cached.portfolio;
  }
  // Fall back to investors.yml
  if (!fs.existsSync(INVESTORS_YML)) return [];
  const raw = fs.readFileSync(INVESTORS_YML, 'utf8');
  const blockStart = raw.indexOf(`  - id: ${id}\n`);
  if (blockStart === -1) return [];
  const nextBlock = raw.indexOf('\n  - id: ', blockStart + 1);
  const blockEnd = nextBlock === -1 ? raw.length : nextBlock + 1;
  const block = raw.slice(blockStart, blockEnd);
  const m = block.match(/    portfolio:\s*\[([^\]]*)\]/);
  if (!m || !m[1].trim()) return [];
  return m[1].split(',').map(s => s.trim()).filter(Boolean);
}

/**
 * Run conflict check for one investor.
 * Returns { hasConflict, conflicts: [{company, reason}], portfolioSize }
 */
function runConflictCheck(id) {
  const portfolio = getPortfolioForId(id);
  const { keywords, text } = parsePitchConflictKeywords();

  if (!portfolio.length) {
    return { hasConflict: false, conflicts: [], portfolioSize: 0, noData: true };
  }

  const conflicts = [];
  const pitchLower = text.toLowerCase();

  for (const company of portfolio) {
    const nameLower = company.toLowerCase().trim();
    if (!nameLower || nameLower === 'government-backed') continue; // skip generic entries

    // Check 1: company name explicitly appears in pitch.md (competitor/market mention)
    if (nameLower.length > 4 && pitchLower.includes(nameLower)) {
      conflicts.push({ company, reason: 'named in pitch.md — likely referenced as competitor or market player' });
      continue;
    }

    // Check 2: company name contains solution-space keywords
    for (const kw of keywords) {
      if (nameLower.includes(kw)) {
        conflicts.push({ company, reason: `name matches "${kw}" — possible direct competitor` });
        break;
      }
    }
  }

  return { hasConflict: conflicts.length > 0, conflicts, portfolioSize: portfolio.length };
}

// --- Data Quality Check ---

const { spawnSync } = require('child_process');

function checkWebsiteReachable(url) {
  if (!url || url === '#') return false;
  try {
    const result = spawnSync('curl', [
      '-s', '-o', '/dev/null', '-w', '%{http_code}',
      '--max-time', '5', '--location', '--head', url
    ], { encoding: 'utf8', timeout: 8000 });
    const code = parseInt(result.stdout);
    return code >= 200 && code < 400;
  } catch (_) {
    return false;
  }
}

function runQualityCheck(id) {
  const data = readCache(id);
  if (!data) {
    console.error(`No cache for ${id}. Run /research ${id} first.`);
    process.exit(1);
  }

  const checks = [];
  let score = 0;

  // Website reachable (+20)
  const siteReachable = checkWebsiteReachable(data.website);
  checks.push({ desc: 'Website reachable', points: 20, earned: siteReachable ? 20 : 0 });
  if (siteReachable) score += 20;

  // Has thesis text (+15) — must be >20 chars to count
  const hasThesis = !!(data.thesis && String(data.thesis).trim().length > 20 &&
    data.thesis !== 'null' && data.thesis !== 'None');
  checks.push({ desc: 'Thesis stated', points: 15, earned: hasThesis ? 15 : 0 });
  if (hasThesis) score += 15;

  // Has portfolio companies (+15)
  const port = data.portfolio;
  const hasPortfolio = Array.isArray(port) ? port.length > 0
    : !!(port && port !== 'null' && port !== 'None' && port !== '[]');
  checks.push({ desc: 'Portfolio listed', points: 15, earned: hasPortfolio ? 15 : 0 });
  if (hasPortfolio) score += 15;

  // Has partner names (+15)
  const pnames = data.partners || data.partner;
  const hasPartners = Array.isArray(pnames) ? pnames.length > 0
    : !!(pnames && pnames !== 'null' && pnames !== 'None');
  checks.push({ desc: 'Partner names', points: 15, earned: hasPartners ? 15 : 0 });
  if (hasPartners) score += 15;

  // Has check size (+10)
  const hasCheckSize = !!(data.check_size && data.check_size !== 'null' &&
    data.check_size !== 'None' && data.check_size !== 'unknown');
  checks.push({ desc: 'Check size range', points: 10, earned: hasCheckSize ? 10 : 0 });
  if (hasCheckSize) score += 10;

  // Has stage (+10)
  const hasStage = !!(data.stage && data.stage !== 'null' &&
    data.stage !== 'None' && data.stage !== 'unknown');
  checks.push({ desc: 'Stage preference', points: 10, earned: hasStage ? 10 : 0 });
  if (hasStage) score += 10;

  // Has geography (+10)
  const hasGeo = !!(data.geography && data.geography !== 'null' &&
    data.geography !== 'None' && data.geography !== 'unknown');
  checks.push({ desc: 'Geography', points: 10, earned: hasGeo ? 10 : 0 });
  if (hasGeo) score += 10;

  // Data age < 30 days (+5)
  const ageDays = (Date.now() - new Date(data.last_updated).getTime()) / 86400000;
  const isFresh30 = ageDays < 30;
  checks.push({ desc: 'Data < 30 days old', points: 5, earned: isFresh30 ? 5 : 0 });
  if (isFresh30) score += 5;

  // Persist score to cache
  const updated = { ...data, data_quality_score: score };
  writeCache(id, updated);

  return { id, score, checks, flag: score < 40, ageDays };
}

// CLI
const [,, cmd, arg1, arg2, arg3, arg4] = process.argv;

switch (cmd) {
  case 'check':
    if (!arg1) { console.error('Usage: check <id>'); process.exit(1); }
    const fresh = isFresh(arg1);
    console.log(JSON.stringify({ id: arg1, fresh, cached: fs.existsSync(cacheFile(arg1)) }));
    process.exit(fresh ? 0 : 1);

  case 'read':
    if (!arg1) { console.error('Usage: read <id>'); process.exit(1); }
    const data = readCache(arg1);
    if (!data) { console.error(`No cache for ${arg1}`); process.exit(1); }
    console.log(JSON.stringify(data, null, 2));
    break;

  case 'write':
    if (!arg1 || !arg2) { console.error('Usage: write <id> <json-file>'); process.exit(1); }
    const input = JSON.parse(fs.readFileSync(arg2, 'utf8'));
    const saved = writeCache(arg1, input);
    console.log(`Cached ${arg1} (${new Date(saved.last_updated).toISOString()})`);
    break;

  case 'list':
    const entries = listAll();
    if (!entries.length) { console.log('Cache is empty.'); break; }
    console.log(`${'ID'.padEnd(30)} ${'Firm'.padEnd(25)} ${'Age'.padEnd(8)} Fresh`);
    console.log('-'.repeat(70));
    for (const e of entries) {
      console.log(`${e.id.padEnd(30)} ${e.firm.padEnd(25)} ${(e.ageDays + 'd').padEnd(8)} ${e.fresh ? '✓' : '✗ STALE'}`);
    }
    break;

  case 'stale':
    console.log(getStale().join('\n'));
    break;

  case 'uncached':
    console.log(getUncached().join('\n'));
    break;

  // BUG 1 FIX
  case 'validate': {
    if (!arg1) { console.error('Usage: validate <id>'); process.exit(1); }
    const warns = validateCache(arg1);
    if (!warns.length) { console.log(`✓ ${arg1} — no validation issues`); break; }
    for (const w of warns) console.log(`[${w.level}] ${w.field ? w.field + ': ' : ''}${w.msg}`);
    const hasError = warns.some(w => w.level === 'ERROR');
    process.exit(hasError ? 1 : 0);
  }

  // BUG 2 FIX
  case 'sync': {
    if (!arg1) { console.error('Usage: sync <id>'); process.exit(1); }
    const updated = syncToYml(arg1);
    if (updated === false) { process.exit(1); }
    console.log(`Synced ${arg1} → investors.yml: ${updated.join(', ') || 'no changes'}`);
    break;
  }

  case 'sync-all': {
    const ids = fs.readdirSync(CACHE_DIR).filter(f => f.endsWith('.json')).map(f => f.replace('.json', ''));
    let count = 0;
    for (const id of ids) {
      const updated = syncToYml(id);
      if (updated && updated.length) { console.log(`  ${id}: ${updated.join(', ')}`); count++; }
    }
    console.log(`sync-all: updated ${count}/${ids.length} investors`);
    break;
  }

  // BUG 5 FIX
  case 'sync-status': {
    if (!arg1 || !arg2) { console.error('Usage: sync-status <id> <status>'); process.exit(1); }
    const advanced = syncStatus(arg1, arg2);
    if (advanced) console.log(`${arg1} → ${arg2}`);
    break;
  }

  // BUG 6+7 FIX
  case 'tsv-upsert': {
    if (!arg1) { console.error('Usage: tsv-upsert <id> <firm> <score> <grade>'); process.exit(1); }
    const tsvFile = upsertTsv(arg1, arg2, arg3, arg4);
    console.log(`TSV updated: ${path.basename(tsvFile)} — ${arg1} ${arg3}/${arg4}`);
    break;
  }

  // Portfolio conflict detection
  case 'check-conflict': {
    if (!arg1) { console.error('Usage: check-conflict <id>'); process.exit(1); }
    const result = runConflictCheck(arg1);

    // Write conflict status back to cache (so dashboard can read it)
    const cdata = readCache(arg1);
    if (cdata) {
      cdata.portfolio_conflict = result.hasConflict;
      cdata.conflict_companies = result.conflicts.map(c => c.company);
      writeCache(arg1, cdata);
    }

    if (result.noData) {
      console.log(`No portfolio data: ${arg1} — run /research ${arg1} to cache portfolio`);
      process.exit(0);
    }
    if (!result.hasConflict) {
      console.log(`No conflict: ${arg1} — ${result.portfolioSize} portfolio companies checked, none compete with PrānaPure`);
      process.exit(0);
    }
    for (const c of result.conflicts) {
      console.log(`CONFLICT: ${c.company} — ${c.reason}`);
    }
    process.exit(1);
  }

  // Batch conflict check across all cached investors
  case 'check-conflicts-all': {
    if (!fs.existsSync(CACHE_DIR)) { console.log('Cache is empty.'); break; }
    const ids = fs.readdirSync(CACHE_DIR).filter(f => f.endsWith('.json')).map(f => f.replace('.json', ''));
    let conflictCount = 0;
    for (const id of ids) {
      const result = runConflictCheck(id);
      // Persist to cache
      const cdata = readCache(id);
      if (cdata) {
        cdata.portfolio_conflict = result.hasConflict;
        cdata.conflict_companies = result.conflicts.map(c => c.company);
        writeCache(id, cdata);
      }
      if (result.noData) {
        console.log(`  ${id.padEnd(30)} ─ no portfolio data`);
      } else if (result.hasConflict) {
        const names = result.conflicts.map(c => c.company).join(', ');
        console.log(`  ${id.padEnd(30)} ⚠ CONFLICT: ${names}`);
        conflictCount++;
      } else {
        console.log(`  ${id.padEnd(30)} ✓ no conflict (${result.portfolioSize} companies)`);
      }
    }
    console.log(`\nSummary: ${conflictCount} conflict(s) found across ${ids.length} cached investors`);
    break;
  }

  // Email review status: draft → reviewed → approved → sent
  case 'review-status': {
    const VALID_REVIEW = ['draft', 'reviewed', 'approved', 'sent'];
    if (!arg1 || !arg2) { console.error('Usage: review-status <id> <draft|reviewed|approved|sent>'); process.exit(1); }
    if (!VALID_REVIEW.includes(arg2)) { console.error(`Invalid status. Use: ${VALID_REVIEW.join(' | ')}`); process.exit(1); }
    let rcontent = fs.readFileSync(INVESTORS_YML, 'utf8');
    rcontent = updateYmlField(rcontent, arg1, 'review_status', arg2);
    fs.writeFileSync(INVESTORS_YML, rcontent);
    console.log(`${arg1} → review_status: ${arg2}`);
    break;
  }

  // Read review counts from investors.yml
  case 'review-counts': {
    const raw = fs.readFileSync(INVESTORS_YML, 'utf8');
    const counts = { draft: 0, reviewed: 0, approved: 0, sent: 0, none: 0 };
    const statusRe = /    review_status:\s*(\S+)/g;
    const emailRe = /    status:\s*outreach_drafted/g;
    let m;
    while ((m = statusRe.exec(raw)) !== null) {
      const s = m[1];
      if (counts[s] !== undefined) counts[s]++; else counts.none++;
    }
    // Count investors with email drafted but no review_status
    const blocks = raw.split(/\n  - id:/);
    for (const block of blocks) {
      if (block.includes('status: outreach_drafted') && !block.includes('review_status:')) counts.draft++;
    }
    console.log(JSON.stringify(counts));
    break;
  }

  // Data quality check
  case 'quality-check': {
    if (!arg1) { console.error('Usage: quality-check <id>'); process.exit(1); }
    console.log(`Quality Check: ${arg1}`);
    console.log('━'.repeat(42));
    const qr = runQualityCheck(arg1);
    for (const c of qr.checks) {
      const tick = c.earned > 0 ? '✓' : '✗';
      const pts = `${c.earned}/${c.points}`;
      console.log(`${tick}  ${c.desc.padEnd(22)} ${pts.padStart(5)}`);
    }
    console.log('━'.repeat(42));
    const dot = qr.score >= 80 ? '🟢' : qr.score >= 40 ? '🟡' : '🔴';
    console.log(`Data Quality Score: ${qr.score}/100 ${dot}`);
    if (qr.flag) {
      console.log('⚠ LOW QUALITY DATA — research before outreach');
    }
    console.log(`Saved to cache as data_quality_score.`);
    break;
  }

  case 'quality-check-all': {
    if (!fs.existsSync(CACHE_DIR)) { console.log('Cache is empty.'); break; }
    const ids = fs.readdirSync(CACHE_DIR).filter(f => f.endsWith('.json')).map(f => f.replace('.json', ''));
    let lowCount = 0;
    console.log(`${'ID'.padEnd(32)} ${'Score'.padEnd(8)} Indicator`);
    console.log('-'.repeat(52));
    for (const id of ids) {
      const qr = runQualityCheck(id);
      const dot = qr.score >= 80 ? '🟢' : qr.score >= 40 ? '🟡' : '🔴';
      const flag = qr.flag ? ' ⚠ LOW QUALITY' : '';
      console.log(`${id.padEnd(32)} ${String(qr.score).padEnd(8)} ${dot}${flag}`);
      if (qr.flag) lowCount++;
    }
    console.log(`\nSummary: ${lowCount} low-quality investor${lowCount !== 1 ? 's' : ''} (score < 40) out of ${ids.length}`);
    break;
  }

  default:
    console.error('Commands: check | read | write | list | stale | uncached | validate | sync | sync-all | sync-status | tsv-upsert | check-conflict | check-conflicts-all | review-status | review-counts | quality-check | quality-check-all');
    process.exit(1);
}

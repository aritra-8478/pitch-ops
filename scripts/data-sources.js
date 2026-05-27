#!/usr/bin/env node
/**
 * data-sources.js — Import investors from free open data sources
 *
 * Usage:
 *   node scripts/data-sources.js import-openvc    --file openvc-export.csv
 *   node scripts/data-sources.js import-vc-intel  --file vc-intelligence.json
 *   node scripts/data-sources.js import-findfunding --file findfunding.csv
 *   node scripts/data-sources.js import-csv       --file any-file.csv
 *   node scripts/data-sources.js merge-all
 *
 * All commands write to: data/investor-database.json
 * Drop files to import into: data/imports/
 */

'use strict';

const fs   = require('fs');
const path = require('path');

const ROOT      = path.resolve(__dirname, '..');
const DB_PATH   = path.join(ROOT, 'data', 'investor-database.json');
const IMPORTS   = path.join(ROOT, 'data', 'imports');

// ─────────────────────────────────────────────────────────────────────────────
// Database helpers
// ─────────────────────────────────────────────────────────────────────────────

function loadDb() {
  if (!fs.existsSync(DB_PATH)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    return Array.isArray(raw) ? raw : (raw.investors || []);
  } catch (_) { return []; }
}

function saveDb(investors) {
  const dataDir = path.join(ROOT, 'data');
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(investors, null, 2));
}

// ─────────────────────────────────────────────────────────────────────────────
// Normalisation helpers
// ─────────────────────────────────────────────────────────────────────────────

function normName(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function normDomain(url) {
  if (!url) return '';
  return String(url)
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0]
    .split('?')[0]
    .toLowerCase()
    .trim();
}

/** Dedup key: prefer domain; fall back to name */
function dedupKey(inv) {
  const domain = normDomain(inv.website);
  if (domain) return `domain:${domain}`;
  return `name:${normName(inv.name)}`;
}

/** Merge two records — keep most complete version */
function mergeRecords(a, b) {
  const pick = (av, bv) => {
    if (Array.isArray(av) && Array.isArray(bv)) return av.length >= bv.length ? av : bv;
    if (av && !bv) return av;
    if (bv && !av) return bv;
    return av;
  };
  return {
    name:          pick(a.name, b.name),
    website:       pick(a.website, b.website),
    stage:         pick(a.stage, b.stage),
    sector:        pick(a.sector, b.sector),
    geography:     pick(a.geography, b.geography),
    check_size_min: a.check_size_min ?? b.check_size_min ?? null,
    check_size_max: a.check_size_max ?? b.check_size_max ?? null,
    partners:      pick(a.partners, b.partners),
    portfolio:     pick(a.portfolio, b.portfolio),
  };
}

function dedup(existing, incoming) {
  const map = new Map();
  for (const inv of existing) map.set(dedupKey(inv), inv);

  let added = 0, skipped = 0;
  for (const inv of incoming) {
    const key = dedupKey(inv);
    if (map.has(key)) {
      map.set(key, mergeRecords(map.get(key), inv));
      skipped++;
    } else {
      map.set(key, inv);
      added++;
    }
  }
  return { merged: [...map.values()], added, skipped };
}

// ─────────────────────────────────────────────────────────────────────────────
// Value parsers
// ─────────────────────────────────────────────────────────────────────────────

const STAGE_MAP = {
  preseed: 'pre-seed', 'pre-seed': 'pre-seed', 'pre seed': 'pre-seed',
  pre: 'pre-seed', preSeed: 'pre-seed',
  seed: 'seed',
  'series a': 'series-a', 'series-a': 'series-a', seriesa: 'series-a', 'serie a': 'series-a',
  'series b': 'series-b', 'series-b': 'series-b', seriesb: 'series-b',
  'series c': 'series-c', 'series-c': 'series-c', seriesc: 'series-c',
  growth: 'growth', 'late stage': 'growth', 'growth stage': 'growth',
  venture: 'seed', 'early stage': 'seed', early: 'seed',
  angel: 'pre-seed', 'angel/pre-seed': 'pre-seed',
};

function normaliseStages(raw) {
  if (!raw) return [];
  const src = Array.isArray(raw) ? raw : String(raw).split(/[,;|\/]+/);
  return [...new Set(
    src.map(s => {
      const k = s.trim().toLowerCase().replace(/[^a-z0-9 \-]/g, '');
      return STAGE_MAP[k] || STAGE_MAP[k.replace(/\s+/g, '')] || (k || null);
    }).filter(Boolean)
  )];
}

function normaliseSectors(raw) {
  if (!raw) return [];
  const src = Array.isArray(raw) ? raw : String(raw).split(/[,;|\/]+/);
  return [...new Set(src.map(s => s.trim().toLowerCase()).filter(Boolean))];
}

function normaliseGeo(raw) {
  if (!raw) return [];
  const src = Array.isArray(raw) ? raw : String(raw).split(/[,;|\/]+/);
  const GEO = {
    'united states': 'us', 'united states of america': 'us', usa: 'us',
    'united kingdom': 'uk', 'great britain': 'uk', gb: 'uk', england: 'uk',
    germany: 'germany', deutschland: 'germany', de: 'germany',
    france: 'france', fr: 'france',
    europe: 'europe', eu: 'europe', european: 'europe',
    global: 'global', worldwide: 'global', international: 'global',
    nordics: 'nordics', nordic: 'nordics', scandinavia: 'nordics',
    baltics: 'baltics', baltic: 'baltics',
    dach: 'dach',
    cee: 'cee', 'central eastern europe': 'cee', 'eastern europe': 'cee',
    canada: 'canada', ca: 'canada',
    israel: 'israel', il: 'israel',
    india: 'india', in: 'india',
    asia: 'asia', 'southeast asia': 'asia', sea: 'asia',
    latam: 'latam', 'latin america': 'latam',
    africa: 'africa', mena: 'mena',
  };
  return [...new Set(src.map(s => {
    const k = s.trim().toLowerCase();
    return GEO[k] || k || null;
  }).filter(Boolean))];
}

/**
 * Parse a check-size string into {min, max} in base currency units.
 * Handles: "$100K–$2M", "€150K–€500K", "1M-5M", "Up to $1M", "500000"
 */
function parseCheckSize(raw) {
  if (!raw) return { min: null, max: null };
  const s = String(raw).trim();

  const mult = (tok) => {
    const t = tok.trim().toLowerCase();
    if (t.endsWith('m')) return parseFloat(t) * 1_000_000;
    if (t.endsWith('k')) return parseFloat(t) * 1_000;
    return parseFloat(t);
  };

  // Remove currency symbols, keep numbers, K, M, dash, en-dash
  const clean = s.replace(/[€$£¥,\s]/g, '').replace(/–/g, '-');

  // "100K-500K" or "100K–2M"
  const rangeMatch = clean.match(/^([\d.]+[km]?)[-]([\d.]+[km]?)$/i);
  if (rangeMatch) {
    return { min: Math.round(mult(rangeMatch[1])), max: Math.round(mult(rangeMatch[2])) };
  }

  // "Up to 1M" / "upto500k"
  const uptoMatch = clean.match(/upto([\d.]+[km]?)/i);
  if (uptoMatch) return { min: null, max: Math.round(mult(uptoMatch[1])) };

  // Single value "500K" or "1M"
  const singleMatch = clean.match(/^([\d.]+[km]?)$/i);
  if (singleMatch) {
    const v = Math.round(mult(singleMatch[1]));
    return { min: v, max: v };
  }

  return { min: null, max: null };
}

function parsePartners(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map(p => typeof p === 'string' ? { name: p } : p).filter(p => p.name);
  }
  // Comma-separated string of names
  return String(raw).split(/[,;|]+/).map(s => ({ name: s.trim() })).filter(p => p.name);
}

function parseArray(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter(Boolean);
  return String(raw).split(/[,;|]+/).map(s => s.trim()).filter(Boolean);
}

// ─────────────────────────────────────────────────────────────────────────────
// CSV parser (no external deps)
// ─────────────────────────────────────────────────────────────────────────────

function parseCSV(content, delimiter = ',') {
  const rows = [];
  const lines = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  if (!lines.length) return rows;

  const parseLine = (line) => {
    const cells = [];
    let cur = '', inQuote = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuote && line[i + 1] === '"') { cur += '"'; i++; }
        else inQuote = !inQuote;
      } else if (ch === delimiter && !inQuote) {
        cells.push(cur.trim()); cur = '';
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    return cells;
  };

  const headers = parseLine(lines[0]);
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const cells = parseLine(lines[i]);
    const row = {};
    headers.forEach((h, idx) => { row[h] = cells[idx] ?? ''; });
    rows.push(row);
  }
  return { headers, rows };
}

function parseTSV(content) {
  return parseCSV(content, '\t');
}

// ─────────────────────────────────────────────────────────────────────────────
// Generic column mapper
// ─────────────────────────────────────────────────────────────────────────────

const COL_PATTERNS = {
  name:      /^(name|firm|fund|fund.?name|company|investor|organization|org.?name)$/i,
  website:   /^(website|url|web|homepage|link|firm.?url|site)$/i,
  stage:     /^(stage|stages|investment.?stage|round|funding.?stage|phase)$/i,
  sector:    /^(sector|sectors|industry|industries|focus|focus.?area|vertical|theme|category)$/i,
  geography: /^(geography|geographies|location|country|countries|region|market|geo)$/i,
  check_size:/^(check.?size|ticket.?size|check|ticket|investment.?size|deal.?size|typical.?check|min.?check|max.?check|range|fund.?size|investment.?range)$/i,
  email:     /^(email|contact.?email|partner.?email|e.?mail)$/i,
  partner:   /^(partner|contact|partner.?name|contact.?name|gp|managing.?partner|lead.?partner|key.?person)$/i,
  portfolio: /^(portfolio|investments|portfolio.?companies|notable.?portfolio|companies)$/i,
};

function detectColumns(headers) {
  const map = {};
  const unmapped = [];
  for (const h of headers) {
    const hClean = h.trim();
    let matched = false;
    for (const [field, pat] of Object.entries(COL_PATTERNS)) {
      if (pat.test(hClean.replace(/\s+/g, '_'))) {
        if (!map[field]) map[field] = hClean; // first match wins
        matched = true;
        break;
      }
    }
    if (!matched) unmapped.push(hClean);
  }
  return { map, unmapped };
}

function rowToInvestor(row, colMap, source) {
  const g = (field) => (colMap[field] ? row[colMap[field]] || '' : '');

  const inv = {
    name:    g('name').trim(),
    website: g('website').trim(),
  };

  if (!inv.name) return null;

  const { min, max } = parseCheckSize(g('check_size'));

  inv.stage         = normaliseStages(g('stage'));
  inv.sector        = normaliseSectors(g('sector'));
  inv.geography     = normaliseGeo(g('geography'));
  inv.check_size_min = min;
  inv.check_size_max = max;

  const partners = [];
  if (g('partner')) {
    partners.push(...parsePartners(g('partner')));
  }
  if (g('email')) {
    // Try to attach email to first partner, or create an entry
    if (partners.length > 0) partners[0].email = g('email').trim();
    else partners.push({ email: g('email').trim() });
  }
  inv.partners = partners;
  inv.portfolio = parseArray(g('portfolio'));

  if (source) inv._source = source;

  return inv;
}

// ─────────────────────────────────────────────────────────────────────────────
// Source-specific mappers
// ─────────────────────────────────────────────────────────────────────────────

/** OpenVC CSV — "Name","Website","Investment Stages","Investment Sectors","Geographies","Ticket Size" */
function mapOpenVC(rows) {
  const OPENVC_COLS = {
    name:       'Name',
    website:    'Website',
    stage:      'Investment Stages',
    sector:     'Investment Sectors',
    geography:  'Geographies',
    check_size: 'Ticket Size',
    partner:    'Key People',
    portfolio:  'Notable Portfolio',
  };
  // Fall back to generic detection if exact columns not present
  const fallback = detectColumns(Object.keys(rows[0] || {})).map;
  const cm = {};
  for (const [field, col] of Object.entries(OPENVC_COLS)) {
    cm[field] = (rows[0] && col in rows[0]) ? col : (fallback[field] || null);
  }
  return rows.map(r => rowToInvestor(r, cm, 'openvc')).filter(Boolean);
}

/** VC Intelligence JSON — SEC EDGAR ADV filing format */
function mapVCIntel(data) {
  const list = Array.isArray(data) ? data : (data.firms || data.investors || data.data || []);
  return list.map(r => {
    if (!r) return null;
    const name = r.firm_name || r.name || r.fund_name || r.organization_name || '';
    if (!name) return null;

    const { min, max } = parseCheckSize(r.check_size || r.ticket_size || r.typical_check || '');
    return {
      name:          name.trim(),
      website:       (r.website || r.url || r.web || '').trim(),
      stage:         normaliseStages(r.investment_stages || r.stage || r.stages || r.fund_stage || ''),
      sector:        normaliseSectors(r.sector_focus || r.sectors || r.sector || r.industry || ''),
      geography:     normaliseGeo(r.geography || r.geographies || r.location || r.country || ''),
      check_size_min: min,
      check_size_max: max,
      partners:      parsePartners(r.partners || r.key_people || r.gps || ''),
      portfolio:     parseArray(r.portfolio || r.notable_portfolio || r.investments || ''),
      _source:       'vc-intel',
    };
  }).filter(Boolean);
}

/** FindFunding CSV — "Fund Name","Website","Stage","Sector","Country","Min Check","Max Check" */
function mapFindFunding(rows) {
  if (!rows.length) return [];
  const headers = Object.keys(rows[0]);
  const { map: cm } = detectColumns(headers);

  // FindFunding sometimes splits check size into two columns
  const minCol = headers.find(h => /min.?check|min.?invest|min.?ticket/i.test(h));
  const maxCol = headers.find(h => /max.?check|max.?invest|max.?ticket/i.test(h));

  return rows.map(r => {
    const inv = rowToInvestor(r, cm, 'findfunding');
    if (!inv) return null;
    if (minCol || maxCol) {
      const { min } = parseCheckSize(r[minCol] || '');
      const { max } = parseCheckSize(r[maxCol] || '');
      if (min !== null) inv.check_size_min = min;
      if (max !== null) inv.check_size_max = max;
    }
    return inv;
  }).filter(Boolean);
}

/**
 * investor-database.tsv — pitch-ops bundled database
 * Columns: name (person), title, company (firm), email, location, website, linkedin, type, source
 * Note: `company` is the firm name; `name` is the contact person.
 */
function mapInvestorDatabase(rows) {
  return rows.map(row => {
    const firm   = (row.company || '').trim();
    const person = (row.name    || '').trim();
    const type   = (row.type    || '').toLowerCase();

    // Drop only rows with no identifier at all
    if (!firm && !person) return null;

    // Determine investor display name (mirrors tsvRowsToInvestors logic)
    let investorName;
    if (firm && person)   investorName = firm;
    else if (firm)        investorName = `${firm} [firm]`;
    else                  investorName = person;

    const partner = {};
    if (person)        partner.name  = person;
    if (row.title)     partner.title = (row.title || '').trim();
    if (row.email)     partner.email = (row.email || '').trim();
    const partners = (partner.name || partner.email) ? [partner] : [];

    const stage = type === 'angel' ? ['pre-seed', 'seed'] : [];

    return {
      name:           investorName,
      website:        (row.website || '').trim(),
      stage,
      sector:         [],
      geography:      normaliseGeo(row.location || ''),
      check_size_min: null,
      check_size_max: null,
      partners,
      portfolio:      [],
      _source:        row.source || 'investor-database',
    };
  }).filter(Boolean);
}

/** pitch-ops native JSON schema — pass through with normalisation */
function mapNativeJSON(data) {
  const list = Array.isArray(data) ? data : (data.investors || []);
  return list.map(r => {
    if (!r || !r.name) return null;
    return {
      name:          r.name.trim(),
      website:       (r.website || '').trim(),
      stage:         normaliseStages(r.stage),
      sector:        normaliseSectors(r.sector),
      geography:     normaliseGeo(r.geography),
      check_size_min: r.check_size_min ?? null,
      check_size_max: r.check_size_max ?? null,
      partners:      parsePartners(r.partners),
      portfolio:     parseArray(r.portfolio),
      _source:       r._source || 'native',
    };
  }).filter(Boolean);
}

// ─────────────────────────────────────────────────────────────────────────────
// Reporter
// ─────────────────────────────────────────────────────────────────────────────

function report(label, parsed, added, skipped, total) {
  const pad = (n) => String(n).padStart(5);
  console.log(`\nSource: ${label}`);
  console.log(`  Parsed:   ${pad(parsed)} records`);
  console.log(`  Imported: ${pad(added)} new investors`);
  console.log(`  Skipped:  ${pad(skipped)} duplicates`);
  console.log(`  Total DB: ${pad(total)} investors`);
  console.log(`\nSaved → ${path.relative(ROOT, DB_PATH)}`);
}

// ─────────────────────────────────────────────────────────────────────────────
// Commands
// ─────────────────────────────────────────────────────────────────────────────

function cmdImportOpenVC(file) {
  console.log(`Importing OpenVC CSV: ${file}`);
  const content = fs.readFileSync(file, 'utf8');
  const { rows } = parseCSV(content);
  const investors = mapOpenVC(rows);
  const existing  = loadDb();
  const { merged, added, skipped } = dedup(existing, investors);
  saveDb(merged);
  report('OpenVC', rows.length, added, skipped, merged.length);
}

function cmdImportVCIntel(file) {
  console.log(`Importing VC Intelligence JSON: ${file}`);
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const investors = mapVCIntel(data);
  const existing  = loadDb();
  const { merged, added, skipped } = dedup(existing, investors);
  saveDb(merged);
  report('VC Intelligence (SEC EDGAR)', investors.length, added, skipped, merged.length);
}

function cmdImportFindFunding(file) {
  console.log(`Importing FindFunding CSV: ${file}`);
  const content = fs.readFileSync(file, 'utf8');
  const { rows } = parseCSV(content);
  const investors = mapFindFunding(rows);
  const existing  = loadDb();
  const { merged, added, skipped } = dedup(existing, investors);
  saveDb(merged);
  report('FindFunding.vc', rows.length, added, skipped, merged.length);
}

function cmdImportTSV(file) {
  console.log(`Importing TSV: ${file}`);
  const content = fs.readFileSync(file, 'utf8');
  const { headers, rows } = parseTSV(content);
  console.log(`  ✓ ${rows.length} rows, ${headers.length} columns`);
  console.log(`  Columns: ${headers.join(', ')}`);

  // Detect if this is the bundled investor-database.tsv (has 'company' + 'name' + 'type')
  const isBundled = headers.includes('company') && headers.includes('name') && headers.includes('type');
  let investors;
  if (isBundled) {
    console.log(`  Schema: investor-database (bundled)`);
    investors = mapInvestorDatabase(rows);
  } else {
    console.log(`  Schema: generic TSV (auto-detect columns)`);
    const { map: colMap, unmapped } = detectColumns(headers);
    if (unmapped.length) console.log(`  Unmapped columns: ${unmapped.join(', ')}`);
    if (!colMap.name) {
      console.error('ERROR: Could not detect a name column. Cannot import.');
      process.exit(1);
    }
    investors = rows.map(r => rowToInvestor(r, colMap, 'tsv')).filter(Boolean);
  }

  console.log(`  ✓ ${investors.length} valid investor records`);
  const existing = loadDb();
  console.log(`\nDeduplicating against ${path.basename(DB_PATH)}...`);
  console.log(`  Database: ${existing.length} existing investors`);
  const { merged, added, skipped } = dedup(existing, investors);
  saveDb(merged);

  console.log('');
  console.log('Result:');
  console.log(`  Imported: ${String(added).padStart(4)} new investors`);
  console.log(`  Skipped:  ${String(skipped).padStart(4)} duplicates`);
  console.log(`  Total DB: ${String(merged.length).padStart(4)} investors`);
  console.log(`\nSaved → ${path.relative(ROOT, DB_PATH)}`);
}

function cmdImportCSV(file) {
  const ext = path.extname(file).toLowerCase();

  // ── TSV file — delegate to dedicated handler ───────────────────────────────
  if (ext === '.tsv') {
    return cmdImportTSV(file);
  }

  // ── JSON file ──────────────────────────────────────────────────────────────
  if (ext === '.json') {
    console.log(`Detected format: JSON`);
    console.log(`Parsing: ${file}`);

    const raw  = JSON.parse(fs.readFileSync(file, 'utf8'));
    const list = Array.isArray(raw) ? raw : (raw.investors || []);

    // Sniff schema: pitch-ops native vs vc-intel style
    const sample = list[0] || {};
    const isNative = 'name' in sample && ('stage' in sample || 'sector' in sample);
    const isVCIntel = 'firm_name' in sample || 'investment_stages' in sample;

    let investors;
    if (isNative) {
      console.log(`  Schema: pitch-ops native`);
      investors = mapNativeJSON(raw);
    } else if (isVCIntel) {
      console.log(`  Schema: VC Intelligence (SEC EDGAR style)`);
      investors = mapVCIntel(raw);
    } else {
      console.log(`  Schema: generic JSON array`);
      investors = mapNativeJSON(raw);
    }

    console.log(`  ✓ ${investors.length} records loaded`);
    const existing = loadDb();
    console.log(`\nDeduplicating against ${path.basename(DB_PATH)}...`);
    console.log(`  Database: ${existing.length} existing investors`);
    const { merged, added, skipped } = dedup(existing, investors);
    saveDb(merged);
    console.log('');
    console.log(`Result:`);
    console.log(`  Imported: ${String(added).padStart(4)} new investors`);
    console.log(`  Skipped:  ${String(skipped).padStart(4)} duplicates`);
    console.log(`  Total DB: ${String(merged.length).padStart(4)} investors`);
    console.log(`\nSaved → ${path.relative(ROOT, DB_PATH)}`);
    return;
  }

  // ── CSV file ───────────────────────────────────────────────────────────────
  console.log(`Detected format: CSV`);
  console.log(`Parsing: ${file}`);

  const content = fs.readFileSync(file, 'utf8');
  const { headers, rows } = parseCSV(content);
  console.log(`  ✓ ${rows.length} rows, ${headers.length} columns`);

  const { map: colMap, unmapped } = detectColumns(headers);

  // Show column mapping
  console.log('\nColumn mapping:');
  const fieldNames = Object.keys(COL_PATTERNS);
  for (const field of fieldNames) {
    const col = colMap[field];
    console.log(`  ${field.padEnd(12)} ← ${col ? `"${col}"` : '(not detected)'}`);
  }
  if (unmapped.length) {
    console.log(`  Unmapped:    ${unmapped.map(c => `"${c}"`).join(', ')}`);
    console.log(`  Tip: rename columns or use --map field:column,... to fix`);
  }

  if (!colMap.name) {
    console.error('\nERROR: Could not detect a "name" column. Cannot import without investor names.');
    console.error('Rename your name column to one of: name, firm, fund, company, investor');
    process.exit(1);
  }

  const investors = rows.map(r => rowToInvestor(r, colMap, 'csv')).filter(Boolean);
  console.log(`\n  ✓ ${investors.length} valid investor records`);

  const existing = loadDb();
  console.log(`\nDeduplicating against ${path.basename(DB_PATH)}...`);
  console.log(`  Database: ${existing.length} existing investors`);
  const { merged, added, skipped } = dedup(existing, investors);
  saveDb(merged);

  console.log('');
  console.log('Result:');
  console.log(`  Imported: ${String(added).padStart(4)} new investors`);
  console.log(`  Skipped:  ${String(skipped).padStart(4)} duplicates`);
  console.log(`  Total DB: ${String(merged.length).padStart(4)} investors`);
  console.log(`\nSaved → ${path.relative(ROOT, DB_PATH)}`);
}

function cmdMergeAll() {
  if (!fs.existsSync(IMPORTS)) {
    console.error(`No imports directory found: ${IMPORTS}`);
    console.error('Drop your downloaded investor files into data/imports/ and re-run.');
    process.exit(1);
  }

  const files = fs.readdirSync(IMPORTS).filter(f => {
    const ext = path.extname(f).toLowerCase();
    return (ext === '.csv' || ext === '.json') && f !== '.gitkeep';
  });

  if (!files.length) {
    console.log('No import files found in data/imports/');
    console.log('Supported formats: .csv, .json');
    console.log('\nDownload free investor databases:');
    console.log('  OpenVC:        openvc.app/search → Export CSV');
    console.log('  VC Intelligence: github.com (see docs/DATA-SOURCES.md)');
    console.log('  FindFunding:   findfunding.vc → Export CSV');
    return;
  }

  console.log(`Found ${files.length} file(s) in data/imports/:`);
  files.forEach(f => console.log(`  ${f}`));

  let all = [];
  const sourceCounts = {};

  for (const file of files) {
    const filePath = path.join(IMPORTS, file);
    const ext = path.extname(file).toLowerCase();
    const base = file.toLowerCase();
    let investors = [];
    let source = 'unknown';

    try {
      if (ext === '.json') {
        const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (/vc.?intel|edgar|adv/i.test(base)) {
          source = 'vc-intel'; investors = mapVCIntel(data);
        } else {
          source = 'native-json'; investors = mapNativeJSON(data);
        }
      } else {
        const { rows } = parseCSV(fs.readFileSync(filePath, 'utf8'));
        if (/openvc/i.test(base)) {
          source = 'openvc'; investors = mapOpenVC(rows);
        } else if (/findfunding/i.test(base)) {
          source = 'findfunding'; investors = mapFindFunding(rows);
        } else {
          // Generic: detect columns
          const { map: cm } = detectColumns(Object.keys(rows[0] || {}));
          source = 'csv';
          investors = rows.map(r => rowToInvestor(r, cm, 'csv')).filter(Boolean);
        }
      }
      sourceCounts[source] = (sourceCounts[source] || 0) + investors.length;
      console.log(`  → ${file}: ${investors.length} investors (${source})`);
      all = all.concat(investors);
    } catch (err) {
      console.warn(`  ⚠ ${file}: parse error — ${err.message}`);
    }
  }

  const existing = loadDb();
  console.log(`\nMerging ${all.length} records with ${existing.length} existing...`);
  const { merged, added, skipped } = dedup(existing, all);
  saveDb(merged);

  console.log('\n── Merge complete ──────────────────────────────────');
  console.log(`  Total investors: ${merged.length}`);
  console.log(`  New this run:    ${added}`);
  console.log(`  Duplicates:      ${skipped} removed`);
  console.log('\nBy source:');
  for (const [src, count] of Object.entries(sourceCounts)) {
    console.log(`  ${src.padEnd(16)} ${count}`);
  }
  console.log(`\nSaved → ${path.relative(ROOT, DB_PATH)}`);
  console.log('\nNext: node scripts/investor-db.js query --stage seed --sector foodtech');
}

// ─────────────────────────────────────────────────────────────────────────────
// CLI entry
// ─────────────────────────────────────────────────────────────────────────────

function parseArgs(argv) {
  const args = { flags: {}, positional: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      args.flags[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
    } else {
      args.positional.push(argv[i]);
    }
  }
  return args;
}

const [,, cmd, ...rest] = process.argv;
const { flags } = parseArgs(rest);

function requireFile(flags) {
  const file = flags.file || flags.f;
  if (!file) { console.error('Usage: --file <path>'); process.exit(1); }
  if (!fs.existsSync(file)) { console.error(`File not found: ${file}`); process.exit(1); }
  return file;
}

switch (cmd) {
  case 'import-openvc':
    cmdImportOpenVC(requireFile(flags));
    break;
  case 'import-vc-intel':
    cmdImportVCIntel(requireFile(flags));
    break;
  case 'import-findfunding':
    cmdImportFindFunding(requireFile(flags));
    break;
  case 'import-tsv':
    cmdImportTSV(requireFile(flags));
    break;
  case 'import-csv':
    cmdImportCSV(requireFile(flags));
    break;
  case 'merge-all':
    cmdMergeAll();
    break;
  default:
    console.log('data-sources.js — Import investor databases into pitch-ops\n');
    console.log('Commands:');
    console.log('  import-tsv       --file investor-database.tsv  (bundled database, auto-detected)');
    console.log('  import-openvc    --file openvc-export.csv');
    console.log('  import-vc-intel  --file vc-intelligence.json');
    console.log('  import-findfunding --file findfunding.csv');
    console.log('  import-csv       --file any-file.csv  (auto-detects CSV, TSV, or JSON)');
    console.log('  merge-all                             (merges data/imports/*.{csv,json,tsv})');
    console.log('\nBundled database:');
    console.log('  1,136 investors in data/investor-database.tsv (no phone numbers, committed)');
    console.log('  node scripts/data-sources.js import-tsv --file data/investor-database.tsv');
    console.log('\nFree external sources (see docs/DATA-SOURCES.md):');
    console.log('  OpenVC        openvc.app/search → Export CSV         16,000+ investors');
    console.log('  VC Intelligence  github.com (SEC EDGAR)               6,500+ investors');
    console.log('  FindFunding   findfunding.vc → Export CSV            US/Canada seed+');
    process.exit(1);
}

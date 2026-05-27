#!/usr/bin/env node
/**
 * investor-db.js — Query layer for large investor databases (up to 10K investors)
 *
 * Usage:
 *   node scripts/investor-db.js query [--stage pre-seed] [--sector cleantech] [--geo europe]
 *   node scripts/investor-db.js stats
 *   node scripts/investor-db.js import --file path/to/investors.csv
 *   node scripts/investor-db.js export [--filter "stage:pre-seed,sector:cleantech"] [--out filtered.yml]
 *   node scripts/investor-db.js dedup-firms [--dry-run]
 *
 * Database: data/investor-database.json (use data/investor-database.example.json as template)
 * Results:  pipeline/query-results.json (max 200, sorted by relevance)
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DB_PATH = path.join(ROOT, 'data', 'investor-database.json');
const DB_TSV  = path.join(ROOT, 'data', 'investor-database.tsv');
const DB_EXAMPLE = path.join(ROOT, 'data', 'investor-database.example.json');
const PHONES_PATH = path.join(ROOT, 'data', 'investor-phones-private.json');
const PIPELINE_DIR = path.join(ROOT, 'pipeline');
const RESULTS_PATH = path.join(PIPELINE_DIR, 'query-results.json');
const MAX_RESULTS = 200;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Minimal TSV parser — splits on tabs, returns array of row objects keyed by header */
function parseTsvRows(content) {
  const lines = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split('\t').map(h => h.trim());
  return lines.slice(1).map(line => {
    const cols = line.split('\t');
    const row = {};
    headers.forEach((h, i) => { row[h] = (cols[i] || '').trim(); });
    return row;
  });
}

/** Parse a check_size string like "100K-500K", "$250K", "1M-5M" into [min, max] numbers */
function parseCheckSize(raw) {
  if (!raw || !raw.trim()) return [null, null];
  const s = raw.trim().replace(/[$,]/g, '');
  const toNum = v => {
    if (!v) return null;
    const u = v.trim().toUpperCase();
    if (u.endsWith('M')) return parseFloat(u) * 1_000_000;
    if (u.endsWith('K')) return parseFloat(u) * 1_000;
    const n = parseFloat(u);
    return isNaN(n) ? null : n;
  };
  const parts = s.split('-');
  if (parts.length >= 2) return [toNum(parts[0]), toNum(parts[1])];
  return [toNum(parts[0]), null];
}

/** Convert investor-database.tsv rows to the standard investor schema */
function tsvRowsToInvestors(rows) {
  return rows.map(row => {
    const firm   = (row.company || '').trim();
    const person = (row.name    || '').trim();
    const type   = (row.type    || '').toLowerCase();

    // Drop only rows with no identifier at all
    if (!firm && !person) return null;

    // Determine the investor display name:
    //   firm + person → firm is the entity, person goes into partners
    //   firm only     → use "Firm Name [firm]" to flag as firm-level record
    //   person only   → individual investor, person name is the entity
    let investorName;
    if (firm && person)   investorName = firm;
    else if (firm)        investorName = `${firm} [firm]`;
    else                  investorName = person;

    const partner = {};
    if (person)      partner.name  = person;
    if (row.title)   partner.title = row.title.trim();
    if (row.email)   partner.email = row.email.trim();

    // Read new columns: sector, stage, check_size
    const sector = (row.sector || '').split(/[|,]/).map(s => s.trim()).filter(Boolean);
    const stageRaw = (row.stage || '').split(/[|,]/).map(s => s.trim()).filter(Boolean);
    const stage = stageRaw.length > 0 ? stageRaw : (type === 'angel' ? ['pre-seed', 'seed'] : []);
    const [checkMin, checkMax] = parseCheckSize(row.check_size);

    return {
      name:           investorName,
      website:        (row.website || '').trim(),
      stage,
      sector,
      geography:      (row.location || '').split(',').map(s => s.trim()).filter(Boolean),
      check_size_min: checkMin,
      check_size_max: checkMax,
      partners:       (partner.name || partner.email) ? [partner] : [],
      portfolio:      [],
      _source:        row.source || 'investor-database',
    };
  }).filter(Boolean);
}

/** Coerce a value to an array of trimmed, non-empty strings */
function toArray(val) {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string' && val.trim()) return val.split(/[|,]/).map(s => s.trim()).filter(Boolean);
  return [];
}

/** Normalize fields that may be strings in JSON but should be arrays */
function normalizeInvestor(inv) {
  inv.sector = toArray(inv.sector);
  inv.stage  = toArray(inv.stage);
  if (!Array.isArray(inv.geography)) inv.geography = toArray(inv.geography);
  return inv;
}

function loadDb() {
  // 1. Use JSON database if present
  if (fs.existsSync(DB_PATH)) {
    const raw = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    const investors = (Array.isArray(raw) ? raw : raw.investors || []).map(normalizeInvestor);
    return { investors, using: '' };
  }

  // 2. Fall back to bundled TSV (converts on-the-fly, no write)
  if (fs.existsSync(DB_TSV)) {
    const rows = parseTsvRows(fs.readFileSync(DB_TSV, 'utf8'));
    const investors = tsvRowsToInvestors(rows);
    console.log(`Note: investor-database.json not found — loaded ${investors.length} investors from investor-database.tsv`);
    console.log(`Tip: node scripts/data-sources.js import-tsv --file data/investor-database.tsv  (persists to JSON)`);
    return { investors, using: ' investor-database.tsv (converted on-the-fly — run import-tsv to persist)' };
  }

  // 3. Fall back to example
  if (!fs.existsSync(DB_EXAMPLE)) {
    console.error('No database found. Create data/investor-database.json or use the example:');
    console.error('  cp data/investor-database.example.json data/investor-database.json');
    process.exit(1);
  }
  const raw = JSON.parse(fs.readFileSync(DB_EXAMPLE, 'utf8'));
  return { investors: Array.isArray(raw) ? raw : raw.investors || [], using: ' (example data — copy to data/investor-database.json to use your own)' };
}

function ensurePipelineDir() {
  if (!fs.existsSync(PIPELINE_DIR)) fs.mkdirSync(PIPELINE_DIR, { recursive: true });
}

function normalize(str) {
  return String(str || '').toLowerCase().trim();
}

function arrContains(arr, term) {
  if (!Array.isArray(arr)) return false;
  const t = normalize(term);
  return arr.some(v => normalize(v).includes(t) || t.includes(normalize(v)));
}

/**
 * Score each investor by relevance to query filters.
 * Returns 0-100 score; 0 means no match on required filters.
 *
 * Relevance tiers:
 *   +40  exact sector match
 *   +20  partial sector match
 *   +20  geography match
 *   +20  stage match
 *   +10  check_size within range (±50% of €150K default ask)
 */
function relevanceScore(inv, filters) {
  let score = 0;
  const { stage, sector, geo, askMin, askMax } = filters;

  // Sector (highest weight)
  if (sector) {
    const invSectors = (inv.sector || []).map(normalize);
    const q = normalize(sector);
    if (invSectors.includes(q)) {
      score += 40; // exact match
    } else if (invSectors.some(s => s.includes(q) || q.includes(s))) {
      score += 20; // partial match
    } else {
      return 0; // sector filter active but no match → exclude
    }
  }

  // Geography
  if (geo) {
    if (arrContains(inv.geography, geo)) {
      score += 20;
    } else {
      return 0; // geo filter active but no match → exclude
    }
  }

  // Stage
  if (stage) {
    if (arrContains(inv.stage, stage)) {
      score += 20;
    } else {
      return 0; // stage filter active but no match → exclude
    }
  }

  // Check size compatibility (bonus, not required)
  const invMin = inv.check_size_min || 0;
  const invMax = inv.check_size_max || Infinity;
  const ask = askMin || 150000;
  if (ask >= invMin && ask <= invMax) score += 10;

  // If no filters were active, give base score so all investors appear
  if (!sector && !geo && !stage) score = 50;

  return score;
}

function parseFilter(filterStr) {
  // "stage:pre-seed,sector:cleantech,geo:europe"
  const out = {};
  if (!filterStr) return out;
  for (const part of filterStr.split(',')) {
    const [k, v] = part.split(':').map(s => s.trim());
    if (k && v) out[k] = v;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

function cmdQuery(args) {
  const stage = args['--stage'] || args['-s'] || null;
  const sector = args['--sector'] || args['-S'] || null;
  const geo = args['--geo'] || args['-g'] || null;

  const { investors, using } = loadDb();
  const filters = { stage, sector, geo };

  const scored = investors
    .map(inv => ({ inv, score: relevanceScore(inv, filters) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_RESULTS);

  const results = scored.map(({ inv, score }) => ({ ...inv, _relevance: score }));

  ensurePipelineDir();
  fs.writeFileSync(RESULTS_PATH, JSON.stringify({
    query: { stage, sector, geo },
    total: results.length,
    generated: new Date().toISOString(),
    results
  }, null, 2));

  console.log(`\nQuery: stage=${stage || 'any'} | sector=${sector || 'any'} | geo=${geo || 'any'}`);
  if (using) console.log(`Note: Using${using}`);
  console.log(`Found ${results.length} investors (max ${MAX_RESULTS}):\n`);
  console.log(`${'Firm'.padEnd(30)} ${'Stage'.padEnd(20)} ${'Sector'.padEnd(25)} ${'Geo'.padEnd(20)} ${'Check (€k)'.padEnd(15)} Rel`);
  console.log('-'.repeat(115));
  for (const r of results) {
    const checkRange = r.check_size_min
      ? `${Math.round(r.check_size_min / 1000)}k–${r.check_size_max === Infinity ? '∞' : Math.round(r.check_size_max / 1000) + 'k'}`
      : '—';
    console.log(
      `${r.name.padEnd(30)} ${(r.stage || []).join('/').padEnd(20)} ${(r.sector || []).slice(0, 2).join('/').padEnd(25)} ${(r.geography || []).slice(0, 2).join('/').padEnd(20)} ${checkRange.padEnd(15)} ${r._relevance}`
    );
  }
  console.log(`\nSaved to ${path.relative(ROOT, RESULTS_PATH)}`);
}

function cmdStats(args) {
  const { investors, using } = loadDb();
  if (using) console.log(`Note: Using${using}`);

  const stageCounts = {};
  const sectorCounts = {};
  const geoCounts = {};

  for (const inv of investors) {
    for (const s of (inv.stage || [])) stageCounts[s] = (stageCounts[s] || 0) + 1;
    for (const s of (inv.sector || [])) sectorCounts[s] = (sectorCounts[s] || 0) + 1;
    for (const g of (inv.geography || [])) geoCounts[g] = (geoCounts[g] || 0) + 1;
  }

  console.log(`\n=== Investor Database Stats ===`);
  console.log(`Total investors: ${investors.length}\n`);

  console.log('By Stage:');
  Object.entries(stageCounts).sort((a, b) => b[1] - a[1])
    .forEach(([k, v]) => console.log(`  ${k.padEnd(20)} ${v}`));

  console.log('\nBy Sector (top 10):');
  Object.entries(sectorCounts).sort((a, b) => b[1] - a[1]).slice(0, 10)
    .forEach(([k, v]) => console.log(`  ${k.padEnd(20)} ${v}`));

  console.log('\nBy Geography (top 10):');
  Object.entries(geoCounts).sort((a, b) => b[1] - a[1]).slice(0, 10)
    .forEach(([k, v]) => console.log(`  ${k.padEnd(20)} ${v}`));
}

function cmdImport(args) {
  const file = args['--file'] || args['-f'];
  if (!file) { console.error('Usage: import --file <path>'); process.exit(1); }
  if (!fs.existsSync(file)) { console.error(`File not found: ${file}`); process.exit(1); }

  // Load existing DB (or start fresh)
  let existing = [];
  if (fs.existsSync(DB_PATH)) {
    existing = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    if (!Array.isArray(existing)) existing = existing.investors || [];
  }

  const ext = path.extname(file).toLowerCase();
  let incoming = [];

  if (ext === '.json') {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    incoming = Array.isArray(raw) ? raw : raw.investors || [];
  } else if (ext === '.csv') {
    incoming = parseCsv(fs.readFileSync(file, 'utf8'));
  } else {
    console.error(`Unsupported file type: ${ext} (use .json or .csv)`);
    process.exit(1);
  }

  // Dedup by name + website
  const key = inv => `${normalize(inv.name)}|${normalize(inv.website || '')}`;
  const existingKeys = new Set(existing.map(key));
  const added = [];
  const skipped = [];

  for (const inv of incoming) {
    if (existingKeys.has(key(inv))) {
      skipped.push(inv.name);
    } else {
      existing.push(inv);
      added.push(inv.name);
    }
  }

  const dataDir = path.join(ROOT, 'data');
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(existing, null, 2));

  console.log(`\nImport complete:`);
  console.log(`  Added:   ${added.length} investors`);
  console.log(`  Skipped: ${skipped.length} duplicates`);
  console.log(`  Total:   ${existing.length} in database`);
  if (added.length) console.log(`  New: ${added.slice(0, 5).join(', ')}${added.length > 5 ? '...' : ''}`);
}

function parseCsv(content) {
  const lines = content.split('\n').filter(Boolean);
  if (!lines.length) return [];
  const headers = lines[0].split(',').map(h => h.trim().toLowerCase().replace(/\s+/g, '_'));
  const investors = [];

  for (const line of lines.slice(1)) {
    if (!line.trim()) continue;
    // Simple CSV parse (handles quoted fields)
    const cols = line.match(/(".*?"|[^,]+)/g) || [];
    const inv = {};
    headers.forEach((h, i) => {
      let val = (cols[i] || '').trim().replace(/^"|"$/g, '');
      // Convert array-like fields
      if (['stage', 'sector', 'geography', 'portfolio'].includes(h)) {
        val = val ? val.split('|').map(s => s.trim()) : [];
      } else if (h === 'check_size_min' || h === 'check_size_max') {
        val = val ? parseInt(val, 10) : null;
      }
      inv[h] = val;
    });
    if (inv.name) investors.push(inv);
  }
  return investors;
}

function cmdExport(args) {
  const filterStr = args['--filter'] || args['-f'] || '';
  const outFile = args['--out'] || args['-o'];
  const filters = parseFilter(filterStr);

  const { investors, using } = loadDb();
  if (using) console.log(`Note: Using${using}`);

  const queryFilters = {
    stage: filters.stage || null,
    sector: filters.sector || null,
    geo: filters.geo || null
  };

  const filtered = investors
    .map(inv => ({ inv, score: relevanceScore(inv, queryFilters) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_RESULTS)
    .map(({ inv }) => inv);

  // Convert to investors.yml format
  const yml = buildYml(filtered);

  if (outFile) {
    fs.writeFileSync(outFile, yml);
    console.log(`Exported ${filtered.length} investors to ${outFile}`);
  } else {
    console.log(yml);
  }
}

function buildYml(investors) {
  const lines = ['investors:'];
  for (const inv of investors) {
    lines.push(`  - id: ${slugify(inv.name)}`);
    lines.push(`    firm: ${inv.name}`);
    lines.push(`    website: ${inv.website || ''}`);
    lines.push(`    stage: [${(inv.stage || []).join(', ')}]`);
    lines.push(`    sector: [${(inv.sector || []).join(', ')}]`);
    lines.push(`    geography: [${(inv.geography || []).join(', ')}]`);
    const checkStr = inv.check_size_min
      ? `"€${Math.round(inv.check_size_min / 1000)}K–€${inv.check_size_max ? Math.round(inv.check_size_max / 1000) + 'K' : '?'}"`
      : 'null';
    lines.push(`    check_size: ${checkStr}`);
    if (inv.partners && inv.partners.length) {
      lines.push(`    partners:`);
      for (const p of inv.partners) {
        lines.push(`      - name: ${p.name}`);
        if (p.email) lines.push(`        email: ${p.email}`);
      }
    }
    if (inv.portfolio && inv.portfolio.length) {
      lines.push(`    portfolio: [${inv.portfolio.slice(0, 5).join(', ')}]`);
    }
    lines.push(`    status: identified`);
    lines.push(`    fit_score: null`);
    lines.push(`    fit_grade: null`);
    lines.push('');
  }
  return lines.join('\n');
}

function slugify(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// ---------------------------------------------------------------------------
// Firm deduplication
// ---------------------------------------------------------------------------

// Common aliases — maps variant spellings to a canonical key
const FIRM_ALIASES = {
  'a16z': 'andreessen-horowitz',
  'andreessen horowitz': 'andreessen-horowitz',
  'y combinator': 'y-combinator',
  'yc': 'y-combinator',
  'google ventures': 'gv',
  'sequoia': 'sequoia-capital',
  'kpcb': 'kleiner-perkins',
  'kleiner perkins caufield byers': 'kleiner-perkins',
  'kleiner perkins caufield & byers': 'kleiner-perkins',
  'new enterprise associates': 'nea',
  'first round': 'first-round-capital',
};

// Suffixes that don't distinguish firms — stripped before comparison
const VC_SUFFIX_RE = /\b(capital|ventures|venture|vc|fund|funds|partners|group|investments|investment|management|equity|growth)\b/g;

function normalizeFirmName(name) {
  let n = String(name || '').toLowerCase().trim();
  n = n.replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  // Check aliases before and after suffix stripping — catches both "a16z" and "Sequoia Capital"
  const pre = FIRM_ALIASES[n] || FIRM_ALIASES[n.replace(/\s+/g, '-')];
  if (pre) return pre;
  const stripped = n.replace(VC_SUFFIX_RE, '').replace(/\s+/g, ' ').trim();
  const post = FIRM_ALIASES[stripped] || FIRM_ALIASES[stripped.replace(/\s+/g, '-')];
  if (post) return post;
  return stripped || n;
}

function cmdDedupFirms(args) {
  const dryRun = args['--dry-run'] || false;
  const { investors, using } = loadDb();
  if (using) console.log(`Note: Using${using}`);

  // Group investors by normalized firm name
  const groups = new Map(); // normalizedKey → investor[]
  for (const inv of investors) {
    const key = normalizeFirmName(inv.name || inv.firm || '');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(inv);
  }

  let dupGroupCount = 0;
  let dupEntryCount = 0;
  const report = [];

  for (const [key, group] of groups) {
    if (group.length <= 1) continue;
    dupGroupCount++;

    // Primary = highest data_quality_score, then most recently updated
    group.sort((a, b) => {
      const qa = typeof a.data_quality_score === 'number' ? a.data_quality_score : 0;
      const qb = typeof b.data_quality_score === 'number' ? b.data_quality_score : 0;
      if (qb !== qa) return qb - qa;
      const da = new Date(a.updated_at || a.created_at || 0).getTime();
      const db = new Date(b.updated_at || b.created_at || 0).getTime();
      return db - da;
    });

    const primary = group[0];
    const primaryId = primary.id || slugify(primary.name || primary.firm || key);
    const primaryLabel = primary.name || primary.firm || primaryId;

    report.push(`\nFirm group: "${key}" (${group.length} entries)`);
    report.push(`  ✓ Primary: ${primaryLabel} [id: ${primaryId}] quality=${primary.data_quality_score ?? 'n/a'}`);

    for (let i = 1; i < group.length; i++) {
      const dup = group[i];
      const dupId = dup.id || slugify(dup.name || dup.firm || '');
      if (!dryRun) dup.duplicate_of = primaryId;
      dupEntryCount++;
      report.push(`  → Duplicate: ${dup.name || dup.firm} [id: ${dupId}] ${dryRun ? '(dry-run, not written)' : `marked duplicate_of: ${primaryId}`}`);
    }
  }

  if (dupGroupCount === 0) {
    console.log('\nNo duplicate firms found. Database is clean.');
    return;
  }

  report.forEach(l => console.log(l));

  if (dryRun) {
    console.log(`\n[DRY RUN] ${dupGroupCount} firm group(s) with ${dupEntryCount} duplicate(s) found. No changes written.`);
    console.log('Remove --dry-run to apply changes.');
    return;
  }

  // Write back only if using real DB (not example)
  if (!fs.existsSync(DB_PATH)) {
    console.log('\nNote: Example database — changes not written. Copy to data/investor-database.json first.');
    return;
  }

  const raw = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  // Replace investor list in-place preserving any top-level metadata
  if (Array.isArray(raw)) {
    fs.writeFileSync(DB_PATH, JSON.stringify(investors, null, 2), 'utf8');
  } else {
    fs.writeFileSync(DB_PATH, JSON.stringify({ ...raw, investors }, null, 2), 'utf8');
  }

  console.log(`\nDone: ${dupGroupCount} firm group(s), ${dupEntryCount} duplicate(s) marked with duplicate_of.`);
  console.log('Tip: run `node scripts/investor-db.js stats` to verify, then remove duplicates from investors.yml manually.');
}

function cmdPhoneLookup(args) {
  const name  = args['--name']  || args['-n'] || null;
  const email = args['--email'] || args['-e'] || null;

  if (!name && !email) {
    console.error('Usage: phone-lookup --name "Investor Name"  OR  --email investor@firm.com');
    process.exit(1);
  }

  if (!fs.existsSync(PHONES_PATH)) {
    console.log('Phone data not available. This file is local-only and not shipped with the repo.');
    return;
  }

  const phones = JSON.parse(fs.readFileSync(PHONES_PATH, 'utf8'));
  const query = normalize(email || name);

  // Try exact match on email key, then name key, then partial name scan
  let result = null;
  if (email && phones[email]) {
    result = phones[email];
  } else if (name && phones[name]) {
    result = phones[name];
  } else {
    // Case-insensitive scan over all keys
    const key = Object.keys(phones).find(k => normalize(k) === query);
    if (key) result = phones[key];
  }

  if (!result) {
    console.log(`No phone found for: ${email || name}`);
    return;
  }

  const display = typeof result === 'object' ? JSON.stringify(result, null, 2) : result;
  console.log(`Phone record for "${email || name}":\n${display}`);
}

// ---------------------------------------------------------------------------
// Arg parser
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const args = {};
  let i = 0;
  while (i < argv.length) {
    if (argv[i].startsWith('--') || argv[i].startsWith('-')) {
      const key = argv[i];
      const next = argv[i + 1];
      if (next && !next.startsWith('-')) {
        args[key] = next;
        i += 2;
      } else {
        args[key] = true;
        i++;
      }
    } else {
      i++;
    }
  }
  return args;
}

// ---------------------------------------------------------------------------
// CLI entry
// ---------------------------------------------------------------------------

const [,, cmd, ...rest] = process.argv;
const args = parseArgs(rest);

switch (cmd) {
  case 'query':
    cmdQuery(args);
    break;
  case 'stats':
    cmdStats(args);
    break;
  case 'import':
    cmdImport(args);
    break;
  case 'export':
    cmdExport(args);
    break;
  case 'dedup-firms':
    cmdDedupFirms(args);
    break;
  case 'phone-lookup':
    cmdPhoneLookup(args);
    break;
  default:
    console.error('Commands: query | stats | import | export | dedup-firms | phone-lookup');
    console.error('');
    console.error('Examples:');
    console.error('  node scripts/investor-db.js query --stage pre-seed --sector cleantech --geo europe');
    console.error('  node scripts/investor-db.js stats');
    console.error('  node scripts/investor-db.js import --file my-investors.csv');
    console.error('  node scripts/investor-db.js export --filter "stage:pre-seed,sector:cleantech" --out filtered.yml');
    console.error('  node scripts/investor-db.js dedup-firms [--dry-run]');
    console.error('  node scripts/investor-db.js phone-lookup --name "Jane Smith"');
    console.error('  node scripts/investor-db.js phone-lookup --email jane@firm.com');
    process.exit(1);
}

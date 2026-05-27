#!/usr/bin/env node
/**
 * outcome-tracker.js — Outreach outcome logging + pattern analysis
 *
 * Commands:
 *   log <id> <status> [notes]   — record outcome for an investor
 *   analyze                     — show reply patterns + recommendations
 *   status <id>                 — show one investor's outcome
 *   list                        — list all logged outcomes
 *
 * Valid statuses:
 *   no_response | replied | meeting_booked | follow_up_requested | passed | term_sheet
 */

const fs   = require('fs');
const path = require('path');

const ROOT         = path.resolve(__dirname, '..');
const OUTCOMES_FILE = path.join(ROOT, 'pipeline', 'outcomes.json');
const INVESTORS_YML = path.join(ROOT, 'investors.yml');
const REPORTS_DIR   = path.join(ROOT, 'reports');
const DRAFTS_DIR    = path.join(ROOT, 'outreach', 'drafts');

const VALID_STATUSES = ['no_response','replied','meeting_booked','follow_up_requested','passed','term_sheet'];

// Status → investors.yml pipeline status mapping
const STATUS_TO_PIPELINE = {
  replied:             'replied',
  meeting_booked:      'meeting_scheduled',
  term_sheet:          'term_sheet',
  passed:              'closed_lost',
  follow_up_requested: 'outreach_sent',
  no_response:         'outreach_sent'
};

// --- Helpers ---

function readOutcomes() {
  if (!fs.existsSync(OUTCOMES_FILE)) return {};
  try { return JSON.parse(fs.readFileSync(OUTCOMES_FILE, 'utf8')); } catch (_) { return {}; }
}

function writeOutcomes(data) {
  fs.mkdirSync(path.dirname(OUTCOMES_FILE), { recursive: true });
  fs.writeFileSync(OUTCOMES_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function readInvestors() {
  if (!fs.existsSync(INVESTORS_YML)) return [];
  const raw = fs.readFileSync(INVESTORS_YML, 'utf8');
  const investors = [];
  let current = null;
  for (const line of raw.split('\n')) {
    if (line.trim().startsWith('- id:')) {
      if (current) investors.push(current);
      current = { id: line.trim().replace('- id:', '').trim() };
    } else if (current && line.includes(':')) {
      const m = line.match(/^\s+(\w+):\s*(.+)/);
      if (m) current[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
  if (current) investors.push(current);
  return investors;
}

function readRankingTsv() {
  if (!fs.existsSync(REPORTS_DIR)) return {};
  const files = fs.readdirSync(REPORTS_DIR)
    .filter(f => f.startsWith('investor-ranking') && f.endsWith('.tsv'))
    .sort().reverse();
  if (!files.length) return {};
  const lines = fs.readFileSync(path.join(REPORTS_DIR, files[0]), 'utf8').trim().split('\n');
  const out = {};
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split('\t');
    out[cols[1]] = { thesis: parseInt(cols[5]) || 0, score: parseInt(cols[3]) || 0, grade: cols[4] };
  }
  return out;
}

function latestEmailFile(id) {
  if (!fs.existsSync(DRAFTS_DIR)) return null;
  const files = fs.readdirSync(DRAFTS_DIR)
    .filter(f => f.startsWith(id + '-email') && f.endsWith('.md'))
    .sort().reverse();
  return files.length ? path.join(DRAFTS_DIR, files[0]) : null;
}

function emailSentDate(id) {
  const f = latestEmailFile(id);
  if (!f) return null;
  const m = path.basename(f).match(/(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
}

function daysBetween(fromStr, toStr) {
  if (!fromStr) return null;
  const from = new Date(fromStr);
  const to   = new Date(toStr);
  return Math.round((to - from) / 86400000);
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function emailHasPortfolioRef(id) {
  const f = latestEmailFile(id);
  if (!f || !fs.existsSync(f)) return false;
  const content = fs.readFileSync(f, 'utf8');
  // Look for the quality comment appended by /outreach-gen
  const m = content.match(/Portfolio ref:\s*([^\-\n]+)/i);
  if (!m) return false;
  const ref = m[1].trim();
  return ref.length > 0 && ref.toLowerCase() !== 'none' && ref !== '—';
}

function updateYmlStatus(id, newStatus) {
  if (!fs.existsSync(INVESTORS_YML)) return;
  let raw = fs.readFileSync(INVESTORS_YML, 'utf8');
  // Find the block for this id and update status field
  const blockRegex = new RegExp(`(  - id: ${id}[\\s\\S]*?)(?=  - id: |$)`);
  const m = raw.match(blockRegex);
  if (!m) return;
  const updated = m[1].replace(/(\s+status:\s*)(\S+)/, `$1${newStatus}`);
  raw = raw.replace(m[1], updated);
  fs.writeFileSync(INVESTORS_YML, raw, 'utf8');
}

// --- Commands ---

function cmdLog(id, status, notes, warmIntro) {
  if (!id || !status) {
    console.error('Usage: node outcome-tracker.js log <investor-id> <status> [--warm-intro yes|no] [notes]');
    process.exit(1);
  }
  if (!VALID_STATUSES.includes(status)) {
    console.error(`Invalid status: "${status}"`);
    console.error(`Valid: ${VALID_STATUSES.join(' | ')}`);
    process.exit(1);
  }

  const investors = readInvestors();
  const inv = investors.find(i => i.id === id);
  if (!inv) {
    console.error(`Investor not found: ${id}`);
    process.exit(1);
  }

  const outcomes = readOutcomes();
  const sentDate = emailSentDate(id);
  const loggedDate = today();
  const daysToResponse = daysBetween(sentDate, loggedDate);

  outcomes[id] = {
    status,
    logged: loggedDate,
    sent_date: sentDate || null,
    days_to_response: daysToResponse,
    warm_intro: warmIntro !== undefined ? warmIntro : null,
    notes: notes || ''
  };

  writeOutcomes(outcomes);

  // Sync investors.yml pipeline status for meaningful outcomes
  const pipelineStatus = STATUS_TO_PIPELINE[status];
  if (['replied','meeting_booked','term_sheet','passed'].includes(status)) {
    updateYmlStatus(id, pipelineStatus);
  }

  const emoji = { replied:'↩', meeting_booked:'📅', follow_up_requested:'🔁', passed:'✗', term_sheet:'🎉', no_response:'·' }[status] || '·';
  const daysStr = daysToResponse !== null ? ` (${daysToResponse}d)` : '';
  const warmStr = warmIntro === true ? ' · warm intro' : warmIntro === false ? ' · cold' : '';
  console.log(`${emoji}  ${inv.firm || id} → ${status}${daysStr}${warmStr}`);
  if (pipelineStatus && ['replied','meeting_booked','term_sheet','passed'].includes(status)) {
    console.log(`   investors.yml updated → ${pipelineStatus}`);
  }
}

function cmdAnalyze() {
  const outcomes = readOutcomes();
  const entries  = Object.entries(outcomes);

  if (entries.length === 0) {
    console.log('No outcomes logged yet. Use: node outcome-tracker.js log <id> <status>');
    return;
  }

  const investors = readInvestors();
  const rankings  = readRankingTsv();

  const POSITIVE = new Set(['replied','meeting_booked','follow_up_requested','term_sheet']);
  const MEETING  = new Set(['meeting_booked','term_sheet']);

  const replied    = entries.filter(([,o]) => POSITIVE.has(o.status));
  const meetings   = entries.filter(([,o]) => MEETING.has(o.status));
  const termSheets = entries.filter(([,o]) => o.status === 'term_sheet');
  const contacted  = entries.length;

  const replyRate   = contacted ? Math.round(replied.length / contacted * 100) : 0;
  const meetingRate = contacted ? Math.round(meetings.length / contacted * 100) : 0;

  // Avg response time for replied
  const responseTimes = replied.map(([,o]) => o.days_to_response).filter(d => d !== null && d >= 0);
  const avgDays = responseTimes.length
    ? Math.round(responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length)
    : null;

  function getInv(id) { return investors.find(i => i.id === id) || {}; }
  function getRank(id) { return rankings[id] || {}; }

  // Pattern: avg thesis score for replied vs silent
  function avgThesisScore(ids) {
    const scores = ids.map(id => getRank(id).thesis || 0).filter(s => s > 0);
    return scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  }

  const repliedIds  = replied.map(([id]) => id);
  const silentIds   = entries.filter(([,o]) => o.status === 'no_response').map(([id]) => id);

  const avgThesisReplied = avgThesisScore(repliedIds);
  const avgThesisSilent  = avgThesisScore(silentIds);

  // Pattern: pre-seed specialists among replied
  const repliedPreSeed = repliedIds.filter(id => {
    const inv = getInv(id);
    return inv.stage && inv.stage.includes('pre-seed');
  });

  // Pattern: Baltic geography among replied
  const repliedBaltic = repliedIds.filter(id => {
    const inv = getInv(id);
    return inv.geography && /balti|nordics|cee|latvia|estonia|lithuania/i.test(inv.geography);
  });

  // Pattern: portfolio reference → reply rate
  const withPortfolioRef = entries.filter(([id]) => emailHasPortfolioRef(id));
  const withoutPortfolioRef = entries.filter(([id]) => !emailHasPortfolioRef(id));
  const withRefReplied = withPortfolioRef.filter(([,o]) => POSITIVE.has(o.status));
  const withoutRefReplied = withoutPortfolioRef.filter(([,o]) => POSITIVE.has(o.status));
  const refReplyRate = withPortfolioRef.length
    ? Math.round(withRefReplied.length / withPortfolioRef.length * 100) : null;
  const noRefReplyRate = withoutPortfolioRef.length
    ? Math.round(withoutRefReplied.length / withoutPortfolioRef.length * 100) : null;

  // Passed reasons
  const passedWithNotes = entries
    .filter(([,o]) => o.status === 'passed' && o.notes)
    .map(([id, o]) => `  ${getInv(id).firm || id}: "${o.notes}"`);

  // Warm vs cold split
  const warmEntries  = entries.filter(([,o]) => o.warm_intro === true);
  const coldEntries  = entries.filter(([,o]) => o.warm_intro === false);
  const noDataEntries = entries.filter(([,o]) => o.warm_intro === null);
  const warmReplied  = warmEntries.filter(([,o]) => POSITIVE.has(o.status));
  const coldReplied  = coldEntries.filter(([,o]) => POSITIVE.has(o.status));
  const warmRate     = warmEntries.length ? Math.round(warmReplied.length / warmEntries.length * 100) : null;
  const coldRate     = coldEntries.length ? Math.round(coldReplied.length / coldEntries.length * 100) : null;

  // --- Output ---
  console.log('\nOUTREACH PERFORMANCE');
  console.log('─'.repeat(50));
  const sentStr      = `Contacted: ${contacted}`;
  const repliedStr   = `Replied: ${replied.length} (${replyRate}%)`;
  const meetingStr   = `Meetings: ${meetings.length} (${meetingRate}%)`;
  const tsStr        = termSheets.length ? `  Term Sheets: ${termSheets.length}` : '';
  console.log(`${sentStr}  |  ${repliedStr}  |  ${meetingStr}${tsStr}`);
  if (avgDays !== null) console.log(`Avg response time: ${avgDays} day${avgDays !== 1 ? 's' : ''}`);

  console.log('\nIMPORTANT: Correlation ≠ causation. Reply patterns may reflect:');
  console.log('  - Investor timing and fund cycle (not email quality)');
  console.log('  - Warm intros vs cold outreach (track this separately with --warm-intro)');
  console.log('  - Market trends favoring your sector');
  console.log('  - Founder background and credibility');
  if (entries.length < 20) {
    console.log(`For reliable patterns, log at least 20 outcomes (you have ${entries.length}).`);
  }

  if (warmEntries.length + coldEntries.length > 0) {
    console.log('\nWARM vs COLD OUTREACH:');
    if (warmEntries.length > 0) {
      console.log(`  Warm intro: ${warmEntries.length} contacted → ${warmReplied.length} replied (${warmRate}%)`);
    }
    if (coldEntries.length > 0) {
      console.log(`  Cold:       ${coldEntries.length} contacted → ${coldReplied.length} replied (${coldRate}%)`);
    }
    if (noDataEntries.length > 0) {
      console.log(`  No data:    ${noDataEntries.length} (log with --warm-intro yes/no to track)`);
    }
  } else {
    console.log('\nWARM vs COLD: No data yet. Add --warm-intro yes/no when logging outcomes.');
  }

  if (entries.length < 3) {
    console.log('\n(Log 3+ outcomes for pattern analysis)');
    return;
  }

  console.log('\nPATTERNS IN REPLIES:');
  if (avgThesisReplied !== null) {
    const diff = avgThesisSilent !== null ? ` vs ${avgThesisSilent}/30 silent` : '';
    console.log(`  - Avg thesis score of replied investors: ${avgThesisReplied}/30${diff}`);
  }
  if (repliedIds.length) {
    if (repliedPreSeed.length === repliedIds.length) {
      console.log(`  - All ${repliedIds.length} replied investors were pre-seed specialists`);
    } else if (repliedPreSeed.length > 0) {
      console.log(`  - ${repliedPreSeed.length}/${repliedIds.length} replied investors do pre-seed`);
    }
    if (repliedBaltic.length > 0) {
      console.log(`  - ${repliedBaltic.length}/${repliedIds.length} replies had Baltic/Nordic focus`);
    }
  }
  if (refReplyRate !== null && noRefReplyRate !== null) {
    console.log(`  - Emails with portfolio company ref: ${refReplyRate}% reply rate`);
    console.log(`  - Emails without portfolio company ref: ${noRefReplyRate}% reply rate`);
  }

  if (passedWithNotes.length) {
    console.log('\nPASSED — REASONS:');
    console.log(passedWithNotes.join('\n'));
  }

  console.log('\nRECOMMENDATIONS:');
  const recs = [];
  if (avgThesisReplied !== null && avgThesisSilent !== null && avgThesisReplied > avgThesisSilent + 3) {
    recs.push(`Prioritize investors with thesis score > ${avgThesisReplied - 2}/30`);
  }
  if (refReplyRate !== null && noRefReplyRate !== null && refReplyRate > noRefReplyRate + 10) {
    recs.push(`Always reference specific portfolio companies (${refReplyRate}% vs ${noRefReplyRate}% reply rate)`);
  }
  if (repliedBaltic.length === repliedIds.length && repliedIds.length >= 2) {
    recs.push('Baltic/Nordic angle is your strongest hook — lead with it');
  }
  if (repliedPreSeed.length === repliedIds.length && repliedIds.length >= 2) {
    recs.push('Focus exclusively on pre-seed specialists — generalists are not converting');
  }
  if (avgDays !== null && avgDays <= 3) {
    recs.push(`Response window is ${avgDays}d — follow up at day ${avgDays + 4} if no reply`);
  }
  if (warmRate !== null && coldRate !== null && warmEntries.length >= 2 && coldEntries.length >= 2) {
    if (warmRate > coldRate + 15) {
      recs.push(`Warm intros convert at ${warmRate}% vs ${coldRate}% cold — prioritize intro requests`);
    } else if (coldRate > warmRate - 5) {
      recs.push(`Cold outreach converting at ${coldRate}% — your emails are working without warm intros`);
    }
  }
  if (!recs.length) recs.push('Log more outcomes (aim for 20+) for actionable recommendations');
  recs.forEach(r => console.log(`  - ${r}`));
  console.log('');
}

function cmdStatus(id) {
  const outcomes = readOutcomes();
  const o = outcomes[id];
  if (!o) { console.log(`No outcome logged for: ${id}`); return; }
  const investors = readInvestors();
  const inv = investors.find(i => i.id === id) || { firm: id };
  console.log(`\n${inv.firm} (${id})`);
  console.log(`  Status: ${o.status}`);
  console.log(`  Logged: ${o.logged}`);
  if (o.days_to_response !== null) console.log(`  Days to response: ${o.days_to_response}`);
  if (o.warm_intro !== null && o.warm_intro !== undefined) console.log(`  Warm intro: ${o.warm_intro ? 'yes' : 'no'}`);
  if (o.notes) console.log(`  Notes: ${o.notes}`);
}

function cmdList() {
  const outcomes = readOutcomes();
  const entries = Object.entries(outcomes);
  if (!entries.length) { console.log('No outcomes logged.'); return; }

  const investors = readInvestors();
  const byStatus = {};
  for (const s of VALID_STATUSES) byStatus[s] = [];
  for (const [id, o] of entries) {
    const inv = investors.find(i => i.id === id);
    (byStatus[o.status] || []).push({ id, firm: inv ? inv.firm : id, o });
  }

  const icons = { term_sheet:'🎉', meeting_booked:'📅', replied:'↩', follow_up_requested:'🔁', passed:'✗', no_response:'·' };
  for (const s of VALID_STATUSES) {
    if (!byStatus[s].length) continue;
    console.log(`\n${icons[s] || '·'} ${s.toUpperCase().replace(/_/g,' ')} (${byStatus[s].length})`);
    for (const { firm, o } of byStatus[s]) {
      const dStr = o.days_to_response !== null ? ` · ${o.days_to_response}d` : '';
      const wStr = o.warm_intro === true ? ' · warm' : o.warm_intro === false ? ' · cold' : '';
      const nStr = o.notes ? ` · "${o.notes}"` : '';
      console.log(`   ${firm}${dStr}${wStr}${nStr}`);
    }
  }
  console.log('');
}

// --- Entry point ---

const [,, cmd, ...args] = process.argv;

if (cmd === 'log') {
  const [id, status, ...rest] = args;
  // Extract --warm-intro yes|no flag from remaining args
  let warmIntro = null;
  const wiIdx = rest.findIndex(a => a === '--warm-intro');
  const restFiltered = [...rest];
  if (wiIdx !== -1 && rest[wiIdx + 1]) {
    const val = rest[wiIdx + 1].toLowerCase();
    warmIntro = val === 'yes' ? true : val === 'no' ? false : null;
    restFiltered.splice(wiIdx, 2);
  }
  cmdLog(id, status, restFiltered.join(' ').trim(), warmIntro);
} else if (cmd === 'analyze') {
  cmdAnalyze();
} else if (cmd === 'status') {
  cmdStatus(args[0]);
} else if (cmd === 'list') {
  cmdList();
} else {
  console.log(`pitch-ops outcome-tracker

Commands:
  log <id> <status> [--warm-intro yes|no] [notes]
  analyze
  status <id>
  list

Valid statuses: ${VALID_STATUSES.join(' | ')}

Flags:
  --warm-intro yes   Track as warm intro (used in warm vs cold analysis)
  --warm-intro no    Track as cold outreach`);
}

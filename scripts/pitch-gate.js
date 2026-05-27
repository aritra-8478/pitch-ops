#!/usr/bin/env node
/**
 * pitch-gate.js — Pitch quality gate
 * Checks if pitch.md meets minimum quality before outreach.
 * Reads cached score from config/pitch-score.json (written by /pitch-eval).
 * Re-evaluation is only required when pitch.md content changes.
 *
 * Exit codes:
 *   0  — PASS    score >= 75, proceed silently
 *   1  — NO_EVAL no cache found, must run /pitch-eval first
 *   2  — STALE   pitch.md changed since last eval, re-run /pitch-eval
 *   3  — BLOCKED score < 60, outreach blocked
 *   4  — WARN    score 60-74, outreach allowed with warning
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT       = path.resolve(__dirname, '..');
const PITCH_MD   = path.join(ROOT, 'pitch.md');
const SCORE_FILE = path.join(ROOT, 'config', 'pitch-score.json');

function hashFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  return crypto.createHash('md5').update(content).digest('hex');
}

function loadCache() {
  if (!fs.existsSync(SCORE_FILE)) return null;
  try { return JSON.parse(fs.readFileSync(SCORE_FILE, 'utf8')); }
  catch (_) { return null; }
}

// ------------------------------------------------------------------
// Subcommand: print-hash (used by /pitch-eval to get hash before writing)
// ------------------------------------------------------------------
if (process.argv[2] === 'print-hash') {
  if (!fs.existsSync(PITCH_MD)) { console.log('NO_PITCH'); process.exit(1); }
  console.log(hashFile(PITCH_MD));
  process.exit(0);
}

// ------------------------------------------------------------------
// Default: run the gate check
// ------------------------------------------------------------------
if (!fs.existsSync(PITCH_MD)) {
  console.log('NO_PITCH: pitch.md not found. Create it before running outreach.');
  process.exit(1);
}

const currentHash = hashFile(PITCH_MD);
const cache       = loadCache();

if (!cache) {
  console.log([
    'NO_EVAL: No pitch evaluation found.',
    'Run /pitch-eval first to unlock outreach generation.'
  ].join('\n'));
  process.exit(1);
}

if (cache.pitch_hash !== currentHash) {
  console.log([
    `STALE: pitch.md has changed since last evaluation (score was ${cache.pitch_score}/100).`,
    'Run /pitch-eval to refresh before generating outreach.'
  ].join('\n'));
  process.exit(2);
}

const score = cache.pitch_score;
const gaps  = Array.isArray(cache.gaps) ? cache.gaps : [];

// Section scores → derive weak sections for display (supplement gaps)
const sections = cache.section_scores || {};
const weakSections = Object.entries(sections)
  .filter(([, v]) => v < 60)
  .sort(([, a], [, b]) => a - b)
  .map(([k, v]) => {
    const label = k.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    return `${label}: ${v}/100`;
  });

// Combine: prefer gap descriptions (richer), fall back to weak sections
const issues = gaps.length ? gaps : weakSections;

if (score < 60) {
  const lines = [
    `BLOCKED: Your pitch scores ${score}/100. Fix these issues before outreach:`,
    ...issues.slice(0, 4).map(g => `  - ${g}`),
    '',
    'Run /pitch-eval after fixing to unlock outreach.'
  ];
  console.log(lines.join('\n'));
  process.exit(3);
}

if (score < 75) {
  const lines = [
    `WARN: Your pitch scores ${score}/100. Outreach will proceed but consider fixing:`,
    ...issues.slice(0, 2).map(g => `  - ${g}`),
    'Stronger pitches get higher reply rates.'
  ];
  console.log(lines.join('\n'));
  process.exit(4);
}

// score >= 75 — pass
console.log(`PASS: Pitch score ${score}/100 — outreach unlocked.`);
process.exit(0);

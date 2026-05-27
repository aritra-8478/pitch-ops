#!/usr/bin/env node
/**
 * batch-progress.js — Persistent batch checkpoint manager
 * Survives Claude session limits by writing state after every investor phase.
 *
 * Usage:
 *   node scripts/batch-progress.js init   [--total N] [--ids "id1,id2,..."]
 *   node scripts/batch-progress.js status
 *   node scripts/batch-progress.js complete <investor-id> <phase>
 *   node scripts/batch-progress.js fail    <investor-id> <phase> "<reason>"
 *   node scripts/batch-progress.js pending           # prints uncompleted IDs
 *   node scripts/batch-progress.js resume            # prints next batch summary
 *   node scripts/batch-progress.js reset             # clears progress file
 *
 * Phases: researched | scored | pdf | email | done
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PIPELINE_DIR = path.join(ROOT, 'pipeline');
const PROGRESS_FILE = path.join(PIPELINE_DIR, 'batch-progress.json');

const PHASES = ['researched', 'scored', 'pdf', 'email', 'done'];

// ---------------------------------------------------------------------------
// File I/O
// ---------------------------------------------------------------------------

function ensureDir() {
  if (!fs.existsSync(PIPELINE_DIR)) fs.mkdirSync(PIPELINE_DIR, { recursive: true });
}

function load() {
  if (!fs.existsSync(PROGRESS_FILE)) return null;
  try { return JSON.parse(fs.readFileSync(PROGRESS_FILE, 'utf8')); }
  catch { return null; }
}

function save(data) {
  ensureDir();
  fs.writeFileSync(PROGRESS_FILE, JSON.stringify(data, null, 2));
}

function requireBatch() {
  const b = load();
  if (!b) { console.error('No active batch. Run: node scripts/batch-progress.js init'); process.exit(1); }
  return b;
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

function cmdInit(args) {
  const totalArg = args['--total'];
  const idsArg = args['--ids'];

  let pending = [];
  if (idsArg) {
    pending = idsArg.split(',').map(s => s.trim()).filter(Boolean);
  }

  const existing = load();
  if (existing && existing.pending.length > 0) {
    console.log(`Active batch already exists: ${existing.batch_id}`);
    console.log(`  ${existing.completed.length}/${existing.total} complete, ${existing.pending.length} pending`);
    console.log('Use "resume" to continue or "reset" to start fresh.');
    process.exit(0);
  }

  const today = new Date().toISOString().slice(0, 10);
  const batch = {
    batch_id: `batch-${today}`,
    started: new Date().toISOString(),
    last_updated: new Date().toISOString(),
    total: totalArg ? parseInt(totalArg, 10) : pending.length,
    completed: [],
    pending,
    failed: [],
    current_phase_per_investor: {}
  };

  save(batch);
  console.log(`Batch initialized: ${batch.batch_id}`);
  console.log(`  Total: ${batch.total} | Pending: ${pending.length}`);
}

function cmdStatus() {
  const b = requireBatch();

  const done = b.completed.length;
  const total = b.total || b.completed.length + b.pending.length + b.failed.length;
  const remaining = b.pending.length;
  const failed = b.failed.length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  // Estimate sessions: assume ~10 investors per session
  const INVESTORS_PER_SESSION = 10;
  const sessionsLeft = Math.ceil(remaining / INVESTORS_PER_SESSION);

  console.log(`\nBatch: ${b.batch_id}`);
  console.log(`Started:  ${b.started.slice(0, 16).replace('T', ' ')}`);
  console.log(`Updated:  ${b.last_updated.slice(0, 16).replace('T', ' ')}`);
  console.log(`\nProgress: ${done}/${total} complete (${pct}%)`);
  console.log(`  Pending:   ${remaining}`);
  console.log(`  Failed:    ${failed}`);

  if (failed > 0) {
    console.log('\nFailed investors:');
    for (const f of b.failed) {
      console.log(`  ✗ ${f.id.padEnd(30)} phase:${f.phase} — ${f.reason}`);
    }
  }

  if (remaining > 0) {
    const nextBatch = b.pending.slice(0, INVESTORS_PER_SESSION);
    console.log(`\nNext session will process: ${nextBatch.join(', ')}`);
    console.log(`Estimated sessions remaining: ${sessionsLeft}`);
  } else if (done === total) {
    console.log('\n✓ Batch complete!');
  }

  // Phase breakdown
  const phaseCounts = {};
  for (const p of PHASES) phaseCounts[p] = 0;
  for (const [, phase] of Object.entries(b.current_phase_per_investor)) {
    if (phaseCounts[phase] !== undefined) phaseCounts[phase]++;
  }
  const phaseStr = PHASES.filter(p => phaseCounts[p] > 0).map(p => `${p}:${phaseCounts[p]}`).join(' ');
  if (phaseStr) console.log(`\nPhase breakdown: ${phaseStr}`);
}

function cmdComplete(id, phase) {
  if (!id || !phase) { console.error('Usage: complete <id> <phase>'); process.exit(1); }
  if (!PHASES.includes(phase)) { console.error(`Invalid phase. Use: ${PHASES.join(' | ')}`); process.exit(1); }

  const b = requireBatch();

  // Move from pending to completed if phase is "done"
  if (phase === 'done') {
    const idx = b.pending.indexOf(id);
    if (idx !== -1) b.pending.splice(idx, 1);
    if (!b.completed.includes(id)) b.completed.push(id);
    // Remove from failed if it was there
    b.failed = b.failed.filter(f => f.id !== id);
  }

  b.current_phase_per_investor[id] = phase;
  b.last_updated = new Date().toISOString();
  save(b);
  console.log(`${id} → ${phase} (${b.completed.length}/${b.total || '?'} done)`);
}

function cmdFail(id, phase, reason) {
  if (!id || !phase) { console.error('Usage: fail <id> <phase> "<reason>"'); process.exit(1); }

  const b = requireBatch();

  // Keep in pending (can be retried), but log the failure
  const existing = b.failed.findIndex(f => f.id === id);
  const entry = { id, phase, reason: reason || 'unknown', timestamp: new Date().toISOString() };
  if (existing >= 0) b.failed[existing] = entry;
  else b.failed.push(entry);

  b.current_phase_per_investor[id] = phase;
  b.last_updated = new Date().toISOString();
  save(b);
  console.log(`${id} failed at ${phase}: ${reason || 'unknown'}`);
}

function cmdPending() {
  const b = requireBatch();
  if (!b.pending.length) { console.log('No pending investors.'); process.exit(0); }
  console.log(b.pending.join('\n'));
}

function cmdResume() {
  const b = requireBatch();

  const done = b.completed.length;
  const total = b.total || b.completed.length + b.pending.length;
  const INVESTORS_PER_SESSION = 10;

  if (!b.pending.length) {
    console.log(`Batch ${b.batch_id} is complete (${done}/${total}).`);
    process.exit(0);
  }

  // Failed investors retry FIRST, then remaining pending
  const failedIds = new Set(b.failed.map(f => f.id));
  const retryFirst = b.pending.filter(id => failedIds.has(id));
  const remaining = b.pending.filter(id => !failedIds.has(id));
  const ordered = [...retryFirst, ...remaining];
  const nextBatch = ordered.slice(0, INVESTORS_PER_SESSION);

  console.log(`Resuming ${b.batch_id}: ${done}/${total} already done.`);
  if (retryFirst.length) {
    console.log(`Retry queue (${retryFirst.length} failed): processed before pending.`);
  }
  console.log(`\nNext ${nextBatch.length} investors:`);
  for (const id of nextBatch) {
    const phase = b.current_phase_per_investor[id] || 'not started';
    const failEntry = b.failed.find(f => f.id === id);
    if (failEntry) {
      console.log(`  ↺ ${id.padEnd(30)} RETRY — failed at ${failEntry.phase}: ${failEntry.reason}`);
    } else {
      console.log(`  → ${id.padEnd(30)} last phase: ${phase}`);
    }
  }
  console.log(`\nRun: /investors-batch pipeline ${nextBatch.length}`);
}

function cmdReset() {
  if (fs.existsSync(PROGRESS_FILE)) {
    const b = load();
    fs.unlinkSync(PROGRESS_FILE);
    console.log(`Cleared: ${b ? b.batch_id : 'batch-progress.json'}`);
  } else {
    console.log('No progress file to reset.');
  }
}

// ---------------------------------------------------------------------------
// Arg parser
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const args = {};
  let i = 0;
  while (i < argv.length) {
    if (argv[i].startsWith('--')) {
      args[argv[i]] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
    }
    i++;
  }
  return args;
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

const [,, cmd, arg1, arg2, ...rest] = process.argv;
const flagArgs = parseArgs(process.argv.slice(3));

switch (cmd) {
  case 'init':     cmdInit(flagArgs); break;
  case 'status':   cmdStatus(); break;
  case 'complete': cmdComplete(arg1, arg2); break;
  case 'fail':     cmdFail(arg1, arg2, rest.join(' ')); break;
  case 'pending':  cmdPending(); break;
  case 'resume':   cmdResume(); break;
  case 'reset':    cmdReset(); break;
  default:
    console.error('Commands: init | status | complete | fail | pending | resume | reset');
    process.exit(1);
}

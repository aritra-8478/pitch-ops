#!/usr/bin/env node
/**
 * pitch-library-import.js — Import pitch decks into the pitch deck library
 *
 * Usage:
 *   node scripts/pitch-library-import.js --file decks.zip
 *   node scripts/pitch-library-import.js --file deck.pdf
 *   node scripts/pitch-library-import.js --file deck.pptx
 *
 * Outputs:
 *   data/pitch-deck-library/raw/       — normalized raw files
 *   data/pitch-deck-library/processed/ — extracted JSON per deck
 *
 * SAFEGUARDS:
 *   - Raw text is stored locally only (gitignored)
 *   - Never reproduces slide content directly
 *   - Extraction is text-only; no images, no proprietary visual content
 */

'use strict';

const fs            = require('fs');
const path          = require('path');
const os            = require('os');
const { execSync }  = require('child_process');

const ROOT         = path.resolve(__dirname, '..');
const RAW_DIR      = path.join(ROOT, 'data', 'pitch-deck-library', 'raw');
const PROCESSED_DIR = path.join(ROOT, 'data', 'pitch-deck-library', 'processed');

// ---------------------------------------------------------------------------
// Category detection — phrase-weighted scoring to avoid false positives
// ---------------------------------------------------------------------------
//
// Each category has:
//   strong  — high-specificity phrases (2 points each); rarely appear outside category
//   weak    — single words that need context (1 point each); broad terms
//   minScore — minimum total score required to claim the category
//
// Design rationale:
//   "clean" alone → climate false positive (Uber "clean limos", Airbnb "clean space")
//   "payment" alone → fintech false positive (Fyre "process payment", event platforms)
//   Requiring 2+ hits or a strong phrase prevents single-word noise from dominating.

const CATEGORIES = {
  saas: {
    strong: ['software as a service', 'annual recurring revenue', 'monthly recurring revenue',
             'arr ', 'mrr ', 'net revenue retention', 'nrr ', 'churn rate', 'seat-based pricing',
             'saas metrics', 'customer lifetime value', 'ltv ', 'cac '],
    weak:   ['saas', 'subscription', 'recurring revenue', 'churn', 'freemium'],
    minScore: 2,
  },
  climate: {
    strong: ['clean energy', 'cleantech', 'clean tech', 'renewable energy', 'carbon emissions',
             'carbon capture', 'net zero', 'net-zero', 'climate change', 'carbon offset',
             'clean electricity', 'greenhouse gas', 'decarbonization', 'carbon footprint reduction',
             'sustainable energy', 'climate tech'],
    weak:   ['emission', 'solar', 'wind power', 'sustainability', 'geothermal', 'electrification'],
    minScore: 2,  // single weak word is not enough — "carbon footprint" in passing doesn't qualify
  },
  fintech: {
    strong: ['financial technology', 'fintech', 'neobank', 'digital bank', 'payment processing',
             'lending platform', 'insurance platform', 'robo-advisor', 'open banking',
             'financial services platform', 'trading platform', 'investment platform',
             'credit scoring', 'buy now pay later', 'bnpl'],
    weak:   ['banking', 'lending', 'remittance', 'compliance', 'kyc', 'aml'],
    minScore: 2,  // "payment" or "insurance" alone in non-fintech context → false positive
  },
  ai: {
    strong: ['machine learning', 'artificial intelligence', 'large language model', 'llm',
             'foundation model', 'deep learning', 'neural network', 'natural language processing',
             'computer vision', 'generative ai', 'ai-powered', 'ai-native'],
    weak:   ['model training', 'inference', 'embedding', 'transformer', 'algorithm'],
    minScore: 2,
  },
  consumer: {
    strong: ['consumer marketplace', 'two-sided marketplace', 'peer-to-peer', 'p2p marketplace',
             'gig economy', 'sharing economy', 'e-commerce platform', 'direct-to-consumer',
             'd2c', 'social commerce', 'consumer app', 'mobile-first consumer'],
    weak:   ['marketplace', 'consumer', 'ecommerce', 'retail', 'app store', 'mobile app'],
    minScore: 2,
  },
  devtools: {
    strong: ['developer platform', 'developer tools', 'devops platform', 'ci/cd', 'api platform',
             'infrastructure as code', 'sdk', 'open source', 'platform engineering',
             'observability', 'monitoring platform', 'cloud infrastructure'],
    weak:   ['api', 'developer', 'devops', 'infrastructure', 'deployment', 'repository'],
    minScore: 2,
  },
  healthcare: {
    strong: ['digital health', 'healthtech', 'health tech', 'clinical trial', 'medical device',
             'telehealth', 'telemedicine', 'electronic health record', 'ehr', 'patient care',
             'therapeutics', 'diagnostics', 'pharmaceutical', 'biotech', 'medtech',
             'health insurance', 'healthcare platform'],
    weak:   ['health', 'medical', 'patient', 'clinical', 'hospital', 'pharma'],
    minScore: 2,
  },
  deeptech: {
    strong: ['semiconductor', 'quantum computing', 'photonics', 'advanced manufacturing',
             'robotics platform', 'autonomous systems', 'space technology', 'fusion energy',
             'nanotechnology', 'materials science', 'hardware startup'],
    weak:   ['hardware', 'robotics', 'quantum', 'sensor', 'chip', 'manufacturing'],
    minScore: 2,
  },
};

const STAGE_PATTERNS = {
  'pre-seed': ['pre-seed', 'preseed', 'pre seed', 'friends and family', 'idea stage', 'pre-revenue'],
  'seed':     ['seed round', 'seed stage', ' seed'],
  'series-a': ['series a', 'series-a', 'series_a'],
  'series-b': ['series b', 'series-b', 'series_b'],
  'growth':   ['series c', 'series d', 'late stage', 'growth stage', 'growth round'],
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function normalizeName(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9\s.-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function detectStartupName(filename) {
  const base = path.basename(filename, path.extname(filename));
  return base
    .replace(/[-_]/g, ' ')
    .replace(/\b(pitch|deck|slides?|investor|presentation|demo day|v\d+|final|draft|revised?|20\d\d)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim() || base;
}

function detectCategory(text) {
  const lower = (' ' + (text || '') + ' ').toLowerCase();
  let best = 'other', bestScore = 0;
  for (const [cat, { strong, weak, minScore }] of Object.entries(CATEGORIES)) {
    const score =
      strong.filter(kw => lower.includes(kw)).length * 2 +
      weak.filter(kw => lower.includes(kw)).length * 1;
    if (score >= minScore && score > bestScore) { bestScore = score; best = cat; }
  }
  return best;
}

function detectStage(text) {
  const lower = (text || '').toLowerCase();
  for (const [stage, patterns] of Object.entries(STAGE_PATTERNS)) {
    if (patterns.some(p => lower.includes(p))) return stage;
  }
  return 'unknown';
}

// ---------------------------------------------------------------------------
// Slide boundary detection — tries multiple strategies in priority order
// ---------------------------------------------------------------------------

// Returns { chunks: string[], slideCount: number, splitMethod: string }
function splitIntoSlides(text, totalWords) {
  // Strategy 1: Standalone slide numbers — pattern "\n\n{1-3 digits}\n"
  // Found in: Airbnb (14 slides), Shopify (23), MySQL (99)
  const numericBoundary = /\n\n(\d{1,3})\s*\n/g;
  const numericMatches = [...text.matchAll(numericBoundary)];
  if (numericMatches.length >= 2) {
    // Split on the pattern; filter out tiny chunks (< 5 words) which are usually headers/footers
    const chunks = text.split(/\n\n\d{1,3}\s*\n/)
      .map(s => s.trim())
      .filter(s => s.split(/\s+/).filter(Boolean).length >= 5);
    if (chunks.length >= 2) return { chunks, slideCount: chunks.length, splitMethod: 'slide-numbers' };
  }

  // Strategy 2: Form-feed characters (some PDF exporters use these)
  if (text.includes('\f')) {
    const chunks = text.split(/\f/).map(s => s.trim()).filter(Boolean);
    if (chunks.length >= 2) return { chunks, slideCount: chunks.length, splitMethod: 'form-feed' };
  }

  // Strategy 3: Explicit "Slide N" or "Page N" labels in text
  if (/slide\s+\d+|page\s+\d+/i.test(text)) {
    const chunks = text.split(/(?=\bslide\s+\d+|\bpage\s+\d+)/i)
      .map(s => s.trim()).filter(Boolean);
    if (chunks.length >= 2) return { chunks, slideCount: chunks.length, splitMethod: 'slide-labels' };
  }

  // Strategy 4: Estimate from word count — avg ~50 words per slide in pitch decks
  // Keep the text as one chunk but report estimated slide count
  const estimated = Math.max(1, Math.round(totalWords / 50));
  return { chunks: text ? [text] : [], slideCount: estimated, splitMethod: 'word-count-estimate' };
}

function calcQuality(totalWords, splitMethod) {
  // OCR path — assessed by total words recovered across all pages
  if (splitMethod === 'ocr') {
    if (totalWords >= 200) return 'good';
    if (totalWords >= 50)  return 'partial';
    return 'poor-ocr';               // OCR ran but recovered very little text
  }
  // Image-heavy: almost no text from pdf-parse (shouldn't reach here post-OCR, but kept as fallback)
  if (totalWords < 30) return 'image-heavy';
  // Estimated from word count = we couldn't actually split → less reliable
  if (splitMethod === 'word-count-estimate') {
    if (totalWords >= 200) return 'partial';
    return 'poor';
  }
  // Actually split into slides — assess by total words
  if (totalWords >= 500) return 'good';
  if (totalWords >= 100) return 'partial';
  return 'poor';
}

// ---------------------------------------------------------------------------
// OCR pipeline — pdftoppm (poppler) + tesseract, used when text < 10 words
// ---------------------------------------------------------------------------

function checkCommand(cmd) {
  try { execSync(`which ${cmd}`, { stdio: 'ignore' }); return true; }
  catch (_) { return false; }
}

async function extractPdfWithOcr(filePath) {
  if (!checkCommand('pdftoppm')) {
    return {
      slide_count: 0, raw_text_per_slide: [], total_word_count: 0,
      split_method: 'ocr', extraction_method: 'ocr',
      error: 'Install poppler for PDF conversion: brew install poppler',
    };
  }
  if (!checkCommand('tesseract')) {
    return {
      slide_count: 0, raw_text_per_slide: [], total_word_count: 0,
      split_method: 'ocr', extraction_method: 'ocr',
      error: 'Install tesseract for OCR: brew install tesseract',
    };
  }

  const tmpDir = os.tmpdir();
  // Unique prefix per deck — avoids collisions on concurrent runs
  const safeName = path.basename(filePath, '.pdf').replace(/[^a-z0-9]/gi, '-').slice(0, 20);
  const prefix   = path.join(tmpDir, `pdl-${safeName}-${Date.now()}`);
  const pngs     = [];

  try {
    // Convert every PDF page to a 200 DPI PNG — sufficient for tesseract accuracy
    execSync(`pdftoppm -png -r 200 "${filePath}" "${prefix}"`, { stdio: 'ignore' });

    // Collect generated PNGs and sort by page number (e.g. prefix-001.png → 1)
    const prefixBase = path.basename(prefix);
    const tmpFiles = fs.readdirSync(tmpDir)
      .filter(f => f.startsWith(prefixBase) && f.endsWith('.png'))
      .sort((a, b) => {
        const na = parseInt(a.replace(/^.*?-(\d+)\.png$/, '$1'), 10) || 0;
        const nb = parseInt(b.replace(/^.*?-(\d+)\.png$/, '$1'), 10) || 0;
        return na - nb;
      });
    pngs.push(...tmpFiles.map(f => path.join(tmpDir, f)));

    if (pngs.length === 0) {
      return {
        slide_count: 0, raw_text_per_slide: [], total_word_count: 0,
        split_method: 'ocr', extraction_method: 'ocr',
        error: 'pdftoppm produced no PNG files',
      };
    }

    // Run tesseract on each page — one page = one slide for OCR decks
    const slides = pngs.map(png => {
      try {
        const raw = execSync(`tesseract "${png}" stdout 2>/dev/null`, {
          encoding: 'utf8',
          timeout: 30000,
        });
        // Tesseract emits form-feeds between pages when processing multi-page; strip them
        return raw.replace(/\f/g, '').replace(/\s+/g, ' ').trim();
      } catch (_) {
        return '';
      }
    });

    const totalWords = slides.reduce((s, t) => s + t.split(/\s+/).filter(Boolean).length, 0);

    return {
      slide_count:        slides.length,
      raw_text_per_slide: slides,
      total_word_count:   totalWords,
      split_method:       'ocr',
      extraction_method:  'ocr',
    };
  } catch (err) {
    return {
      slide_count: 0, raw_text_per_slide: [], total_word_count: 0,
      split_method: 'ocr', extraction_method: 'ocr',
      error: err.message,
    };
  } finally {
    // Always clean up temp PNGs
    for (const png of pngs) {
      try { fs.unlinkSync(png); } catch (_) {}
    }
  }
}

// ---------------------------------------------------------------------------
// PDF extraction
// ---------------------------------------------------------------------------

async function extractPdf(filePath) {
  let pdfParse;
  try {
    pdfParse = require('pdf-parse');
  } catch (_) {
    return { slide_count: 0, raw_text_per_slide: [], total_word_count: 0, error: 'pdf-parse not installed — run: npm install pdf-parse' };
  }

  try {
    const buf  = fs.readFileSync(filePath);
    const data = await pdfParse(buf, { verbosity: -1 });
    const totalWords = data.text.split(/\s+/).filter(Boolean).length;

    // Image-heavy PDF: fall back to OCR pipeline
    if (totalWords < 10) {
      return extractPdfWithOcr(filePath);
    }

    const { chunks, slideCount, splitMethod } = splitIntoSlides(data.text, totalWords);
    return {
      slide_count:        slideCount,
      raw_text_per_slide: chunks,
      total_word_count:   totalWords,
      split_method:       splitMethod,
      extraction_method:  'text',
    };
  } catch (err) {
    return { slide_count: 0, raw_text_per_slide: [], total_word_count: 0, error: err.message };
  }
}

// ---------------------------------------------------------------------------
// PPTX extraction — PPTX is a ZIP; parse slide XML natively (no extra dep)
// ---------------------------------------------------------------------------

function extractPptx(filePath) {
  let AdmZip;
  try {
    AdmZip = require('adm-zip');
  } catch (_) {
    return { slide_count: 0, raw_text_per_slide: [], total_word_count: 0, error: 'adm-zip not installed — run: npm install adm-zip' };
  }

  try {
    const zip     = new AdmZip(filePath);
    const entries = zip.getEntries()
      .filter(e => /^ppt\/slides\/slide\d+\.xml$/.test(e.entryName))
      .sort((a, b) => {
        // natural sort by slide number
        const na = parseInt(a.entryName.match(/\d+/)[0]);
        const nb = parseInt(b.entryName.match(/\d+/)[0]);
        return na - nb;
      });

    if (entries.length === 0) {
      return { slide_count: 0, raw_text_per_slide: [], total_word_count: 0, error: 'No slides found in PPTX archive' };
    }

    const slides = entries.map(entry => {
      const xml = entry.getData().toString('utf8');
      return xml
        .replace(/<[^>]+>/g, ' ')          // strip tags
        .replace(/&lt;/g,  '<')
        .replace(/&gt;/g,  '>')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#x?\w+;/g, ' ')         // other HTML entities
        .replace(/\s+/g, ' ')
        .trim();
    });

    const totalWords = slides.reduce((s, t) => s + t.split(/\s+/).filter(Boolean).length, 0);
    return { slide_count: slides.length, raw_text_per_slide: slides, total_word_count: totalWords };
  } catch (err) {
    return { slide_count: 0, raw_text_per_slide: [], total_word_count: 0, error: err.message };
  }
}

// ---------------------------------------------------------------------------
// Per-deck processor
// ---------------------------------------------------------------------------

async function processDeck(rawPath, originalFilename) {
  const ext = path.extname(originalFilename).toLowerCase();

  let extracted;
  if (ext === '.pdf') {
    extracted = await extractPdf(rawPath);
  } else if (ext === '.pptx' || ext === '.ppt') {
    extracted = extractPptx(rawPath);
  } else {
    return null; // unsupported
  }

  const allText           = extracted.raw_text_per_slide.join(' ');
  const combined          = allText + ' ' + originalFilename;
  const normalizedBase    = normalizeName(path.basename(originalFilename, ext));
  const splitMethod       = extracted.split_method || (ext !== '.pdf' ? 'pptx-xml' : 'unknown');
  const extractionMethod  = extracted.extraction_method || (ext === '.pdf' ? 'text' : 'pptx-xml');
  const quality           = calcQuality(extracted.total_word_count, splitMethod);
  const needsOcr          = quality === 'image-heavy' || quality === 'poor' || quality === 'poor-ocr';

  return {
    filename:           originalFilename,
    normalized_name:    normalizedBase,
    startup_name:       detectStartupName(originalFilename),
    detected_category:  detectCategory(combined),
    detected_stage:     detectStage(combined),
    slide_count:        extracted.slide_count,
    split_method:       splitMethod,
    extraction_method:  extractionMethod,
    raw_text_per_slide: extracted.raw_text_per_slide,
    total_word_count:   extracted.total_word_count,
    extraction_quality: quality,
    needs_ocr:          needsOcr,
    extraction_error:   extracted.error || null,
    processed_at:       new Date().toISOString(),
    needs_ai_analysis:  true,
  };
}

// ---------------------------------------------------------------------------
// ZIP handler — extract PDF/PPT/PPTX entries
// ---------------------------------------------------------------------------

async function processZip(zipPath) {
  let AdmZip;
  try {
    AdmZip = require('adm-zip');
  } catch (_) {
    console.error('adm-zip not installed — run: npm install adm-zip');
    process.exit(1);
  }

  const zip = new AdmZip(zipPath);
  return zip.getEntries().filter(e => {
    const ext = path.extname(e.name).toLowerCase();
    return !e.isDirectory && ['.pdf', '.pptx', '.ppt'].includes(ext);
  });
}

// ---------------------------------------------------------------------------
// Single file handler
// ---------------------------------------------------------------------------

async function processSingleFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (!['.pdf', '.pptx', '.ppt'].includes(ext)) {
    console.error(`Unsupported format: ${ext}. Supported: .pdf .pptx .ppt .zip`);
    process.exit(1);
  }
  const name = path.basename(filePath);
  const dest = path.join(RAW_DIR, normalizeName(path.basename(filePath, ext)) + ext);
  fs.copyFileSync(filePath, dest);
  return [{ filePath: dest, originalName: name }];
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const args    = process.argv.slice(2);
  const fileIdx = args.indexOf('--file');

  // --reprocess-raw: re-run extraction on all files already in raw/ (e.g. after adding OCR)
  if (args.includes('--reprocess-raw')) {
    fs.mkdirSync(RAW_DIR,       { recursive: true });
    fs.mkdirSync(PROCESSED_DIR, { recursive: true });
    const rawFiles = fs.readdirSync(RAW_DIR)
      .filter(f => ['.pdf', '.pptx', '.ppt'].includes(path.extname(f).toLowerCase()))
      .sort();
    if (rawFiles.length === 0) {
      console.log('No files found in raw/. Import some decks first with --file.');
      process.exit(0);
    }
    console.log(`Reprocessing ${rawFiles.length} raw file(s) in data/pitch-deck-library/raw/\n`);
    const items = rawFiles.map(f => ({ filePath: path.join(RAW_DIR, f), originalName: f }));
    return runBatch(items);
  }

  if (fileIdx === -1 || !args[fileIdx + 1]) {
    console.error('Usage:');
    console.error('  node scripts/pitch-library-import.js --file <decks.zip|deck.pdf|deck.pptx>');
    console.error('  node scripts/pitch-library-import.js --reprocess-raw');
    process.exit(1);
  }

  const inputPath = path.resolve(args[fileIdx + 1]);
  if (!fs.existsSync(inputPath)) {
    console.error(`File not found: ${inputPath}`);
    process.exit(1);
  }

  fs.mkdirSync(RAW_DIR,       { recursive: true });
  fs.mkdirSync(PROCESSED_DIR, { recursive: true });

  const ext = path.extname(inputPath).toLowerCase();
  let items; // [{ filePath, originalName }]

  if (ext === '.zip') {
    console.log(`Extracting ZIP: ${path.basename(inputPath)}`);
    let AdmZip;
    try { AdmZip = require('adm-zip'); } catch (_) { console.error('Run: npm install adm-zip'); process.exit(1); }
    const zip     = new AdmZip(inputPath);
    const entries = zip.getEntries().filter(e => {
      const x = path.extname(e.name).toLowerCase();
      return !e.isDirectory && ['.pdf', '.pptx', '.ppt'].includes(x);
    });

    if (entries.length === 0) {
      console.log('No PDF/PPT/PPTX files found in ZIP.');
      process.exit(0);
    }

    console.log(`Found ${entries.length} deck(s) in ZIP.\n`);
    items = entries.map(entry => {
      const x    = path.extname(entry.name).toLowerCase();
      const dest = path.join(RAW_DIR, normalizeName(path.basename(entry.name, x)) + x);
      zip.extractEntryTo(entry, RAW_DIR, false, true, false, path.basename(dest));
      return { filePath: dest, originalName: entry.name };
    });
  } else {
    console.log(`Importing single file: ${path.basename(inputPath)}\n`);
    items = await processSingleFile(inputPath);
  }

  return runBatch(items);
}

// ---------------------------------------------------------------------------
// Shared batch runner — used by both --file and --reprocess-raw
// ---------------------------------------------------------------------------

async function runBatch(items) {
  let good = 0, partial = 0, imageHeavy = 0, poor = 0, skipped = 0;
  let goodOcr = 0, partialOcr = 0, poorOcr = 0;
  const splitMethods = {};

  for (let i = 0; i < items.length; i++) {
    const { filePath, originalName } = items[i];
    process.stdout.write(`[${i + 1}/${items.length}] ${originalName} → `);

    const result = await processDeck(filePath, originalName);

    if (!result) {
      console.log('SKIP (unsupported)');
      skipped++;
      continue;
    }

    const outPath = path.join(PROCESSED_DIR, result.normalized_name + '.json');
    fs.writeFileSync(outPath, JSON.stringify(result, null, 2), 'utf8');

    // Track split method distribution
    splitMethods[result.split_method] = (splitMethods[result.split_method] || 0) + 1;

    const isOcr = result.extraction_method === 'ocr';
    switch (result.extraction_quality) {
      case 'good':
        if (isOcr) { goodOcr++; console.log(`✓ good-ocr     — ${String(result.slide_count).padStart(3)} pages · ${String(result.total_word_count).padStart(5)} words · ${result.detected_category}`); }
        else        { good++;    console.log(`✓ good         — ${String(result.slide_count).padStart(3)} slides · ${String(result.total_word_count).padStart(5)} words · ${result.detected_category} · ${result.split_method}`); }
        break;
      case 'partial':
        if (isOcr) { partialOcr++; console.log(`~ partial-ocr  — ${String(result.slide_count).padStart(3)} pages · ${String(result.total_word_count).padStart(5)} words · ${result.detected_category}`); }
        else        { partial++;    console.log(`~ partial      — ${String(result.slide_count).padStart(3)} slides · ${String(result.total_word_count).padStart(5)} words · ${result.detected_category} · ${result.split_method}`); }
        break;
      case 'image-heavy':
        imageHeavy++;
        console.log(`⬜ image-heavy  — needs_ocr=true · ${result.total_word_count} words extracted`);
        break;
      case 'poor-ocr':
        poorOcr++;
        console.log(`✗ poor-ocr     — ${result.total_word_count} words${result.extraction_error ? ' · ' + result.extraction_error : ''}`);
        break;
      default:
        poor++;
        console.log(`✗ poor         — ${result.total_word_count} words${result.extraction_error ? ' · ' + result.extraction_error : ''}`);
    }
  }

  const total         = items.length;
  const textGood      = good + partial;
  const ocrGood       = goodOcr + partialOcr;
  const totalExtracted = textGood + ocrGood;
  const stillNeedsOcr = imageHeavy + poor + poorOcr;

  const methodSummary = Object.entries(splitMethods)
    .sort(([,a],[,b]) => b - a)
    .map(([k, v]) => `  ${k}: ${v}`)
    .join('\n');

  console.log(`
────────────────────────────────────────
Import Complete
────────────────────────────────────────
Total input:       ${total} decks

Text extracted:    ${textGood} (pdf-parse)
  Good:            ${good}
  Partial:         ${partial}

OCR extracted:     ${ocrGood} (tesseract)
  Good:            ${goodOcr}
  Partial:         ${partialOcr}

Total readable:    ${totalExtracted} / ${total} (${total ? Math.round(totalExtracted/total*100) : 0}%)

Needs attention:   ${stillNeedsOcr}
  Image-heavy:     ${imageHeavy}  (OCR tools not installed?)
  Poor-OCR:        ${poorOcr}  (OCR ran but recovered < 50 words)
  Poor:            ${poor}

Skipped:           ${skipped} (unsupported format)

Slide splitting methods:
${methodSummary}

Raw files:         data/pitch-deck-library/raw/
Processed JSON:    data/pitch-deck-library/processed/

${stillNeedsOcr > 0 ? `Tip: ${stillNeedsOcr} decks still need attention. Install OCR tools:\n  brew install tesseract poppler` : 'All decks processed successfully.'}
Note: All extracted content is stored locally and gitignored.
`);
}

main().catch(err => {
  console.error('Import failed:', err.message);
  process.exit(1);
});

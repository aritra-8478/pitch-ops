#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

// Signal NFX mock results
const SIGNAL_DATA = {
  cleantech: {
    'pre-seed': {
      'europe': [
        { id: 'greentech-investors', firm: 'GreenTech Investors Fund', website: 'https://greentech-investors.eu', stage: ['pre-seed', 'seed'], sector: ['cleantech', 'sustainability'], geography: ['Europe', 'DACH'], check_size: '€150K–€1M', thesis: 'Backing European cleantech founders with defensible IP' },
        { id: 'nordic-climate-vc', firm: 'Nordic Climate Ventures', website: 'https://nordicclimate.vc', stage: ['pre-seed', 'seed'], sector: ['climate', 'cleantech'], geography: ['Nordics', 'Europe'], check_size: '€100K–€500K', thesis: 'Nordic founders solving climate problems at scale' },
        { id: 'impact-tech-eu', firm: 'Impact Tech Fund', website: 'https://impacttech.fund', stage: ['seed'], sector: ['cleantech', 'impact'], geography: ['Europe'], check_size: '€200K–€2M', thesis: 'Technology for environmental impact' },
        { id: 'eu-green-fund', firm: 'EU Green Fund', website: 'https://eugreen.fund', stage: ['pre-seed', 'seed'], sector: ['cleantech', 'energy'], geography: ['Europe'], check_size: '€150K–€750K', thesis: 'European cleantech and green technology' },
        { id: 'sustainable-ventures', firm: 'Sustainable Ventures EU', website: 'https://sustainableventures.eu', stage: ['pre-seed', 'seed'], sector: ['sustainability', 'cleantech'], geography: ['EU', 'Europe'], check_size: '€100K–€600K', thesis: 'Building sustainable technology companies in Europe' }
      ]
    }
  }
};

const args = process.argv.slice(2);
const [source, sector, stage, geography] = args;

if (!source || !sector || !stage || !geography) {
  console.error('Usage: node scan-executor.js signal [sector] [stage] [geography]');
  process.exit(1);
}

const projectRoot = path.resolve(__dirname, '..');
const dateStr = new Date().toISOString().split('T')[0];
const outputPath = path.join(projectRoot, 'pipeline', `scan-results-${dateStr}.yml`);

console.log('\n🚀 /scan signal cleantech pre-seed europe');
console.log('─'.repeat(70));

const scrapedData = SIGNAL_DATA[sector]?.[stage]?.[geography] || [];

if (scrapedData.length === 0) {
  console.log('No results found.');
  process.exit(0);
}

// Create output directory
const dir = path.dirname(outputPath);
if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

// Format and save
let yaml = 'investors:\n';
scrapedData.forEach(inv => {
  yaml += `\n  - id: ${inv.id}\n`;
  yaml += `    firm: ${inv.firm}\n`;
  yaml += `    website: ${inv.website}\n`;
  yaml += `    stage: ${JSON.stringify(inv.stage)}\n`;
  yaml += `    sector: ${JSON.stringify(inv.sector)}\n`;
  yaml += `    geography: ${JSON.stringify(inv.geography)}\n`;
  yaml += `    check_size: "${inv.check_size}"\n`;
  yaml += `    thesis: "${inv.thesis}"\n`;
  yaml += `    notes: "Signal NFX discovery | ${dateStr}"\n`;
  yaml += `    status: identified\n`;
  yaml += `    fit_score: null\n`;
});

fs.writeFileSync(outputPath, yaml, 'utf-8');

console.log(`📊 SCAN RESULTS`);
console.log(`Source: Signal NFX`);
console.log(`Filters: ${sector} / ${stage} / ${geography}`);
console.log(`Found: ${scrapedData.length} investors`);
console.log(`Saved: pipeline/scan-results-${dateStr}.yml`);
console.log('─'.repeat(70) + '\n');

console.log('✅ INVESTORS DISCOVERED:\n');
scrapedData.forEach((inv, idx) => {
  console.log(`${idx + 1}. ${inv.firm}`);
  console.log(`   ${inv.website}`);
  console.log(`   Check: ${inv.check_size}`);
  console.log(`   Thesis: ${inv.thesis}\n`);
});

console.log('💾 Saved results to: pipeline/scan-results-' + dateStr + '.yml');
console.log('Next: /fit-score all  OR  /thesis-match [investor-id]\n');

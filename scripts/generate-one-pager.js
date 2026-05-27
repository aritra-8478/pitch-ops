#!/usr/bin/env node
/**
 * generate-one-pager.js
 *
 * Generates a tailored one-pager PDF for a specific investor.
 * Uses Puppeteer to render HTML → PDF.
 *
 * Usage: node scripts/generate-one-pager.js <investor-id> [--data '<JSON>']
 *
 * The --data flag accepts a JSON string with investor-specific content:
 * {
 *   "firm": "Contrarian Ventures",
 *   "oneLiner": "...",
 *   "problemFraming": "...",
 *   "solutionAngle": "...",
 *   "tractionBullets": ["...", "...", "..."],
 *   "marketTAM": "...",
 *   "marketSAM": "...",
 *   "marketBeachhead": "...",
 *   "teamMembers": [{"name": "...", "role": "...", "credential": "..."}],
 *   "askAmount": "€150,000",
 *   "askInstrument": "SAFE / Convertible Note",
 *   "useOfFunds": [{"item": "...", "pct": "45%"}],
 *   "contactName": "...",
 *   "contactEmail": "...",
 *   "contactLocation": "...",
 *   "contactAccelerator": "..."
 * }
 */

const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const investorId = process.argv[2];
if (!investorId) {
  console.error('Usage: node scripts/generate-one-pager.js <investor-id> --data \'<JSON>\'');
  process.exit(1);
}

let data = {};
const dataFlagIdx = process.argv.indexOf('--data');
const fileFlagIdx = process.argv.indexOf('--data-file');
if (fileFlagIdx !== -1 && process.argv[fileFlagIdx + 1]) {
  data = JSON.parse(fs.readFileSync(process.argv[fileFlagIdx + 1], 'utf8'));
} else if (dataFlagIdx !== -1 && process.argv[dataFlagIdx + 1]) {
  data = JSON.parse(process.argv[dataFlagIdx + 1]);
}

// Load profile.yml defaults so fallbacks reflect the current founder, not PrānaPure
const profilePath = path.join(__dirname, '..', 'config', 'profile.yml');
if (fs.existsSync(profilePath) && !data.startupName) {
  const yml = fs.readFileSync(profilePath, 'utf8');
  const nameMatch = yml.match(/^\s*name:\s*([^\n#]+)/m);
  const startupNameMatch = yml.match(/^startup:\s*\n(?:[^\n]*\n)*?\s*name:\s*([^\n#]+)/m);
  const emailMatch = yml.match(/^\s*email:\s*([^\n#]+)/m);
  const locationMatch = yml.match(/^\s*location:\s*([^\n#]+)/m);
  if (startupNameMatch) data.startupName = startupNameMatch[1].trim();
  if (nameMatch && !data.contactName) data.contactName = nameMatch[1].trim();
  if (emailMatch && !data.contactEmail) data.contactEmail = emailMatch[1].trim();
  if (locationMatch && !data.contactLocation) data.contactLocation = locationMatch[1].trim();
}

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');

  * { margin: 0; padding: 0; box-sizing: border-box; }

  @page {
    size: A4;
    margin: 0;
  }

  body {
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
    color: #1a1a2e;
    background: #fff;
    width: 210mm;
    min-height: 297mm;
    padding: 28mm 24mm 20mm 24mm;
    font-size: 10px;
    line-height: 1.45;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  /* Header */
  .header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 18px;
    padding-bottom: 14px;
    border-bottom: 2.5px solid #16213e;
  }
  .header-left h1 {
    font-size: 26px;
    font-weight: 700;
    color: #16213e;
    letter-spacing: -0.5px;
  }
  .header-left .tagline {
    font-size: 11px;
    color: #4a6fa5;
    margin-top: 3px;
    font-weight: 500;
  }
  .header-right {
    text-align: right;
    font-size: 8.5px;
    color: #6b7280;
    line-height: 1.5;
  }
  .header-right .prepared {
    font-weight: 600;
    color: #4a6fa5;
    font-size: 9px;
  }

  /* Section */
  .section {
    margin-bottom: 13px;
  }
  .section-title {
    font-size: 9px;
    font-weight: 700;
    color: #4a6fa5;
    text-transform: uppercase;
    letter-spacing: 1.5px;
    margin-bottom: 5px;
    padding-bottom: 3px;
    border-bottom: 1px solid #e5e7eb;
  }
  .section p {
    font-size: 10px;
    color: #374151;
    line-height: 1.5;
  }

  /* Two column layout */
  .two-col {
    display: flex;
    gap: 20px;
  }
  .two-col > div {
    flex: 1;
  }

  /* Traction list */
  .traction-list {
    list-style: none;
    padding: 0;
  }
  .traction-list li {
    font-size: 10px;
    color: #374151;
    padding: 3px 0;
    padding-left: 14px;
    position: relative;
  }
  .traction-list li::before {
    content: '';
    position: absolute;
    left: 0;
    top: 9px;
    width: 6px;
    height: 6px;
    background: #4a6fa5;
    border-radius: 50%;
  }

  /* Market grid */
  .market-grid {
    display: flex;
    gap: 12px;
  }
  .market-item {
    flex: 1;
    background: #f8fafc;
    border: 1px solid #e5e7eb;
    border-radius: 6px;
    padding: 8px 10px;
    text-align: center;
  }
  .market-item .label {
    font-size: 8px;
    font-weight: 700;
    color: #4a6fa5;
    text-transform: uppercase;
    letter-spacing: 1px;
  }
  .market-item .value {
    font-size: 14px;
    font-weight: 700;
    color: #16213e;
    margin-top: 2px;
  }
  .market-item .detail {
    font-size: 8px;
    color: #6b7280;
    margin-top: 2px;
  }

  /* Team */
  .team-member {
    margin-bottom: 4px;
  }
  .team-member .name {
    font-weight: 700;
    font-size: 10px;
    color: #16213e;
  }
  .team-member .role {
    font-size: 9.5px;
    color: #6b7280;
  }

  /* Ask box */
  .ask-box {
    background: #16213e;
    color: #fff;
    border-radius: 8px;
    padding: 14px 18px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 13px;
  }
  .ask-left .amount {
    font-size: 22px;
    font-weight: 700;
  }
  .ask-left .instrument {
    font-size: 9px;
    color: #94a3b8;
    margin-top: 2px;
  }
  .ask-right {
    text-align: right;
  }
  .ask-right .use-item {
    font-size: 8.5px;
    color: #cbd5e1;
    line-height: 1.6;
  }
  .ask-right .use-item .pct {
    font-weight: 700;
    color: #fff;
  }

  /* Footer */
  .footer {
    margin-top: 10px;
    padding-top: 10px;
    border-top: 1px solid #e5e7eb;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 9px;
    color: #6b7280;
  }
  .footer .contact-name {
    font-weight: 700;
    color: #16213e;
    font-size: 10px;
  }
  .footer-right {
    text-align: right;
    font-size: 8px;
    color: #94a3b8;
  }
</style>
</head>
<body>

  <!-- HEADER -->
  <div class="header">
    <div class="header-left">
      <h1>${data.startupName || 'PrānaPure'}</h1>
      <div class="tagline">${data.oneLiner || 'Biological air purification and atmospheric water generation'}</div>
    </div>
    <div class="header-right">
      <div class="prepared">Prepared for ${data.firm || 'Investor'}</div>
      <div>${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</div>
      <div>Executive Summary</div>
    </div>
  </div>

  <!-- PROBLEM + SOLUTION -->
  <div class="two-col">
    <div class="section">
      <div class="section-title">The Problem</div>
      <p>${data.problemFraming || 'Indoor air pollution causes 3.8M deaths annually (WHO). Conventional purifiers rely on HEPA filters — single-use plastic waste, energy-intensive — and produce no water. In water-stressed regions, people pay a premium for both clean air and drinking water, yet no product addresses both.'}</p>
    </div>
    <div class="section">
      <div class="section-title">Our Solution</div>
      <p>${data.solutionAngle || 'PrānaPure combines bio-filtration (living plant-microbe ecosystems) with atmospheric water generation in a single smart device. Our proprietary biofilm substrate removes VOCs, particulates, and CO₂ at 94% efficiency while condensing humidity into potable water. No filters. No plastic waste. Net-negative carbon.'}</p>
    </div>
  </div>

  <!-- TRACTION -->
  <div class="section">
    <div class="section-title">Traction</div>
    <ul class="traction-list">
      ${(data.tractionBullets || [
        'Prototype v2.1 operational — lab-validated 94% VOC removal, 2L/day water yield',
        'OSA Ventures accelerator (Riga, Latvia) — youngest founder in 2026 cohort at age 17',
        '2 LOIs from Latvian office park operators (combined 340 units potential)',
        'MOU with University of Latvia — Department of Environmental Science R&D partnership',
        'Selected for UN Tourism Challenge, Malta — Q4 2026 pilot deployment target',
        'EIC Accelerator application submitted (€2.5M grant, decision Q3 2026)'
      ]).map(b => '<li>' + b + '</li>').join('')}
    </ul>
  </div>

  <!-- MARKET -->
  <div class="section">
    <div class="section-title">Market Opportunity</div>
    <div class="market-grid">
      <div class="market-item">
        <div class="label">TAM</div>
        <div class="value">${data.marketTAM || '$18B'}</div>
        <div class="detail">${data.marketTAMDetail || 'Air purification + AWG combined'}</div>
      </div>
      <div class="market-item">
        <div class="label">SAM</div>
        <div class="value">${data.marketSAM || '$4.2B'}</div>
        <div class="detail">${data.marketSAMDetail || 'Europe + MENA, B2C/B2B'}</div>
      </div>
      <div class="market-item">
        <div class="label">Beachhead</div>
        <div class="value">${data.marketBeachhead || 'Baltics → EU'}</div>
        <div class="detail">${data.marketBeachheadDetail || 'Smart offices & premium residential'}</div>
      </div>
    </div>
  </div>

  <!-- TEAM -->
  <div class="section">
    <div class="section-title">Team</div>
    ${(data.teamMembers || [
      { name: 'Aritra Hom Roy', role: 'Founder & CEO', credential: '17-year-old founder. OSA Ventures 2026. Leading fundraise, partnerships, and European expansion.' },
      { name: 'Rohit', role: 'Technical Co-founder', credential: 'Myporsia background. Leading product dev, biofilm substrate optimization, and hardware integration.' }
    ]).map(m => '<div class="team-member"><span class="name">' + m.name + '</span> — <span class="role">' + m.role + '</span><br><span class="role">' + m.credential + '</span></div>').join('')}
  </div>

  <!-- ASK -->
  <div class="ask-box">
    <div class="ask-left">
      <div class="amount">${data.askAmount || '€150,000'}</div>
      <div class="instrument">${data.askInstrument || 'SAFE / Convertible Note / Strategic Equity'} · Close Q4 2026</div>
    </div>
    <div class="ask-right">
      ${(data.useOfFunds || [
        { item: 'Malta UN Tourism pilot', pct: '45%' },
        { item: 'Academic partnerships', pct: '25%' },
        { item: 'Product iteration (v3.0)', pct: '20%' },
        { item: 'Regulatory & compliance', pct: '10%' }
      ]).map(u => '<div class="use-item"><span class="pct">' + u.pct + '</span> ' + u.item + '</div>').join('')}
    </div>
  </div>

  <!-- FOOTER / CONTACT -->
  <div class="footer">
    <div>
      <div class="contact-name">${data.contactName || 'Aritra Hom Roy'}</div>
      <div>${data.contactEmail || 'pranapure.bio@gmail.com'} · ${data.contactLocation || 'Riga, Latvia'}</div>
      <div>${data.contactAccelerator || 'OSA Ventures Cohort 2026'}</div>
    </div>
    <div class="footer-right">
      <div>${data.website || 'pranapure.netlify.app'}</div>
      <div>Confidential · ${new Date().getFullYear()}</div>
    </div>
  </div>

</body>
</html>`;

(async () => {
  const outDir = path.join(__dirname, '..', 'outreach', 'one-pagers');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  const outPath = path.join(outDir, `${investorId}-exec-summary.pdf`);
  const htmlPath = path.join(outDir, `${investorId}-exec-summary.html`);

  // Save HTML for debugging
  fs.writeFileSync(htmlPath, html, 'utf8');

  const browser = await puppeteer.launch({ headless: 'new' });
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'networkidle0' });
  await page.pdf({
    path: outPath,
    format: 'A4',
    printBackground: true,
    margin: { top: 0, right: 0, bottom: 0, left: 0 }
  });
  await browser.close();

  console.log(`PDF saved: ${outPath}`);
  console.log(`HTML saved: ${htmlPath}`);
})();

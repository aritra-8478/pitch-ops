Execute the /one-pager command to generate a tailored exec summary PDF for investor: $ARGUMENTS

$ARGUMENTS should be a valid investor-id from investors.yml (e.g., contrarian-ventures).

---

## EXECUTION STEPS

### 1. READ REQUIRED FILES

Read ALL of these before generating:
- `pitch.md` — source of truth for all content
- `config/profile.yml` — founder details, contact info
- `investors.yml` — find the target investor entry
- `reports/{investor-id}-thesis.md` — thesis analysis (required for personalization)
- `reports/{investor-id}-scorecard.md` — fit score context (optional)

If thesis report doesn't exist, WARN: "Run /thesis-match {investor-id} first for better personalization." Then proceed with investors.yml data only.

### 2. VALIDATE INPUT

- Find investor matching $ARGUMENTS in investors.yml
- If not found, STOP and show all valid investor IDs from investors.yml
- Extract their thesis, portfolio, geography, stage, and focus areas

### 3. PERSONALIZE CONTENT

This is NOT a generic one-pager. Tailor every section to the specific investor:

- **One-liner:** Reframe PrānaPure's tagline using their thesis language
- **Problem framing:** Cite the problem angle their thesis cares about (emissions for climate funds, health outcomes for impact funds, resource efficiency for deep-tech funds)
- **Solution angle:** Highlight the moat they'd value most (bio IP for deep-tech, net-negative carbon for climate, dual-problem for impact)
- **Traction ordering:** Lead with the signal they'd care about most
- **Portfolio resonance:** Reference how PrānaPure complements (not competes with) their portfolio companies
- **Geography:** Emphasize Baltic/European expansion for EU funds; global scalability for US funds

### 4. BUILD JSON DATA FILE

Create a JSON file at `outreach/one-pagers/{investor-id}-data.json` with this structure:

```json
{
  "firm": "{Firm Name}",
  "startupName": "PrānaPure",
  "oneLiner": "{Tailored one-liner using their thesis language}",
  "problemFraming": "{Problem framed for their thesis — 2-3 sentences with cited stats}",
  "solutionAngle": "{Solution highlighting what matches their portfolio/thesis}",
  "tractionBullets": [
    "{Most relevant traction signal for this investor}",
    "{Second signal}",
    "{Third signal}",
    "{Fourth signal}",
    "{Fifth signal}",
    "{Sixth signal}"
  ],
  "marketTAM": "$18B",
  "marketTAMDetail": "Air purification + AWG combined",
  "marketSAM": "$4.2B",
  "marketSAMDetail": "Europe + MENA, B2C & B2B",
  "marketBeachhead": "Baltics → EU",
  "marketBeachheadDetail": "Smart offices & premium residential",
  "teamMembers": [
    {"name": "Aritra Hom Roy", "role": "Founder & CEO", "credential": "{Credential that resonates with this investor}"},
    {"name": "Rohit", "role": "Technical Co-founder", "credential": "{Credential that resonates}"}
  ],
  "askAmount": "€150,000",
  "askInstrument": "SAFE / Convertible Note",
  "useOfFunds": [
    {"item": "Malta UN Tourism pilot", "pct": "45%"},
    {"item": "Academic partnerships (UoL+)", "pct": "25%"},
    {"item": "Product iteration → v3.0", "pct": "20%"},
    {"item": "CE marking & regulatory", "pct": "10%"}
  ],
  "contactName": "Aritra Hom Roy",
  "contactEmail": "pranapure.bio@gmail.com",
  "contactLocation": "Riga, Latvia",
  "contactAccelerator": "OSA Ventures Cohort 2026",
  "website": "pranapure.netlify.app"
}
```

### 5. GENERATE PDF

Run the Puppeteer PDF generator:

```bash
node scripts/generate-one-pager.js {investor-id} --data-file outreach/one-pagers/{investor-id}-data.json
```

This generates:
- `outreach/one-pagers/{investor-id}-exec-summary.pdf` — the final PDF
- `outreach/one-pagers/{investor-id}-exec-summary.html` — HTML source for debugging

### 6. VERIFY OUTPUT

- Check the PDF was created successfully
- Verify file size is reasonable (200-300KB)
- Read the PDF to confirm content rendered correctly

### 7. REPORT TO USER

```
One-Pager Generated: {Firm Name}

Tailored angle: {1-line description of how it was personalized}
Format: Single-page A4 PDF, professional layout

PDF:  outreach/one-pagers/{investor-id}-exec-summary.pdf
HTML: outreach/one-pagers/{investor-id}-exec-summary.html
Data: outreach/one-pagers/{investor-id}-data.json

Next steps:
  - Review the PDF before sending
  - Attach to email after investor replies (never unsolicited)
  - Generate for other investors: /one-pager {other-investor-id}
```

---

## DESIGN SPECS

The PDF uses:
- **Font:** Inter (clean, professional sans-serif)
- **Layout:** Single A4 page, two-column problem/solution, traction bullets, market grid, dark ask box
- **Colors:** Navy (#16213e) headers, blue (#4a6fa5) section titles, white background
- **Sections:** Header → Problem/Solution → Traction → Market → Team → Ask → Contact

---

## ANTI-PATTERNS

- Do NOT pad to fill space — crisp single page beats a padded document
- Do NOT fabricate metrics, revenue, or team credentials
- Do NOT use generic framing — every one-pager MUST be tailored to the specific investor
- Do NOT send the PDF unsolicited in cold emails — only after investor requests materials
- Do NOT skip reading the thesis report — personalization quality depends on it

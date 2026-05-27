Execute the full /pipeline orchestration workflow with arguments: $ARGUMENTS

Parse $ARGUMENTS as: [source] [sector] [stage] [geography]
Example: signal cleantech pre-seed europe

This command chains /scan → /fit-score → /one-pager → /outreach-gen automatically.

---

## FULL PIPELINE EXECUTION

### STEP 0: PITCH QUALITY GATE

Run before anything else:
```bash
node scripts/pitch-gate.js
```

| Exit code | Meaning | Action |
|-----------|---------|--------|
| 0 (PASS)  | score ≥ 75 | Proceed silently |
| 4 (WARN)  | score 60–74 | Show warning, proceed |
| 3 (BLOCKED) | score < 60 | STOP. Print the BLOCKED message. Do not continue. |
| 1/2 (NO_EVAL/STALE) | no cache or pitch.md changed | STOP. Ask founder to run /pitch-eval first. |

Only continue to STEP 1 if exit code is 0 or 4.

---

### STEP 1: SCAN — Discover investors

Read `pitch.md`, `config/profile.yml`, and `investors.yml`.

Use WebSearch to find REAL investors matching the filters:
- Search: "{sector} venture capital {geography} {stage} investors 2025 2026"
- Search: "{sector} VC fund {geography} early stage pre-seed seed"
- Search: "top {sector} climate investors {geography}"

For each discovered investor, use WebFetch on their website to extract:
- Firm name and website URL
- Investment thesis (direct quotes from their site)
- Stage focus, sector focus, geography
- Check size range
- Notable portfolio companies

Standardize each investor as:
```yaml
- id: {firm-name-kebab-case}
  firm: {Full Firm Name}
  website: https://...
  stage: ["{stage1}", "{stage2}"]
  sector: ["{sector1}", "{sector2}"]
  geography: ["{geo1}", "{geo2}"]
  check_size: "{range}"
  thesis: "{direct quote from their website}"
  portfolio: [{company1}, {company2}]
  notes: "Pipeline scan | {today's date}"
  status: identified
  fit_score: null
  grade: null
```

Deduplicate against existing `investors.yml` by firm name (case-insensitive) and website domain. Append ONLY new investors to `investors.yml`. Do NOT modify existing entries.

Save scan results to `pipeline/scan-results-{YYYY-MM-DD}.yml`.

Print scan summary before moving to Step 2.

---

### STEP 2: FIT-SCORE — Score ALL investors (existing + new)

Score every investor in `investors.yml` across 7 weighted dimensions:

| Dimension | Weight | Logic |
|-----------|--------|-------|
| Thesis Alignment | 30% | Does their stated thesis match our sector/problem/approach? |
| Stage Fit | 20% | Do they regularly fund at pre-seed/seed? |
| Geography Fit | 15% | Do they fund in Europe/Baltics? |
| Check Size Fit | 15% | Does typical check overlap with €150K ask? |
| Portfolio Signal | 10% | Complementary portfolio? Direct competitor = flag. |
| Impact Alignment | 5% | Impact/ESG mandate? Sustainability thesis? |
| Network Value | 5% | Brand, network, or expertise value beyond capital? |

Score each dimension 0-100, apply weights, calculate total.

Grade:
- A = 85-100 (priority outreach)
- B = 70-84 (next batch)
- C = 55-69 (low priority)
- D = 40-54 (warm intro only)
- F = 0-39 (skip)

For each investor, write 2-3 sentence reasoning per dimension.

Update `investors.yml` with `fit_score` and `grade` for every investor.

Create ranking file: `reports/investor-ranking-{YYYY-MM-DD}.tsv`

Print grade breakdown before moving to Step 3.

---

### STEP 3: GENERATE MATERIALS — For A/B grades ONLY

Filter investors to ONLY those with grade A or B.

**For each A/B investor, do BOTH of the following:**

#### 3a. Generate One-Pager PDF

Create `outreach/one-pagers/{investor-id}-data.json` with content tailored to this investor's thesis:
```json
{
  "firm": "{Firm Name}",
  "startupName": "PrānaPure",
  "oneLiner": "{Tailored to their thesis language}",
  "problemFraming": "{Problem framed for their thesis with cited stats}",
  "solutionAngle": "{Solution highlighting what matches their portfolio}",
  "tractionBullets": ["{Most relevant signal first}", "..."],
  "marketTAM": "$18B",
  "marketTAMDetail": "Air purification + AWG combined",
  "marketSAM": "$4.2B",
  "marketSAMDetail": "Europe + MENA, B2C & B2B",
  "marketBeachhead": "Baltics → EU",
  "marketBeachheadDetail": "Smart offices & premium residential",
  "teamMembers": [
    {"name": "Aritra Hom Roy", "role": "Founder & CEO", "credential": "{Tailored}"},
    {"name": "Rohit", "role": "Technical Co-founder", "credential": "{Tailored}"}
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

Then run:
```bash
node scripts/generate-one-pager.js {investor-id} --data-file outreach/one-pagers/{investor-id}-data.json
```

#### 3b. Generate Outreach Email

Draft a personalized cold email following these rules:
- Open with THEIR thesis, not our pitch
- Reference a specific portfolio company or thesis quote
- 3 traction bullets (most relevant to this investor first)
- Ask for 15-minute meeting, not money
- Under 200 words
- NEVER auto-send

Save to: `outreach/drafts/{investor-id}-email-{YYYY-MM-DD}.md`

Format:
```markdown
# Email Draft: {Firm Name}

**To:** {Firm Name} Partner
**Subject:** {Specific hook} — PrānaPure

---

{Email body under 200 words}

---

**Status:** DRAFT — Pending founder review
**Score:** {fit_score}/100 ({grade})
```

---

### STEP 4: SAVE PIPELINE SUMMARY

Create `pipeline/pipeline-run-{YYYY-MM-DD}.md`:

```markdown
# Pipeline Run — {YYYY-MM-DD}

**Command:** /pipeline {source} {sector} {stage} {geography}

## Scan Results
- Source: {source}
- Filters: {sector} + {stage} + {geography}
- New investors discovered: {N}
- Already in list (skipped): {M}

## Scoring Results
- Total scored: {total}
- A-grade: {count} — {names}
- B-grade: {count} — {names}
- C-grade: {count} — {names}
- D/F-grade: {count} — skipped

## Materials Generated (A/B only)
| Investor | Grade | Score | PDF | Email |
|----------|-------|-------|-----|-------|
| {firm} | {grade} | {score} | outreach/one-pagers/{id}-exec-summary.pdf | outreach/drafts/{id}-email-{date}.md |

## Next Steps
1. Review all email drafts in outreach/drafts/
2. Review PDFs in outreach/one-pagers/
3. Send emails (founder decision only)
4. After sending: /track update {id} outreach_sent
5. After 7 days: /follow-up stale
```

---

### STEP 5: FINAL SUMMARY

Print this to the user:

```
Pipeline Complete — {YYYY-MM-DD}

SCAN: {source} | {sector} + {stage} + {geography}
  New investors: {N new}
  Already tracked: {M existing}

SCORING: {total} investors ranked
  A-grade: {count} — {comma-separated names}
  B-grade: {count} — {comma-separated names}
  C-grade: {count} — skipped for outreach
  D/F:    {count} — skipped entirely

MATERIALS GENERATED (A/B grades only):
  PDFs:   {count} one-pagers in outreach/one-pagers/
  Emails: {count} drafts in outreach/drafts/

FILES:
  Scan results:    pipeline/scan-results-{date}.yml
  Ranking:         reports/investor-ranking-{date}.tsv
  Pipeline report: pipeline/pipeline-run-{date}.md

ACTION REQUIRED: Review all drafts before sending.
  /track check        — view full pipeline dashboard
  /follow-up stale    — after 7 days with no reply
```

---

## HARD RULES

- NEVER auto-send emails — all drafts require founder review
- NEVER fabricate investor thesis statements — use only real quotes from websites
- NEVER hallucinate portfolio companies — verify with WebSearch/WebFetch
- NEVER skip deduplication against existing investors.yml
- NEVER generate materials for C/D/F grade investors
- NEVER overwrite existing investor entries in investors.yml
- Use REAL data from WebSearch and WebFetch, not mock/placeholder data

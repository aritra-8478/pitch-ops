Execute the /pitch-eval command to evaluate pitch completeness and investor fit gaps.

This command takes no arguments. It always evaluates the current pitch.md against all investors.

---

## EXECUTION STEPS

### 1. READ REQUIRED FILES

- `pitch.md` — the document being evaluated (REQUIRED)
- `investors.yml` — investor thesis statements for gap analysis
- `config/profile.yml` — founder preferences

If `pitch.md` is missing, STOP: "pitch.md not found. Create it before running /pitch-eval."

### 2. CHECK SECTION COMPLETENESS

Evaluate each required section of pitch.md. Score 0-100:

| Section | What to Check | Score Criteria |
|---------|--------------|----------------|
| One-liner | Specific, not generic | "biological air purification" > "cleantech startup" |
| Problem | Has cited statistic (WHO, IEA, UN) | Real data = 100, vague = 40, missing = 0 |
| Solution | Explains defensible moat | IP + mechanism = 100, generic = 40 |
| Market | Bottoms-up sizing, not just TAM | TAM+SAM+beachhead = 100, TAM only = 50 |
| Traction | Real numbers (LOIs, pilots, revenue) | Numbers = 100, "interest" = 30, empty = 0 |
| Team | Non-empty with relevant credentials | Full team = 100, partial = 60, empty = 0 |
| Ask | Specific amount + instrument + use of funds | All three = 100, amount only = 50 |
| Use of Funds | Sums to ~100%, specific allocations | Detailed = 100, vague = 40 |

**Overall Completeness Score:** Average of all section scores

### 3. IDENTIFY INVESTOR FIT GAPS

For each A/B-grade investor in investors.yml:
- Read their thesis statement
- Compare against pitch.md framing
- Identify where pitch language DOESN'T match their thesis language
- Flag gaps that would hurt fit

Example gaps:
- Investor thesis mentions "deep-tech" but pitch doesn't emphasize IP defensibility
- Investor focuses on "Nordic founders" but pitch doesn't mention Baltic geography
- Investor values "revenue traction" but pitch only shows LOIs

### 4. FLAG PLACEHOLDER SECTIONS

Check for:
- Empty fields: `[TODO]`, `[TBD]`, `{placeholder}`
- Sections with less than 2 sentences
- Missing statistics or citations
- Generic statements that could apply to any startup

### 5. GENERATE REPORT

Save to `/reports/pitch-eval-{YYYY-MM-DD}.md`:

```markdown
# Pitch Evaluation Report — {YYYY-MM-DD}

## Overall Score: {0-100}/100

## Section Scores

| Section | Score | Status | Issue |
|---------|-------|--------|-------|
| One-liner | {score} | {pass/warn/fail} | {issue if any} |
| Problem | {score} | {pass/warn/fail} | {issue if any} |
| Solution | {score} | {pass/warn/fail} | {issue if any} |
| Market | {score} | {pass/warn/fail} | {issue if any} |
| Traction | {score} | {pass/warn/fail} | {issue if any} |
| Team | {score} | {pass/warn/fail} | {issue if any} |
| Ask | {score} | {pass/warn/fail} | {issue if any} |
| Use of Funds | {score} | {pass/warn/fail} | {issue if any} |

## Investor Fit Gaps

### {Investor 1 — Firm Name} (Grade: {X})
- **Their thesis:** "{thesis quote}"
- **Gap:** {what's missing from pitch that would resonate with them}
- **Fix:** {specific recommendation}

### {Investor 2 — Firm Name} (Grade: {X})
- **Their thesis:** "{thesis quote}"
- **Gap:** {what's missing}
- **Fix:** {recommendation}

(Continue for all A/B-grade investors)

## Placeholder Warnings

- [ ] {Section}: {specific placeholder or empty field found}
- [ ] {Section}: {another issue}

## Recommendations (Priority Order)

1. **{Highest priority fix}** — impacts {N} investor fits
2. **{Second priority}** — impacts {N} investor fits
3. **{Third priority}** — general completeness

## Readiness Assessment

- Ready for A-grade outreach? {Yes/No — reason}
- Ready for meetings? {Yes/No — reason}
- Ready for due diligence? {Yes/No — reason}
```

### 5b. WRITE PITCH SCORE CACHE

After computing the overall score and section scores, write `config/pitch-score.json`:

1. Get pitch.md hash: `node scripts/pitch-gate.js print-hash`
2. Write the file with this exact structure:
```json
{
  "pitch_hash": "{hash from step 1}",
  "pitch_score": {overall_score},
  "evaluated_at": "{YYYY-MM-DD}",
  "section_scores": {
    "one_liner": {score}, "problem": {score}, "solution": {score},
    "market": {score}, "traction": {score}, "team": {score},
    "ask": {score}, "use_of_funds": {score}
  },
  "gaps": [
    "{Section}: {issue} ({score}/100)",
    "{Section}: {issue} ({score}/100)"
  ]
}
```
`gaps` = sections scoring below 75, formatted as "{Label}: {specific issue} ({score}/100)". Include up to 5.

Confirm: `node scripts/pitch-gate.js` → should print PASS / WARN / BLOCKED.

### 6. REPORT TO USER

```
Pitch Evaluation Complete — {date}

Overall Score: {score}/100

Section Breakdown:
  One-liner:     {score} {status}
  Problem:       {score} {status}
  Solution:      {score} {status}
  Market:        {score} {status}
  Traction:      {score} {status}
  Team:          {score} {status}
  Ask:           {score} {status}
  Use of Funds:  {score} {status}

Critical Gaps: {N} issues found
Investor Fit Gaps: {N} mismatches with A/B-grade investors

Report: /reports/pitch-eval-{date}.md

{If score < 70}: WARNING: Pitch has significant gaps. Fix before running /outreach-gen.
{If score >= 85}: Pitch is strong. Ready for outreach.
```

---

## EVALUATION STANDARDS

- Score HONESTLY — inflated scores help no one
- Flag placeholder sections PROMINENTLY — they're deal-breakers
- Investor fit gaps are MORE important than generic completeness
- Specific recommendations > vague "improve this section"
- If pitch.md has empty sections, recommend filling them BEFORE outreach

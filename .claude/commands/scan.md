Execute the /scan investor discovery command with arguments: $ARGUMENTS

Parse the arguments as: [source] [sector] [stage] [geography]
Example: signal cleantech pre-seed europe

---

## EXECUTION STEPS

### 1. PARSE & VALIDATE INPUTS

Parse $ARGUMENTS into:
- source (first arg): must be one of [signal, crunchbase, angellist, landscape.vc, dealroom]
- sector (second arg): e.g. cleantech, water, biotech, air-quality, energy
- stage (third arg): must be one of [pre-seed, seed, series-a, series-b]
- geography (fourth arg): e.g. europe, baltics, nordics, us, global, dach, malta

If any argument is missing or invalid, stop and ask the user to correct.

### 2. READ CONTEXT FILES

Read these files for context:
- `pitch.md` — to understand what sector/stage/geography we're targeting
- `config/profile.yml` — to get check size preferences and geography priorities
- `investors.yml` — to check for duplicates later

### 3. SEARCH THE SOURCE

Use WebSearch to find real investors matching the filters. Search queries:
- "{source} {sector} {stage} venture capital {geography} 2025 2026"
- "{sector} VC fund {geography} pre-seed seed investors"
- "top {sector} investors {geography} early stage"

For each result, extract:
- Firm name
- Website URL
- Investment stage(s)
- Sector focus
- Geography
- Check size range (if available)
- Thesis statement (from their website "about" or "thesis" page)
- Notable portfolio companies

Use WebFetch on investor websites to get thesis statements and portfolio data.

### 4. STANDARDIZE DATA

For each discovered investor, format as:
```yaml
- id: {firm-name-kebab-case}
  firm: {Full Firm Name}
  website: https://...
  stage: ["{stage1}", "{stage2}"]
  sector: ["{sector1}", "{sector2}"]
  geography: ["{geo1}", "{geo2}"]
  check_size: "{range}"
  thesis: "{1-2 line thesis from their website}"
  notes: "{source} discovery | {today's date YYYY-MM-DD}"
  status: identified
  fit_score: null
```

### 5. DEDUPLICATE

Compare each new investor against existing `investors.yml`:
- If firm name matches (case-insensitive) → SKIP
- If website domain matches → SKIP
- Otherwise → ADD to new list

### 6. SAVE RESULTS

**Append new investors to `investors.yml`:**
- Add new entries at the end of the investors list
- Preserve all existing entries unchanged
- Do NOT overwrite or modify existing investors

**Save scan results to `pipeline/scan-results-{YYYY-MM-DD}.yml`:**
```yaml
investors:
  - id: ...
    firm: ...
    ...
```

### 7. GENERATE SCOUT REPORT

Create `/reports/scout-{YYYY-MM-DD}.md` with:

```markdown
# Investor Scout Report — {YYYY-MM-DD}

**Command:** `/scan {source} {sector} {stage} {geography}`

## Results

- **Source:** {source}
- **Filters:** {sector} + {stage} + {geography}
- **Total Discovered:** {N}
- **Already in List:** {M}
- **New Added:** {N - M}

## New Investors Added

| Firm | Check Size | Stage | Geography | Thesis |
|------|-----------|-------|-----------|--------|
| ... | ... | ... | ... | ... |

## Deduplication Details

**Skipped (already in investors.yml):**
- {firm names that were duplicates}

## Next Steps

1. Run `/fit-score all` to rank all investors including new entries
2. Run `/thesis-match {investor-id}` on top candidates
3. Run `/outreach-gen grade:B` to generate emails for B-grade investors
```

### 8. REPORT TO USER

Print summary:
```
Scout Complete

Source: {source}
Filters: {sector} + {stage} + {geography}

Results:
  - New investors discovered: {N - M}
  - Already in list: {M}
  - Total investors now: {total}

Report: reports/scout-{date}.md

Next: /fit-score all  (to rank new investors)
```

---

## ANTI-PATTERNS (NEVER DO)

- Do NOT add investors based on brand name alone
- Do NOT fabricate thesis statements — use only real quotes from investor websites
- Do NOT hallucinate portfolio companies — verify with WebSearch/WebFetch
- Do NOT add investors with check sizes >10x our ask (stage mismatch)
- Do NOT add corporate VCs unless config/profile.yml has prefer_strategic: true
- Do NOT skip deduplication
- Do NOT overwrite existing investors.yml entries

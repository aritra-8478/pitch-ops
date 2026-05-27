# Mode: investor-scout
# Find new investor leads from public VC databases and directories.

**Slash Command:** `/scan [source] [sector] [stage] [geography]`

## Usage Examples
```
/scan signal cleantech pre-seed europe
/scan crunchbase water seed global
/scan angellist biotech seed baltics
```

## Inputs
- **Command arguments:** source, sector, stage, geography
- **pitch.md** — sector, stage, geography, ask size (for context)
- **config/profile.yml** — min/max check size, geography preferences
- **investors.yml** — existing investor database (for deduplication)

## Supported Sources
| Source | URL | Best For |
|--------|-----|----------|
| `signal` | signal.nfx.com | Institutional VC searches |
| `crunchbase` | crunchbase.com | Firm portfolios, thesis analysis |
| `angellist` | angellist.com/wellfound | Angels and micro-VCs |
| `landscape.vc` | landscape.vc | European VC ecosystem |
| `dealroom` | dealroom.co | European startups/investors |

---

## Execution Logic

### 1️⃣ PARSE COMMAND INPUT
```
Input: /scan signal cleantech pre-seed europe
Parsed:
  - source: "signal"
  - sector: "cleantech"
  - stage: "pre-seed"
  - geography: "europe"
```

### 2️⃣ VALIDATE INPUTS
- Confirm source is in [signal, crunchbase, angellist, landscape.vc, dealroom]
- Confirm sector is valid (cleantech, water, biotech, etc.)
- Confirm stage is in [pre-seed, seed, series-a, series-b]
- Confirm geography is valid (europe, baltics, nordics, us, global, etc.)
- If invalid, stop and ask user to correct

### 3️⃣ SEARCH SOURCE
Execute search based on source:

**Signal NFX (signal.nfx.com):**
- Navigate to: https://signal.nfx.com
- Filter by: Stage={stage}, Sector={sector}, Geography={geography}
- Extract from results table:
  - Firm name
  - Investor website
  - Check size range
  - Stages invested
  - Sectors
  - Geography
  - Notable portfolio companies

**Crunchbase (crunchbase.com):**
- Search: investors + {sector} + {geography}
- Filter: stage = {stage}
- Extract:
  - Firm name + URL
  - Founded year
  - Check size / AUM
  - Thesis description
  - Portfolio sample

**AngelList / Wellfound (angellist.com):**
- Search: {sector} + {geography} + {stage}
- Extract:
  - Angel/micro-VC name
  - Twitter/LinkedIn profile
  - Investment range
  - Portfolio companies

**Landscape.vc (landscape.vc):**
- Filter: {geography} = europe
- Search for {sector} funds
- Extract:
  - Firm name + website
  - Check size
  - Stage focus
  - Geography

**Dealroom.co (dealroom.co):**
- Filter: {geography}
- Search: {sector} investors
- Extract:
  - Firm + website
  - Check size
  - Investment stage
  - Portfolio

### 4️⃣ STANDARDIZE DATA
For each discovered investor, create standardized record:
```yaml
- id: {firm-name-kebab-case}
  firm: {Full Firm Name}
  website: https://...
  stage: [pre-seed, seed]              # array
  sector: [cleantech, sustainability]  # array
  geography: [Europe, Baltic]          # array
  check_size: "€150K–€1M"
  thesis: "{1-2 line thesis statement}"
  notes: "Signal NFX discovery | {YYYY-MM-DD}"
  status: identified
  fit_score: null
```

### 5️⃣ DEDUPLICATE AGAINST investors.yml
Load existing `investors.yml` and check each new investor:
```
For each new investor:
  If firm name matches existing (case-insensitive) → SKIP (already in list)
  If website domain matches → SKIP (already in list)
  If neither match → ADD to new_investors list
```

Output dedup stats:
- Total discovered: {N}
- Already in list: {M}
- New entries: {N - M}

### 6️⃣ APPEND TO investors.yml
```
1. Read existing investors.yml
2. Preserve all existing entries
3. Add new_investors list at end
4. Save updated investors.yml
5. Do NOT overwrite existing entries
```

### 7️⃣ LOG SCOUTING SESSION
Create report: `/reports/scout-{YYYY-MM-DD}.md`

```markdown
# Investor Scout Report — {YYYY-MM-DD}

**Command:** `/scan {source} {sector} {stage} {geography}`

## Results

- **Source:** {source}
- **Filters:** {sector} + {stage} + {geography}
- **Total Discovered:** {N}
- **Already in List:** {M}
- **New Added:** {N - M}

## New Investors

| Firm | Check Size | Stage | Geography |
|------|-----------|-------|-----------|
| {firm1} | {check1} | {stage1} | {geo1} |
| ... |

## Deduplication Details

**Skipped (already in investors.yml):**
- {firm_name} (already has: {status})
- ...

## Next Steps

1. Run `/fit-score all` to rank all investors (including new ones)
2. Run `/thesis-match {investor-id}` on top 5 new entries
3. Run `/outreach-gen grade:B` to generate emails for B-graders
```

### 8️⃣ CONFIRM & REPORT TO USER
```
✅ Scout Complete

Source: {source}
Filters: {sector} + {stage} + {geography}

📊 Results:
  - New investors discovered: {N - M}
  - Already in list: {M}
  - Total investors now: {old_total + (N - M)}

📝 Report: reports/scout-{date}.md

🔍 Next: /fit-score all  (to rank new investors)
```

---

## Anti-Patterns (NEVER DO)

❌ Do not add investors based on brand name alone (e.g., "big VC" = must be A-grade)
❌ Do not add investors who explicitly state "not investing in hardware" when pitch is physical product
❌ Do not add corporate VCs unless `prefer_strategic: true` in config/profile.yml
❌ Do not add investors with check sizes > 10x your ask (stage mismatch)
❌ Do not fabricate thesis statements—use only quoted thesis from investor website
❌ Do not hallucinate portfolio companies—use only verified public data
❌ Do not skip deduplication (prevents duplicate entries in investors.yml)

---

## Implementation Status

✅ **EXECUTABLE** — This mode file contains full execution logic
- When user types `/scan signal cleantech pre-seed europe`
- Claude reads this mode file
- Claude executes steps 1-8 sequentially
- Results append to investors.yml and saved to reports/
- No separate scripts needed

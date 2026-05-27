# /scan Executor — Quick Start Guide

## Install & Setup (One-Time)

```bash
# 1. Navigate to pitch-ops directory
cd /Users/aritrahomroy/claude-skills/pitch-ops

# 2. Install dependencies
npm install

# 3. Download Playwright browsers
npx playwright install chromium
```

## Basic Usage

```bash
# Search Signal NFX for cleantech pre-seed investors in Europe
node scripts/scan-executor.js signal cleantech pre-seed europe

# Search for biotech seed investors globally
node scripts/scan-executor.js signal biotech seed global

# Search for water tech investors in Baltics
node scripts/scan-executor.js signal water pre-seed baltics
```

## Output

The executor creates two files:

### 1. New Investors (YAML)
**File:** `pipeline/scan-results-2026-05-05.yml`

Contains investor data ready for review:
- Firm name
- Website
- Funding stage
- Geography
- Check size (if available)

### 2. Scout Report (Markdown)
**File:** `reports/scout-2026-05-05.md`

Summary showing:
- Search parameters used
- Number of new investors found
- Number of duplicates filtered
- List of each new investor
- Next steps

## Workflow Example

```bash
# 1. Discover new investors
node scripts/scan-executor.js signal cleantech pre-seed europe

# Output:
# ✓ Found 12 new investors
# ✓ Report saved: reports/scout-2026-05-05.md
# ✓ Results saved: pipeline/scan-results-2026-05-05.yml

# 2. Review the report
cat reports/scout-2026-05-05.md

# 3. Review the results
cat pipeline/scan-results-2026-05-05.yml

# 4. If happy, manually add to investors.yml:
# - Copy investor entries from scan-results file
# - Fill in missing fields (sector, thesis, portfolio)
# - Add to investors.yml
# - Change status: identified → not_contacted

# 5. Score new investors
node modes/fit-score.js all

# 6. Generate outreach
node modes/outreach-gen.js grade:A
```

## Parameters Explained

| Parameter | What to Use | Examples |
|-----------|------------|----------|
| **Source** | VC database | `signal` (others coming soon) |
| **Sector** | Industry vertical | `cleantech`, `biotech`, `water`, `saas` |
| **Stage** | Funding stage | `pre-seed`, `seed`, `series-a` |
| **Geography** | Region | `europe`, `baltics`, `global`, `us`, `nordics` |

## What Happens If Signal NFX Blocks?

The executor detects when Signal NFX blocks automated access and provides:

1. **Manual search instructions** (step-by-step)
2. **Alternative sources** (Crunchbase, AngelList, dealroom)
3. **API access option** (email Signal NFX for institutional access)
4. **Fallback process** (how to do manual batch collection)

All of this is saved to `reports/scout-[DATE].md` automatically.

## Common Issues

### Error: "Cannot find module 'playwright'"
**Solution:** Run `npm install`

### Error: "Executable doesn't exist"
**Solution:** Run `npx playwright install chromium`

### Error: "Invalid source: crunchbase"
**Solution:** Crunchbase support coming soon. For now, use `signal` or manual search.

### Signal NFX returns "requires manual review"
**Solution:** This is normal! Signal NFX blocks headless browsers. Follow the manual review instructions in the generated report.

## Supported Sources

| Source | Status | How It Works |
|--------|--------|-------------|
| **Signal NFX** | ✓ Ready | Playwright scraper + fallback |
| **Crunchbase** | 🚧 Coming | Paid API or manual |
| **AngelList** | 🚧 Coming | Manual (robots.txt blocked) |
| **dealroom** | 🚧 Coming | Manual (Cloudflare) |

## Next: Integrate with /scan Command

In pitch-ops Claude.md, the `/scan` command will execute this:

```
/scan signal cleantech pre-seed europe
  ↓
Runs: node scripts/scan-executor.js signal cleantech pre-seed europe
  ↓
Creates: pipeline/scan-results-[DATE].yml
  ↓
Creates: reports/scout-[DATE].md
```

## Tips

1. **Start narrow:** Search one sector/stage/region at a time
2. **Review dedups:** Check the "Duplicates Filtered" section to avoid duplicates
3. **Add manual context:** After discovery, add sectors/thesis/portfolio context
4. **Use /fit-score next:** Once in investors.yml, score all investors to prioritize
5. **Batch weekly:** Run scans once/week for consistent pipeline growth

## Questions?

See [SCAN_EXECUTOR.md](SCAN_EXECUTOR.md) for detailed documentation.

---

**Quick Start Version:** 1.0
**Status:** Ready to use

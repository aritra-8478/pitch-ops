# Data Sources — Building a 10K+ Investor Database for Free

pitch-ops ships with 10 example investors. This guide shows you how to import
**10,000+ real investors** in under 10 minutes using free, publicly available databases.

---

## Quick Start

```bash
# 1. Download a free investor list (see sources below)
# 2. Drop the file into data/imports/
cp ~/Downloads/openvc-export.csv data/imports/

# 3. Import
node scripts/data-sources.js import-csv --file data/imports/openvc-export.csv

# 4. Query
node scripts/investor-db.js query --stage seed --sector foodtech --geo us
```

---

## Free Data Sources

### 1. OpenVC (16,000+ investors — recommended)

**URL:** https://openvc.app/search

**How to download:**
1. Go to openvc.app/search
2. Use filters if you want (stage, geography, sector)
3. Click **Export CSV** (top-right, free, no login required)
4. Save as `openvc-export.csv`

**Import:**
```bash
node scripts/data-sources.js import-openvc --file data/imports/openvc-export.csv
# or via /import: /import openvc openvc-export.csv
```

**Coverage:** 16,000+ VCs globally. Stage, sector, geography, ticket size, partner names.

---

### 2. VC Intelligence — SEC EDGAR Dataset (6,500+ investors)

**URL:** SEC EDGAR Form ADV filings (public regulatory data)

**How to download:**
1. Search GitHub for "vc-intelligence" or "SEC EDGAR VC dataset"
   - One maintained source: github.com/nicklockwood/investor-data (check current availability)
   - SEC directly: https://www.sec.gov/cgi-bin/browse-edgar (Form ADV)
2. Download the JSON file
3. Save as `vc-intelligence.json`

**Import:**
```bash
node scripts/data-sources.js import-vc-intel --file data/imports/vc-intelligence.json
# or via /import: /import vc-intel vc-intelligence.json
```

**Coverage:** US-registered investment advisers. AUM, filing dates, fund size.
Note: Regulatory data — fewer consumer-facing details than OpenVC.

---

### 3. FindFunding.vc (US/Canada, pre-seed to Series A)

**URL:** https://findfunding.vc

**How to download:**
1. Create a free account at findfunding.vc
2. Search for investors (filter by stage/sector)
3. Export CSV from the results page

**Import:**
```bash
node scripts/data-sources.js import-findfunding --file data/imports/findfunding.csv
# or via /import: /import findfunding findfunding.csv
```

**Coverage:** Curated US/Canada VCs. Strong on pre-seed and seed stage.

---

### 4. OpenBook (Open-Source Scraper)

**URL:** https://github.com/iloveitaly/openbook

**What it is:** Open-source Python scraper that aggregates VC data from public sources.

**How to use:**
```bash
git clone https://github.com/iloveitaly/openbook
cd openbook && pip install -r requirements.txt
python scrape.py --output investors.json
```

**Import:**
```bash
cp openbook/investors.json data/imports/openbook.json
node scripts/data-sources.js import-csv --file data/imports/openbook.json
```

---

### 5. Any Custom CSV

If you have an investor spreadsheet from Notion, Airtable, Google Sheets, or
anywhere else — export as CSV and import:

```bash
node scripts/data-sources.js import-csv --file data/imports/my-investors.csv
```

The importer auto-detects common column names:

| Your column name | Mapped to |
|-----------------|-----------|
| name, firm, fund, company, investor, organization | `name` |
| website, url, web, homepage, link | `website` |
| stage, stages, investment stage, round | `stage` |
| sector, industry, focus, vertical, theme | `sector` |
| geography, location, country, region, market | `geography` |
| check_size, ticket_size, deal_size, typical_check | `check_size` |
| partner, contact, gp, managing_partner | `partner` |
| email, contact_email, partner_email | `email` |
| portfolio, investments, notable_portfolio | `portfolio` |

---

## Merge All Sources at Once

Drop multiple files into `data/imports/` and merge them in one command:

```bash
# Drop files
cp ~/Downloads/openvc-export.csv    data/imports/
cp ~/Downloads/vc-intelligence.json data/imports/
cp ~/Downloads/findfunding.csv      data/imports/

# Merge everything
node scripts/data-sources.js merge-all
# → Imported X new, Y duplicates removed, Z total investors
```

The merger:
1. Auto-detects format for each file (by filename pattern and extension)
2. Normalises all data to pitch-ops schema
3. Deduplicates across sources
4. Saves to `data/investor-database.json`

---

## Schema Reference

```json
{
  "name":          "Pale Blue Dot",
  "website":       "https://paleblue.vc",
  "stage":         ["pre-seed", "seed"],
  "sector":        ["climate", "cleantech", "sustainability"],
  "geography":     ["europe", "nordics", "global"],
  "check_size_min": 100000,
  "check_size_max": 500000,
  "partners": [
    { "name": "Hampus Jakobsson", "email": "hampus@paleblue.vc" }
  ],
  "portfolio": ["Einride", "Aira", "Watty"]
}
```

**Required:** `name`
**Strongly recommended:** `website`, `stage`, `sector`, `geography`
**Optional:** `check_size_min`, `check_size_max`, `partners`, `portfolio`

**Check sizes:** stored as integers in base currency (USD or EUR):
- `check_size_min: 100000` = $100K minimum
- `check_size_max: 2000000` = $2M maximum

**Stages:** normalised to: `pre-seed`, `seed`, `series-a`, `series-b`, `series-c`, `growth`

---

## Deduplication Rules

When importing or merging:

1. **Primary key:** domain extracted from `website` (e.g., `paleblue.vc`)
2. **Secondary key (if no website):** normalised firm name
3. **On conflict:** keep the record with **more fields filled in** (merges partial data)
4. **Cross-source:** a firm appearing in OpenVC and FindFunding is deduplicated; the
   merged record combines fields from both

---

## After Importing: Query and Export

```bash
# Query the full database
node scripts/investor-db.js query --stage seed --sector foodtech --geo us

# See database stats
node scripts/investor-db.js stats

# Export a filtered shortlist to investors.yml for scoring
node scripts/investor-db.js export \
  --filter "stage:seed,sector:foodtech,geo:us" \
  --out investors.yml
```

Then run the normal pitch-ops pipeline:
```
/fit-score all      # Score all investors in your shortlist
/outreach-gen top5  # Generate emails for top 5
/dashboard          # See pipeline dashboard
```

---

## Privacy Note

`data/investor-database.json` and `data/imports/` are gitignored — they will
never be committed to your repository. Your personal investor database stays
on your machine only.

---

## Source Resilience

pitch-ops never depends on a single external source. Your investor database is stored locally and belongs to you.

If any listed source becomes unavailable, changes structure, adds rate limits, or removes access:

1. Your existing data remains intact in `data/investor-database.json`
2. Use the generic CSV importer for any new source:
   ```bash
   node scripts/data-sources.js import-csv --file data/imports/your-file.csv
   ```
3. Export from any VC database (Crunchbase, Tracxn, PitchBook, LinkedIn) and import into pitch-ops
4. The `/research` command scrapes investor websites directly — no third-party database needed

pitch-ops is designed to work with whatever data you have, from whatever source you choose.

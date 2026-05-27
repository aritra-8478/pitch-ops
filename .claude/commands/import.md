Import investor databases from free open data sources. Arguments: $ARGUMENTS
Format: [source] [filename]

## Sources

| Command | Source | File type | Size |
|---------|--------|-----------|------|
| `openvc` | OpenVC export | CSV | 16,000+ investors |
| `vc-intel` | VC Intelligence (SEC EDGAR) | JSON | 6,500+ investors |
| `findfunding` | FindFunding.vc | CSV | US/Canada seed+ |
| `csv` | Any custom list | CSV or JSON | Any size |
| `merge` | All files in data/imports/ | auto | — |

## Mode: `openvc {filename}`
```bash
node scripts/data-sources.js import-openvc --file {filename}
```
Download from: openvc.app/search → Filter → Export CSV (free, no login)

## Mode: `vc-intel {filename}`
```bash
node scripts/data-sources.js import-vc-intel --file {filename}
```
Download from: github.com (see docs/DATA-SOURCES.md for repo link)

## Mode: `findfunding {filename}`
```bash
node scripts/data-sources.js import-findfunding --file {filename}
```
Download from: findfunding.vc → Export (free account required)

## Mode: `csv {filename}`
```bash
node scripts/data-sources.js import-csv --file {filename}
```
Accepts any CSV or JSON file. Auto-detects columns:
name/firm/company, website/url, stage, sector/industry,
geography/location/country, check_size/ticket_size,
partner/contact, email, portfolio

## Mode: `merge`
```bash
node scripts/data-sources.js merge-all
```
Merges all files in data/imports/ into one deduplicated database.
Drop any number of CSV/JSON files in data/imports/ and run merge.

## After importing

Query the database:
```bash
node scripts/investor-db.js query --stage seed --sector foodtech --geo us
node scripts/investor-db.js stats
```

Export a filtered shortlist to investors.yml:
```bash
node scripts/investor-db.js export --filter "stage:seed,sector:foodtech" --out investors.yml
```

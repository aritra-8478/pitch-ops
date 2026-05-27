Load investors from the bundled 1,136-investor database into investors.yml, filtered by location, type, or stage.

**Usage:**
- `/investors-load` — load top 50 investors, no filter
- `/investors-load --location europe` — filter by geography
- `/investors-load --type angel` — filter by investor type
- `/investors-load --stage pre-seed` — filter by stage
- `/investors-load --location india --type angel` — combine filters
- `/investors-load --limit 30` — control how many to load (default: 50)

**Arguments (all optional):**
- `--location [LOCATION]` — filter by location string (partial match, case-insensitive)
- `--type [TYPE]` — filter by investor type: `angel` or `vc`
- `--stage [STAGE]` — filter by stage: `pre-seed`, `seed`, `series-a`, etc.
- `--limit [N]` — max investors to add (default: 50)
- `--append` — append to existing investors.yml instead of asking (default: ask)
- `--replace` — replace investors.yml entirely (default: ask)

---

## Steps

### 1. Parse arguments

Extract `--location`, `--type`, `--stage`, `--limit` from `$ARGUMENTS`. Default limit: 50.

### 2. Load the database

Run:
```bash
node scripts/investor-db.js stats
```

This confirms the database is accessible and shows what's available. If it fails (no database), show setup instructions and stop.

### 3. Export filtered results to a temp file

Build the filter string from provided arguments:
- `--location europe` → `geo:europe`
- `--stage pre-seed` → `stage:pre-seed`
- `--type angel` → check `type` field in TSV directly

For type filtering (angel/vc), since `investor-db.js` doesn't filter on `_source` type, use the TSV directly:

```bash
# If --type is provided: filter the TSV by type column, then pass to export
# Otherwise: use investor-db.js export directly
```

**Path A — no type filter (use investor-db.js export):**
```bash
node scripts/investor-db.js export \
  --filter "stage:STAGE,geo:LOCATION" \
  --out /tmp/pitch-ops-load.yml
```
Only include filters that were specified. Omit empty ones.

**Path B — type filter provided:**
Read `data/investor-database.tsv` directly. Filter rows where the `type` column matches `--type` (case-insensitive). Also apply `--location` filter against the `location` column (partial match). Then build investors.yml entries manually from filtered rows.

### 4. Show a preview

Before writing, show a preview of what will be loaded:

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  INVESTORS-LOAD PREVIEW
  Source: data/investor-database.tsv (1,136 investors)
  Filters: location=europe, type=angel
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Found 47 matching investors. Loading top 30 (--limit 30).

Sample (first 5):
  1. Firm Name          [angel] London, UK
  2. Firm Name          [angel] Berlin, Germany
  3. Firm Name          [angel] Amsterdam, Netherlands
  4. Firm Name          [angel] Stockholm, Sweden
  5. Firm Name          [angel] Paris, France
  ... 25 more

```

### 5. Check existing investors.yml

Check if `investors.yml` already has content (more than the header/example block).

If it has existing investors:
```
investors.yml currently has X investors.
  [a] Append these N new investors
  [r] Replace investors.yml with just these N investors
  [q] Quit without changes
```

Wait for the user's choice. If `--append` flag was passed, default to append without asking. If `--replace`, default to replace.

### 6. Write to investors.yml

Write the filtered investors in investors.yml format:

```yaml
# Loaded by /investors-load — {date}
# Filters: {filters applied}
# Source: data/investor-database.tsv

investors:
  - id: {slugified-firm-name}
    firm: {company}
    website: {website}
    stage: [{stage list or "pre-seed, seed" for angels}]
    sector: []
    geography: [{location}]
    check_size: null
    partners:
      - name: {contact name}
        title: {title}
        email: {email}
    status: identified
    fit_score: null
    fit_grade: null
```

For investors where `type=angel` and no stage data exists, default to `[pre-seed, seed]`.

### 7. Confirm and suggest next step

```
✓ {N} investors loaded into investors.yml

NEXT STEPS
  /fit-score all     — score all loaded investors for PrānaPure fit
  /scan signal [sector] [stage] [geo]  — discover more investors via web research
  /pipeline [args]   — run the full scan → score → outreach flow
```

---

## Rules

- **Never overwrite without confirmation** unless `--append` or `--replace` flags are set
- **Never add investors with empty firm names** — skip rows where `company` is blank
- **Dedup against existing investors.yml** — check `firm` field before appending
- **Respect the limit** — never load more than `--limit` investors in one run
- **Show the count** — always tell the user how many matched vs how many will be loaded
- **If database is missing**: show setup instructions
  ```
  investor-database.tsv not found in data/.
  The bundled investor database should be at: data/investor-database.tsv
  Check that the file exists, then re-run /investors-load.
  ```

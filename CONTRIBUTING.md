# Contributing to pitch-ops

## Data Flow Diagrams

### Investor data flow

```
data/investor-database.tsv
  └─► investor-db.js tsv-import ──────────► data/investor-database.json
                                                        │
                                           investor-db.js loadDb()
                                                        │
                                                        ▼
                                  /investors-load ──► investors.yml
                                                        │
                          ┌─────────────────────────────┤
                          │                             │
                          ▼                             ▼
                  /thesis-match              /fit-score (writes score)
                          │                             │
                          ▼                             ▼
                  cache/{id}.json ◄───────────────────◄┘
                          │
                  /outreach-gen
                          │
                          ▼
                  outreach/drafts/{id}-email.md
                          │
                  /one-pager
                          │
                          ▼
                  outreach/pdfs/{id}-one-pager.pdf
                          │
                  /review → human approval → send
```

### Deck data flow

```
data/pitch-deck-library/raw/*.pdf
          │
          ▼  pitch-library-import.js
data/pitch-deck-library/processed/{deck}-analysis.json
          │
          ▼  (AI aggregation, manual curation)
data/pitch-deck-library/patterns/benchmarks.json
          │
          ├──► /deck-analyze   reads pitch.md + patterns → grade card
          ├──► /deck-benchmark reads patterns → comparison table
          └──► /deck-suggest   reads patterns → slide checklist
```

### Founder data flow

```
/founder-profile-init  (interactive Q&A)
          │
          ▼
data/pitch-deck-library/founder-profile.md
          │
          ├──► /founder-fit            matches vs. patterns/benchmarks.json
          └──► /founder-fit-reference  surfaces comparable deck profiles
```

---

## Architecture Quick Reference

### Scripts (`scripts/`)

All scripts are kebab-case, self-contained Node.js CLIs (no cross-script `require`).

| Script | What it does |
|--------|--------------|
| `investor-db.js` | Primary investor database CLI — query, stats, TSV import, phone-lookup |
| `data-sources.js` | Import external investor CSVs/JSONs into `data/investor-database.json` |
| `cache-manager.js` | Read/write/validate per-investor cache files in `cache/` |
| `batch-progress.js` | Checkpoint manager for multi-investor batch runs — survives session limits |
| `pitch-gate.js` | Quality gate — blocks outreach if pitch score < 60 or eval is stale |
| `pitch-library-import.js` | Import pitch deck PDFs into `data/pitch-deck-library/raw/` and extract JSON |
| `scan-executor.js` | Mock/live investor scan — returns matching investors by sector/stage/geo |
| `outcome-tracker.js` | Log outreach outcomes and analyze reply patterns |
| `generate-one-pager.js` | Render investor-tailored one-pager HTML → PDF via Puppeteer |
| `render-draft.js` | Render any markdown file as a styled HTML preview in the browser |
| `dashboard.js` | Generate `dashboard.html` from `investors.yml` + cache + drafts |

### Commands (`.claude/commands/`)

All commands are kebab-case markdown files processed by Claude.

| Command | Purpose |
|---------|---------|
| `getting-started` | Onboarding guide — walks through the first flow, beginner-friendly |
| `scan` | Discover new investors by sector, stage, geography using web research |
| `investors-load` | Load investors from `data/investor-database.json` into `investors.yml` |
| `thesis-match` | Deep-research one investor's thesis alignment — writes `cache/{id}.json` |
| `fit-score` | Score investors across 7 dimensions — updates `investors.yml` + cache |
| `outreach-gen` | Draft one personalized cold email grounded in the investor's thesis |
| `one-pager` | Generate investor-tailored exec summary PDF via `generate-one-pager.js` |
| `pipeline` | Full orchestration: scan → score → draft for a cohort of investors |
| `investors-batch` | Parallel batch pipeline with quality gates and session-limit guards |
| `review` | Human review queue — inspect and approve drafts before anything sends |
| `track` | Update investor pipeline status in `investors.yml` |
| `follow-up` | Draft follow-up emails for investors in `replied` status |
| `outcome` | Log and analyze outreach outcomes via `outcome-tracker.js` |
| `pitch-eval` | Score `pitch.md` completeness and write `config/pitch-score.json` |
| `deck-analyze` | Score a pitch deck against pattern benchmarks, output A–F grade card |
| `deck-benchmark` | Pull quantitative benchmarks for a category + stage from pattern library |
| `deck-suggest` | Generate slide-order checklist and must-include elements by category |
| `founder-fit` | Match founder background against successful deck patterns |
| `founder-fit-reference` | Surface 3–5 comparable reference decks for a category + stage |
| `founder-profile-init` | Interactive onboarding to build `founder-profile.md` |
| `import` | Import investors from external data sources via `data-sources.js` |
| `research` | Scrape and cache investor data for a single investor |
| `db` | Query the investor database interactively via `investor-db.js` |
| `dashboard` | Generate and open the pipeline dashboard via `dashboard.js` |

### Data files

| File / Directory | Format | Purpose |
|-----------------|--------|---------|
| `pitch.md` | Markdown | Your pitch — source of truth for all scoring and outreach |
| `investors.yml` | YAML | Active investor list with scores, status, and contact info |
| `config/profile.yml` | YAML | Raise preferences: sector, stage, check size, geography |
| `config/pitch-score.json` | JSON | Cached pitch quality score written by `/pitch-eval` |
| `data/investor-database.json` | JSON | 2,786-entry investor database (primary runtime source) |
| `data/investor-database.tsv` | TSV | Canonical source for `investor-database.json` — reimport with `tsv-import` |
| `data/investor-database.example.json` | JSON | Sanitized example database safe to commit |
| `data/investor-phones-private.json` | JSON | Local-only phone data — gitignored, never committed |
| `data/pitch-deck-library/raw/` | PDF | Raw pitch deck files — gitignored locally |
| `data/pitch-deck-library/processed/` | JSON | Per-deck extracted analysis — gitignored locally |
| `data/pitch-deck-library/patterns/` | JSON | Aggregated structural patterns — safe to commit |
| `data/pitch-deck-library/founder-profile.md` | Markdown | Founder background built by `/founder-profile-init` |
| `cache/{investor-id}.json` | JSON | Per-investor research cache written by `thesis-match` |
| `outreach/drafts/` | Markdown | Email drafts for human review — gitignored |
| `outreach/pdfs/` | PDF | One-pager PDFs — gitignored |
| `pipeline/batch-progress.json` | JSON | Checkpoint state for batch runs |
| `pipeline/outcomes.json` | JSON | Outreach outcome log written by `outcome-tracker.js` |

---

## Naming Conventions

| Layer | Convention | Examples |
|-------|-----------|---------|
| Scripts (`scripts/*.js`) | kebab-case | `investor-db.js`, `generate-one-pager.js` |
| Commands (`.claude/commands/*.md`) | kebab-case | `fit-score.md`, `outreach-gen.md` |
| Investor IDs in `investors.yml` | kebab-case | `pale-blue-dot`, `contrarian-ventures` |
| Cache files | `{investor-id}.json` | `pale-blue-dot.json` |
| Draft files | `{investor-id}-email-{date}.md` | `contrarian-ventures-email-2026-05-14.md` |

**Note on command vs. script naming:** Commands use short user-facing names (`one-pager`, `outreach-gen`). Scripts use descriptive internal names (`generate-one-pager.js`, `scan-executor.js`). This is intentional — don't rename either layer to match the other.

---

## Hidden Dependencies

These implicit ordering requirements are not enforced by the code — they fail silently or with unhelpful errors if violated.

| If you run... | It silently requires... | Exit behavior if missing |
|---------------|------------------------|--------------------------|
| `/outreach-gen` or `/pipeline` | `/pitch-eval` run first (creates `config/pitch-score.json`) | `pitch-gate.js` exits 1 — "must run /pitch-eval first" |
| `/outreach-gen` or `/pipeline` | `/pitch-eval` re-run after `pitch.md` changes | `pitch-gate.js` exits 2 — "stale, re-run /pitch-eval" |
| `/thesis-match`, `/fit-score`, `/outreach-gen` | `investors.yml` populated (via `/investors-load` or `/scan`) | Investor ID not found — silent empty output |
| `generate-one-pager.js` | `npm install` completed (Puppeteer) | `Cannot find module 'puppeteer'` |
| `batch-progress.js complete/fail/resume` | `batch-progress.js init` called first | Missing `pipeline/batch-progress.json` — JSON parse error |
| `data-sources.js import-*` | Source CSV/JSON downloaded to `data/imports/` | File not found error |
| `cache-manager.js validate {id}` | `thesis-match` run for that investor | Reports fields as empty/missing |
| `outcome-tracker.js analyze` | `/outreach-gen` has produced drafts | Analysis runs but shows no reply-rate patterns |

**Dependency chain summary:**

```
/pitch-eval               ← required before any outreach
  ↓
/investors-load or /scan  ← required before scoring/emailing
  ↓
/thesis-match             ← recommended before /fit-score
  ↓
/fit-score                ← required before /outreach-gen (for A/B gate)
  ↓
/outreach-gen             ← produces drafts
  ↓
/review                   ← human approval before send
```

---

## How to Add a New Command

**Step 1 — Create the command file**

```
.claude/commands/your-command.md
```

Open with a one-line purpose statement. Use `$ARGUMENTS` for user input. Keep files under 80 lines — extract logic into a script if the command needs more.

Template:
```markdown
Execute the /your-command with arguments: $ARGUMENTS

Parse $ARGUMENTS as: [arg1] [arg2]

Modes:
- `your-command arg1`   — does X
- `your-command all`    — does X for all investors

## Rules
- Read from: [which files]
- Write to:  [which files]
- Never:     [anti-patterns]
```

**Step 2 — Register the command**

Add a row to the command table in `README.md` under the appropriate section (Deck Analysis or Investor Pipeline). Add the command to the command list in `getting-started.md`.

**Step 3 — Document dependencies**

If your command reads a file written by another command, add a row to the Hidden Dependencies table in `CONTRIBUTING.md`. If it calls a script, add the script to the scripts table.

---

## How to Contribute

### Add a new data source

1. Add an import function to `scripts/data-sources.js`
2. Map source columns to the pitch-ops schema (see `docs/DATA-SOURCES.md` — Schema Reference)
3. Add source description and download instructions to `docs/DATA-SOURCES.md`
4. Register the source in `.claude/commands/import.md`

### Add a new scoring dimension

1. Edit `.claude/commands/fit-score.md` — add the dimension with its weight
2. Ensure all dimension weights still sum to 100%
3. Update `scripts/cache-manager.js` `validate` command to check the new field
4. Update the TSV ranking header in `getLatestTsvPath()` if adding a column

### Improve email generation

1. Document the new pattern in `.claude/commands/outreach-gen.md`
2. Add a new voice style to `config/profile.example.yml` options
3. Test with `/outreach-gen {investor-id}` and verify the self-review checklist passes

---

## Rules

- **Never add code that auto-sends emails** — all drafts go to `outreach/drafts/` for human review
- **Never hardcode a startup name** — always read from `config/profile.yml` or the data JSON passed in
- **Keep command files under 80 lines** — if a command needs more, extract logic into a script
- **Always triple-write** — after scoring, update cache JSON + `investors.yml` + ranking TSV
- **No cross-script `require()`** — each script in `scripts/` must be runnable standalone
- **No paid API dependencies** — all scripts must work with free-tier or public data only
- **Run `/pitch-eval` after editing `pitch.md`** — the gate checks content hash, not timestamp

# pitch-ops — Command Reference

All commands are run inside Claude Code (`claude`). Type the command and press Enter.

→ Back to [README.md](../README.md)

---

## Onboarding

| Command | What it does |
|---------|-------------|
| `/getting-started` | Onboarding guide — what each file does and which commands to run first |
| `/founder-profile-init` | Interactive Q&A to build `founder-profile.md` (10 guided questions) |

---

## Pitch Quality

| Command | What it does |
|---------|-------------|
| `/pitch-eval` | Score `pitch.md` completeness and write `config/pitch-score.json` — required before outreach |

---

## Investor Discovery

| Command | Arguments | What it does |
|---------|-----------|-------------|
| `/scan` | `[source] [sector] [stage] [geo]` | Discover new investors by scraping VC databases |
| `/investors-load` | `[--location] [--type] [--stage]` | Load investors from the bundled 2,786-investor database into `investors.yml` |
| `/import` | `[source] [filename]` | Import investors from external CSV/JSON into `data/investor-database.json` |
| `/research` | `{investor-id}` | Scrape and cache data for one investor |
| `/db` | `query \| stats \| phone-lookup` | Query the investor database directly |

---

## Scoring & Research

| Command | Arguments | What it does |
|---------|-----------|-------------|
| `/thesis-match` | `{investor-id}` | Deep thesis alignment research — reads fund docs, writes `reports/{id}-thesis.md` |
| `/fit-score` | `all \| {id} \| grade:A \| top5` | Score investors across 7 dimensions, grade A–F, triple-write to cache + yml + TSV |

---

## Outreach

| Command | Arguments | What it does |
|---------|-----------|-------------|
| `/outreach-gen` | `{id} \| top5 \| grade:A` | Draft one personalized cold email per investor (quality gate ≥7/10) |
| `/investors-batch` | `[sector] [stage] [geo]` | Parallel batch pipeline with session limits and quality gates |
| `/one-pager` | `{investor-id}` | Generate investor-tailored exec summary PDF via Puppeteer |
| `/review` | `all \| {id}` | Human review queue — inspect and approve drafts before anything sends |

---

## Pipeline Management

| Command | Arguments | What it does |
|---------|-----------|-------------|
| `/track` | `{id} {status}` | Update investor pipeline status in `investors.yml` |
| `/follow-up` | `{id}` | Draft follow-up email for an investor in `replied` status |
| `/outcome` | `log \| analyze \| status \| list` | Log outreach outcomes and analyze reply patterns |
| `/dashboard` | — | Generate and open `dashboard.html` from live pipeline data |
| `/pipeline` | `[source] [sector] [stage] [geo]` | Full orchestration: scan → score → draft for a cohort |

---

## Pitch Deck Analysis

| Command | Arguments | What it does |
|---------|-----------|-------------|
| `/deck-analyze` | `[category]` | Score your deck on 5 dimensions vs 100-deck benchmarks — specific fixes with data |
| `/deck-suggest` | `[category] [stage]` | Recommended slide order, must-include slides, word targets, pitfalls |
| `/deck-benchmark` | `[category] [stage]` | Raw benchmarks: slide count, words/slide, traction signals, fundraising ranges |
| `/founder-fit` | `[category]` | Match your founder-profile.md against successful founder patterns |
| `/founder-fit-reference` | `[category] [stage]` | Surface 3–5 instructive reference decks with key lessons |

**Valid categories:** `saas` · `fintech` · `marketplace` · `consumer` · `healthcare` · `devtools` · `ai` · `deeptech` · `media`

**Valid stages:** `pre-seed` · `seed` · `series-a` · `series-b` · `growth`

---

## Scoring Rubric

`/fit-score` grades investors across these 7 dimensions (weights from `config/profile.yml`):

| Dimension | Default Weight | What it measures |
|-----------|---------------|-----------------|
| Thesis Alignment | 30% | Does their thesis describe your sector and approach? |
| Stage Fit | 20% | Do they fund at your stage? |
| Geography Fit | 15% | Do they fund in your region? |
| Check Size Fit | 15% | Is your ask within their range? |
| Portfolio Signal | 10% | Related portfolio companies? (conflict check included) |
| Impact Alignment | 5% | ESG/impact mandate alignment? |
| Network Value | 5% | Strategic value beyond capital? |

**Grade thresholds:** A=85+ · B=70–84 · C=55–69 · D=40–54 · F=0–39

Weights are configurable in `config/profile.yml` under `scoring.weights`.

---

## Data Written Per Command

| Command | Writes to |
|---------|-----------|
| `/pitch-eval` | `config/pitch-score.json` |
| `/scan`, `/investors-load` | `investors.yml` |
| `/research` | `cache/{investor-id}.json` |
| `/thesis-match` | `reports/{id}-thesis.md`, `cache/{id}.json` |
| `/fit-score` | `reports/{id}-scorecard.md`, `cache/{id}.json`, `investors.yml`, `reports/investor-ranking-{date}.tsv` |
| `/outreach-gen` | `outreach/drafts/{id}-email-{date}.md`, `pipeline/session-counter.json` |
| `/one-pager` | `outreach/pdfs/{id}-one-pager.pdf` |
| `/track` | `investors.yml` |
| `/outcome log` | `pipeline/outcomes.json` |
| `/dashboard` | `dashboard.html` |

---

## Dependency Order

Run commands in this order — earlier commands produce files that later commands require:

```
/pitch-eval               ← required before any outreach
  ↓
/investors-load or /scan  ← required before scoring or emailing
  ↓
/thesis-match             ← recommended before /fit-score
  ↓
/fit-score                ← required before /outreach-gen (quality gate)
  ↓
/outreach-gen             ← produces drafts in outreach/drafts/
  ↓
/review                   ← human approval before sending
```

For full hidden dependency details, see [CONTRIBUTING.md](../CONTRIBUTING.md#hidden-dependencies).

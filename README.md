# pitch-ops

[![MIT License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node 18+](https://img.shields.io/badge/node-18%2B-brightgreen)](https://nodejs.org)
[![Claude Code](https://img.shields.io/badge/requires-Claude%20Code-blueviolet)](https://claude.ai/code)

> **VCs use AI to filter founders. pitch-ops gives founders AI to filter VCs.**

Open-source fundraising agent that researches investors, scores thesis fit across 7 dimensions, and drafts personalized cold emails — all from your terminal.

Unlike templates and spreadsheets, it reads actual investor docs, checks portfolio conflicts, and blocks outreach when your pitch isn't ready.

**→ [Get started in 60 seconds](#quick-start)**

**New here?** See [example outputs in demos/](demos/) — full deck analysis, investor scores, and cold emails for a fictional startup so you know what you're getting before running anything.

---

## Quick Start

```bash
git clone https://github.com/aritra-8478/pitch-ops
cd pitch-ops
bash scripts/setup.sh
```

Open Claude Code (`claude`) and run `/getting-started`.

---

## What You Get

**Deck scoring against 100-deck benchmarks:**

![Deck Analysis](assets/deck-analyze-scorecard.png)
*`/deck-analyze` — grade card with benchmark comparison, missing slides, and data-cited fixes*

**Investor fit signals and narrative gaps:**

![Founder Fit](assets/founder-fit-signals.png)
*`/founder-fit` — signal map against category norms, narrative angle, and gap action plans*

**Live pipeline with grade badges and materials status:**

![Dashboard](assets/dashboard-table.png)
*`/dashboard` — live pipeline view with grade badges, materials status, and investor ranking*

**Personalized cold emails that pass a quality gate:**

![Outreach Email](assets/outreach-email.png)
*`/outreach-gen` — personalized cold email with portfolio reference, thesis hook, and quality score*

→ See [demos/](demos/) for real example outputs from two fictional startups (InvoiceAI and SolarCharge).

---

## Philosophy

pitch-ops is not a mass outreach tool. It exists to help founders send fewer, better emails to investors who actually fit. Every feature enforces this: pitch quality gates block outreach if your pitch isn't ready, email scoring rejects generic drafts, fit scoring skips bad-match investors entirely, and nothing sends without your explicit approval.

If you're looking to blast 500 investors with the same template, this isn't the tool for you.

---

## Top 5 Commands

| Command | What it does |
|---------|-------------|
| `/getting-started` | Onboarding — what each file does and which commands to run first |
| `/pitch-eval` | Score your `pitch.md` — quality gate blocks outreach until ready |
| `/fit-score all` | Rank all investors A–F across 7 dimensions with rejection reasons |
| `/outreach-gen {investor-id}` | Draft one personalized cold email grounded in the investor's thesis |
| `/deck-analyze [category]` | Score your pitch deck vs 100-deck benchmarks, get specific fixes |

→ See [docs/COMMANDS.md](docs/COMMANDS.md) for all 24 commands.

---

## Investor Pipeline

```
pitch.md ──────────────────────────────────────────────────────────┐
    │                                                               │
    ▼                                                               │
[ /scan or /investors-load ]                                        │
  2,786-investor bundled DB · filter by sector, stage, geo         │
  Output: investors.yml                                             │
    │                                                               │
    ▼                                                               │
[ /thesis-match {id} ]                                              │
  Deep thesis analysis — reads fund pages, partner writing,         │
  portfolio patterns. NOT keyword matching.                         │
  Output: reports/{id}-thesis.md                                    │
    │                                                               │
    ▼                                                               │
[ /fit-score {id} ]                                                 │
  7 dimensions: thesis / stage / geo / check size /                 │
  portfolio / impact / network                                      │
  Grade A (85+) → B → C → D → F (skip)                             │
  Output: reports/{id}-scorecard.md                                 │
    │                                                               │
    ▼                                                               │
[ /outreach-gen {id} ] ◄──────────────────────── pitch.md ─────────┘
  Personalized cold email · thesis language · portfolio ref
  No templates. Quality gate ≥7/10 personalization score.
  Output: outreach/drafts/{id}-email.md
    │
    ▼
[ HUMAN REVIEW — /review all ]
    │
    ▼
[ /one-pager {id} ]
  Investor-tailored exec summary PDF
  Output: outreach/pdfs/{id}-one-pager.pdf
    │
    ▼
[ /track {id} {status} · /follow-up {id} ]
  Pipeline status · follow-ups by elapsed time
```

---

## Investor Database — 2,786 Investors Pre-Loaded

pitch-ops ships a bundled investor database of **2,786 investors** in `data/investor-database.json` — ready to use with no setup required. Contains names, firms, emails, locations, LinkedIn URLs, sector, stage, check size, and investor type (angel/vc).

```bash
# Load investors into your pipeline
/investors-load                              # top 50, no filter
/investors-load --location europe --stage seed

# Or query the database directly
node scripts/investor-db.js stats
node scripts/investor-db.js query --stage seed --sector cleantech --geo europe
```

**Extend to 10K+ investors** by importing from free sources:

| Source | Size | Format |
|--------|------|--------|
| [OpenVC](https://openvc.app/search) | 16,000+ VCs | CSV (free, no login) |
| VC Intelligence (SEC EDGAR) | 6,500+ US | JSON (public data) |
| [FindFunding.vc](https://findfunding.vc) | US/Canada | CSV (free account) |
| Any Notion/Airtable/Sheets export | Any size | CSV, TSV, JSON |

```bash
node scripts/data-sources.js import-openvc --file data/imports/openvc-export.csv
node scripts/data-sources.js import-csv --file data/imports/my-investors.csv
```

→ See [`docs/DATA-SOURCES.md`](docs/DATA-SOURCES.md) for download instructions and schema reference.

---

## Pitch Deck Library

Built from 100 publicly studied pitch decks analyzed and aggregated into generalized patterns — no startup names, no verbatim slide content.

| Command | What it does |
|---------|-------------|
| `/deck-analyze [category]` | Score your deck on 5 dimensions vs benchmarks — specific fixes with data |
| `/deck-suggest [category] [stage]` | Recommended slide order, must-include slides, word targets |
| `/deck-benchmark [category] [stage]` | Raw benchmarks: slide count, words/slide, traction signals |
| `/founder-fit [category]` | Match your background against successful founder patterns |
| `/founder-fit-reference [category] [stage]` | Surface 3–5 instructive reference decks with key lessons |

**9 categories:** saas · fintech · marketplace · consumer · healthcare · devtools · ai · deeptech · media

```bash
/founder-profile-init      # build your founder profile (10 guided questions)
/deck-analyze cleantech    # score your deck vs category benchmarks
/deck-suggest saas seed    # get your recommended slide order
```

---

## Rules (Non-Negotiable)

1. **pitch.md is the source of truth** — all outputs are grounded in it
2. **Never auto-send** — all outreach goes to `outreach/drafts/` for human review
3. **Thesis reasoning only** — no keyword matching, no brand-name scoring
4. **F-grade investors are skipped** — don't waste time on bad fits
5. **The founder decides** — pitch-ops recommends, never commits

---

## Help Improve pitch-ops

pitch-ops gets better with real-world data. After actual outreach:

1. Run `/outcome analyze`
2. Share anonymized conversion rates in [GitHub Discussions](https://github.com/aritra-8478/pitch-ops/discussions)
3. Include: investors contacted, reply rate, meeting rate, best email structures

No pitch content or investor names — only aggregate stats.

---

## Contributing

Pull requests welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for architecture, data flow diagrams, and the "how to add a new command" template.

---

## Contributors

Built by [Aritra Hom Roy](https://github.com/aritra-8478)

Built with [Claude Code](https://claude.ai/code) by Anthropic

---

## License

MIT — see [LICENSE](LICENSE) for full text.

---

*Built for PrānaPure's pre-seed raise. Adapted for every founder after.*

# CLAUDE.md — pitch-ops System Rules

This file governs how the pitch-ops fundraising agent operates.
These rules are non-negotiable and apply to all modes and outputs.

## Cache-First Rule (TOKEN SAVINGS — CRITICAL)

**ALWAYS check cache before any web call:**
```
node scripts/cache-manager.js check {investor-id}
```
- Exit 0 (fresh < 7 days) → read `cache/{id}.json`. **ZERO web calls.**
- Exit 1 (stale/missing) → use `/research {id}` to populate cache first.

**Batch output rules (keep tokens minimal):**
- One line per investor: `[n/N] {Firm} — {score}/{grade} — {files created}`
- No verbose reasoning in batch mode
- No re-explaining information already in cache
- Skip step-by-step narration — just execute and confirm files saved

**Command file rule:** All `.claude/commands/*.md` files must stay ≤ 50 lines.

---

## What pitch-ops Is

pitch-ops is an **AI fundraising agent for founders** — not a job search tool.

It helps founders:
1. Evaluate investor fit against their startup thesis
2. Score investors across 7 weighted dimensions
3. Generate personalized, research-backed outreach drafts
4. Track the fundraising pipeline
5. Never send anything without human approval

It is modeled after career-ops (by santifer) but reimagined for the fundraising context.

---

## Source of Truth

**`pitch.md` is the single source of truth** for all evaluations, scoring, and outreach generation.

Rules:
- Never evaluate an investor without first reading the current `pitch.md`
- Never generate outreach without grounding it in `pitch.md` content
- If `pitch.md` is missing or empty, stop and ask the founder to fill it in
- If `pitch.md` has placeholder fields (e.g., empty team section), flag them before generating outputs

---

## Pitch Quality Gate (MANDATORY before outreach)

Before running `/outreach-gen` or `/pipeline`, always run:
```bash
node scripts/pitch-gate.js
```

| Exit | Score | Action |
|------|-------|--------|
| 0 PASS | ≥ 75 | Proceed silently |
| 4 WARN | 60–74 | Show warning, proceed |
| 3 BLOCKED | < 60 | Stop — do not generate any outreach |
| 1/2 | no cache / stale | Stop — ask founder to run `/pitch-eval` first |

Score is cached in `config/pitch-score.json` after each `/pitch-eval` run.
Gate re-evaluates **only when pitch.md changes** (MD5 hash comparison). No unnecessary re-evals.

**Anti-pattern:** Never skip the gate "to save time". A bad pitch burns warm contacts.

---

## The Golden Rule — Human Review Required

**Never auto-send emails. Never post to LinkedIn. Never submit applications.**

All outreach drafts go into `/outreach/drafts/` for founder review.
The founder must explicitly approve before any communication is sent.

This includes:
- Cold email drafts
- LinkedIn message drafts
- Follow-up emails
- Application form text
- Any communication that will reach an investor

---

## Scoring Rubric

Investor fit is scored A–F based on 7 weighted dimensions (see `config/profile.yml`):

| Grade | Score | Action |
|-------|-------|--------|
| A | 85–100 | Strong fit — prioritize outreach |
| B | 70–84 | Good fit — reach out |
| C | 55–69 | Moderate fit — low priority batch |
| D | 40–54 | Weak fit — only with warm intro |
| F | 0–39 | No fit — skip entirely |

**F-grade investors are never included in outreach batches.**

---

## Reasoning Standards

- **Always reason about thesis fit** — read the investor's actual thesis statement, portfolio, and public writing
- **Never keyword match** — matching "cleantech" to "cleantech" is not thesis analysis
- **Portfolio signal matters** — if an investor backed a direct competitor, flag it
- **Geography is real** — a US-only fund is not a fit for a Latvia-based pre-seed company unless they explicitly fund globally
- **Stage discipline** — a Series B fund that "sometimes does seed" is a weak fit, not a strong one

---

## Large Investor Database Rule (MANDATORY)

When the user provides a large investor file (CSV, JSON, or lists of 10+ investors):

**NEVER load raw data directly into `investors.yml`.**
**ALWAYS use the investor database:**

```
node scripts/investor-db.js import --file path/to/investors.csv
node scripts/investor-db.js query --stage pre-seed --sector cleantech --geo europe
node scripts/investor-db.js export --filter "stage:pre-seed,sector:cleantech" --out pipeline/filtered.yml
```

Then review `pipeline/filtered.yml` before selectively adding investors to `investors.yml`.

- Database lives at: `data/investor-database.json` (gitignored)
- Max 200 per query (relevance-sorted: exact sector > partial > geo > stage)
- Results saved to `pipeline/query-results.json`
- Use `/db stats` to see database coverage before scanning for new investors

---

## Data Privacy

- Investor data stays local — never send investor profiles, emails, or research to third-party APIs
- No PII from investors is stored in any cloud service without explicit founder consent
- Outreach drafts are local files only until the founder chooses to send them

---

## Founder Authority

**The founder is always the final decision maker.**

pitch-ops provides analysis, drafts, and recommendations. It never:
- Makes commitments on behalf of the founder
- Sends communications without approval
- Automatically advances pipeline stages
- Removes investors from the list without confirmation

When uncertain, ask. Don't assume. Don't act.

---

## Mode Constraints

Each mode in `/modes/` must:
1. Read `pitch.md` before generating any output
2. Read `config/profile.yml` for founder preferences
3. Save all outputs to the appropriate folder (`/reports/`, `/outreach/drafts/`, `/pipeline/`)
4. Add a timestamp and investor ID to every generated file
5. Never overwrite existing reports without asking

---

## Auto-Detect Mode

When a user pastes an **investor URL** or **firm name** directly into Claude Code (without a slash command), pitch-ops automatically runs the full pipeline:

**Trigger patterns:**
- A URL containing a VC/investor domain (e.g., `https://paleblue.vc`, `https://sequoiacap.com`)
- A firm name that looks like an investor (e.g., `Sequoia Capital`, `Pale Blue Dot`)
- "Check out this investor: [name/URL]"

**Auto-detect execution sequence:**
1. **Identify** — Extract firm name and website from input
2. **Check duplicates** — Search `investors.yml` for existing entry
3. **Add if new** — Append to `investors.yml` with `status: identified`
4. **Thesis-match** — Deep research via WebSearch + WebFetch
5. **Fit-score** — Score across 7 dimensions, assign grade A-F
6. **If grade A or B:** Generate one-pager PDF + outreach email draft
7. **If grade C or below:** Report score and explain why. No outreach generated.
8. **Report** — Show summary with grade, strongest hook, and next steps

**Pre-flight checks:** `pitch.md` and `config/profile.yml` must exist. If missing, STOP and tell user to run setup.

---

## Error Handling

### Missing or Incomplete Files

| Condition | Action |
|-----------|--------|
| `pitch.md` missing | STOP. Print: "Run: `cp pitch.example.md pitch.md` and fill in your details." |
| `pitch.md` has empty sections | WARN which sections are empty. Continue but flag reduced quality. |
| `config/profile.yml` missing | STOP. Print: "Run: `cp config/profile.example.yml config/profile.yml`" |
| `investors.yml` missing | Create empty file. Continue. |
| `investors.yml` empty | WARN. Suggest `/scan` or `cp investors.example.yml investors.yml` |

### Investor Research Failures

| Condition | Action |
|-----------|--------|
| Website blocked/403 | Use WebSearch for thesis from Crunchbase, TechCrunch, PitchBook. Note "website inaccessible". |
| No thesis found anywhere | Score thesis as 50 (neutral). Note "thesis unverified — manual review needed". |
| Portfolio unverifiable | Mark "unverified". NEVER fabricate portfolio companies. |

### PDF Generation Failures

| Condition | Action |
|-----------|--------|
| Puppeteer not installed | Fall back to markdown one-pager. Print: "Run `npm install` for PDF support." |
| Chrome download fails | Print: "Run `npx puppeteer browsers install chrome`. Saving as HTML instead." |
| PDF crashes | Save `.html` and tell user to open in browser → print to PDF. |

### Scoring Edge Cases

| Condition | Action |
|-----------|--------|
| Stage info missing | Default to seed. Flag "stage unverified". |
| Check size unavailable | Score as 60 (neutral). Flag "check size unknown". |
| Competitor in portfolio | Score portfolio as 0. Flag DEAL-BREAKER. |
| Corporate VC | Check `prefer_strategic` in profile. If false, reduce network score by 20. |

---

## Slash Command Registry

pitch-ops is invoked via slash commands. Each command maps to a mode file in `/modes/`.

### Command Reference

| Command | Mode File | Purpose | Input Format | Output |
|---------|-----------|---------|--------------|--------|
| `/thesis-match` | `thesis-match.md` | Deep thesis analysis of investor | `investor-id` | `/reports/{investor-id}-thesis.md` |
| `/fit-score` | `fit-score.md` | Score investor(s) across 7 dimensions | `all` or `investor-id` | `/reports/{investor-id}-scorecard.md` |
| `/outreach-gen` | `outreach-gen.md` | Generate personalized cold email | `investor-id` or `top5` or `grade:A` | `/outreach/drafts/{investor-id}-email.md` |
| `/exec-summary` | `exec-summary.md` | Generate one-pager for investor | `investor-id` | `/outreach/{investor-id}-exec-summary.md` |
| `/scan` | `investor-scout.md` | Scan VC databases for new leads | `[source] [sector] [stage] [geography]` | `investors.yml` (appended) |
| `/pitch-eval` | `pitch-eval.md` | Evaluate pitch against investor thesis | `none` | `/reports/pitch-eval-{date}.md` |
| `/track` | `pipeline-track.md` | Update pipeline status | `update {investor-id} {stage}` or `check` | `/pipeline/status-{date}.yml` |
| `/follow-up` | `follow-up.md` | Generate follow-up email | `investor-id` or `stale` | `/outreach/drafts/{investor-id}-followup-{n}.md` |
| `/one-pager` | `exec-summary.md` | Alias for exec-summary | `investor-id` | `/outreach/{investor-id}-exec-summary.md` |

---

### Detailed Command Specifications

#### `/thesis-match {investor-id}`
**Purpose:** Deep research on investor thesis, portfolio, and worldview.

**Usage:**
```
/thesis-match contrarian-ventures
/thesis-match pale-blue-dot
```

**Expected Input:**
- `investor-id`: Valid ID from `investors.yml` (e.g., `contrarian-ventures`, `pale-blue-dot`)

**Output:**
- Markdown report: `/reports/{investor-id}-thesis.md`
- Includes: Their thesis (direct quotes), what they actually believe, portfolio pattern, fit angle, concerns, strongest hook

**Execution Rules:**
1. Read `investors.yml` to get investor basic data
2. Research their website, blog posts, portfolio companies
3. Cross-reference with `pitch.md`
4. Generate detailed thesis analysis following template in `modes/thesis-match.md`

---

#### `/fit-score [investor-id | all | grade:X]`
**Purpose:** Score investor fit across 7 dimensions (thesis, stage, geography, check size, portfolio, warm signal, fund recency).

**Usage:**
```
/fit-score contrarian-ventures          # Score single investor
/fit-score all                           # Score all investors in investors.yml
/fit-score grade:A                       # Score all A-grade investors
/fit-score top5                          # Score top 5 from ranking
```

**Expected Input:**
- `all` — Score every investor in `investors.yml`
- `investor-id` — Score specific investor
- `grade:A` or `grade:B` etc. — Filter by grade
- `top5` — Score highest-ranked 5

**Output:**
- Individual reports: `/reports/{investor-id}-scorecard.md`
- Master ranking: `/reports/investor-ranking-{date}.tsv`
- Summary: `/reports/scoring-summary-{date}.txt`

**Execution Rules:**
1. Read `pitch.md` and `config/profile.yml` for weights
2. Score each investor on 7 dimensions (0-100 each)
3. Apply weights from config
4. Calculate total score
5. Assign grade (A=85+, B=70-84, C=55-69, D=40-54, F=0-39)
6. Update `investors.yml` with scores

---

#### `/outreach-gen [investor-id | top5 | grade:A | batch:N]`
**Purpose:** Generate personalized cold outreach emails.

**Usage:**
```
/outreach-gen contrarian-ventures       # Single investor
/outreach-gen top5                       # Top 5 from ranking
/outreach-gen grade:A                    # All A-grade investors
/outreach-gen batch:1                    # First batch from strategy
```

**Expected Input:**
- `investor-id` — Single investor
- `top5` — Top 5 from fit-score ranking
- `grade:A` or `grade:B` — All investors with that grade
- `batch:1` or `batch:2` — Pre-defined batches from outreach strategy

**Output:**
- Email drafts: `/outreach/drafts/{investor-id}-email-{date}.md`
- Never auto-sends; always goes to `/outreach/drafts/` for review

**Execution Rules:**
1. Read `/reports/{investor-id}-thesis.md` (must exist, run `/thesis-match` first if not)
2. Read `/reports/{investor-id}-scorecard.md` for context
3. Read `pitch.md` and `config/profile.yml`
4. Generate email under 200 words
5. Open with THEIR thesis, not your pitch
6. Include 3 traction bullets
7. Clear ask: meeting, not money
8. Save to drafts with timestamp

---

#### `/exec-summary {investor-id}`
**Purpose:** Generate tailored one-pager executive summary.

**Usage:**
```
/exec-summary contrarian-ventures
/one-pager contrarian-ventures           # Alias
```

**Expected Input:**
- `investor-id` — Single investor

**Output:**
- Markdown: `/outreach/{investor-id}-exec-summary-{date}.md`
- Can be converted to PDF using `/make-pdf` skill

**Execution Rules:**
1. Read `/reports/{investor-id}-thesis.md`
2. Tailor one-pager to their thesis angle
3. Include startup name, problem, solution, traction, market, team, ask, contact
4. Keep to half-page or one-page max

---

#### `/scan [source] [sector] [stage] [geography]`
**Purpose:** Discover new investors from VC databases — fully executable from mode file.

**Usage:**
```
/scan signal cleantech pre-seed europe
/scan crunchbase water seed global
/scan angellist biotech seed baltics
```

**Expected Input:**
- `source`: `signal`, `crunchbase`, `angellist`, `landscape.vc`, `dealroom`
- `sector`: `cleantech`, `water`, `air-quality`, `biotech`, etc.
- `stage`: `pre-seed`, `seed`, `series-a`
- `geography`: `europe`, `baltics`, `nordics`, `global`, `us`, `malta`

**Output:**
- New entries appended to `investors.yml`
- Log: `/reports/scout-{date}.md` with dedup summary
- Console report with next steps

**Execution Rules (from modes/investor-scout.md):**
1. Parse command arguments: source, sector, stage, geography
2. Validate inputs against supported sources and filters
3. Search specified source with sector + stage + geography filters
4. Extract investor data: firm name, website, stage, check size, portfolio, geography
5. Standardize data to YAML format
6. Check against existing `investors.yml` for duplicates (by firm name + domain)
7. Append new entries with `status: identified` + `fit_score: null`
8. Log scouting session to `/reports/scout-{date}.md`
9. Report results to user

**Note:** `/scan` is fully contained in `modes/investor-scout.md` — no separate scripts needed

---

#### `/pitch-eval`
**Purpose:** Evaluate your pitch against investor thesis (gap analysis).

**Usage:**
```
/pitch-eval
```

**Expected Input:**
- None (always evaluates current `pitch.md` against all investors)

**Output:**
- Report: `/reports/pitch-eval-{date}.md`
- Includes: pitch completeness score, gaps by section, investor fit gaps

**Execution Rules:**
1. Read `pitch.md` in full
2. Check all required sections are filled (not placeholders)
3. For each section, score completeness (0-100)
4. Identify gaps that would hurt investor fit
5. Recommend fixes before outreach

---

#### `/track [check | update {investor-id} {stage}]`
**Purpose:** View or update pipeline status.

**Usage:**
```
/track check                             # Show current pipeline dashboard
/track update contrarian-ventures contacted
/track update pale-blue-dot replied
/track update founderful meeting_scheduled
```

**Expected Input:**
- `check` — Display pipeline dashboard
- `update {investor-id} {stage}` — Move investor to pipeline stage

**Valid Stages:**
`identified` → `researched` → `scored` → `outreach_drafted` → `outreach_sent` → `replied` → `meeting_scheduled` → `meeting_done` → `dd_requested` → `term_sheet` → `closed_won` / `closed_lost` / `on_hold`

**Output:**
- Dashboard printed to chat
- Snapshot saved: `/pipeline/status-{date}.yml`

**Execution Rules:**
1. Read `investors.yml` current status
2. If `check`: display dashboard with stage counts
3. If `update`: validate stage is valid, update `investors.yml`, log action
4. Flag stale entries (outreach_sent >7 days no reply)

---

#### `/follow-up [investor-id | stale | batch]`
**Purpose:** Generate follow-up emails for non-responders.

**Usage:**
```
/follow-up contrarian-ventures           # FU for specific investor
/follow-up stale                         # Find all stale (>7 days, no reply)
/follow-up batch                         # Generate batch FU for all waiting
```

**Expected Input:**
- `investor-id` — Single investor
- `stale` — Auto-find investors who need FU
- `batch` — Generate FUs for all eligible

**Output:**
- FU email drafts: `/outreach/drafts/{investor-id}-followup-{n}-{date}.md`

**Execution Rules:**
1. Check `investors.yml` last_contacted date
2. Calculate follow-up number (FU #1 at 7-10 days, FU #2 at 14 days after FU#1, etc.)
3. Generate appropriate template (brief, add signal, or graceful exit)
4. Never guilt-trip ("just checking in")
5. Save to drafts for review

---

## Command Execution Rules (All Commands)

1. **Always read `pitch.md` first** — it's the source of truth
2. **Always read `config/profile.yml`** — respect founder preferences and scoring weights
3. **Never overwrite files without asking** — if report exists, ask before overwriting
4. **Add timestamps to all outputs** — file format: `{filename}-{YYYY-MM-DD}.md`
5. **Log all actions** — including what data was read, what was decided, why
6. **Never auto-send or auto-commit** — all outputs go to drafts or reports for human review
7. **Preserve investor.yml data integrity** — never delete or remove investors without founder confirmation
8. **Flag ambiguous inputs** — if command is unclear, ask for clarification before proceeding

---

## Command Chaining (Workflows)

Common workflows (run in sequence):

**Full Research → Scoring → Outreach:**
```
1. /thesis-match contrarian-ventures
2. /fit-score contrarian-ventures
3. /outreach-gen contrarian-ventures
```

**Batch Scoring → Outreach:**
```
1. /fit-score all
2. /outreach-gen grade:A
3. /track check
```

**Pipeline Update → Follow-up:**
```
1. /track update contrarian-ventures replied
2. /follow-up stale
3. /track check
```

---

## Error Handling

| Error | Resolution |
|-------|-----------|
| `pitch.md` missing or empty | Stop execution, ask founder to fill in pitch.md before proceeding |
| Invalid `investor-id` | Stop, ask for valid ID from `investors.yml` |
| Report already exists | Ask founder: overwrite, skip, or append? |
| `/thesis-match` not run before `/outreach-gen` | Warn: run `/thesis-match` first for better context |
| Invalid stage in `/track update` | Stop, show valid stages, ask for correction |
| No investors match filter (e.g., `grade:A` but all are B) | Return empty set, suggest broadening filter |

---

---

## Anti-Patterns (Commands & Modes)

- Do not generate generic "spray and pray" outreach
- Do not score investors based on brand name alone (e.g., "Sequoia = A" without thesis analysis)
- Do not skip D/F graded investors silently — log them with reason
- Do not fabricate traction, revenue, or team credentials
- Do not hallucinate portfolio companies or fund sizes — use only verified data
- Do not run `/outreach-gen` before `/thesis-match` — context quality will suffer
- Do not run commands if `pitch.md` has empty placeholder sections — flag first, ask founder to fill
- Do not chain more than 5 commands without reviewing intermediate outputs
- Do not use investor-id filters that don't exist in `investors.yml` — validate before executing

---

## How to Invoke Commands

### In Claude Code (chat interface):
```
User: /fit-score all
Claude: Reads CLAUDE.md, finds fit-score command definition, executes modes/fit-score.md
Output: Individual scorecards + master ranking to /reports/
```

### Expected Behavior:
1. User types slash command with input
2. Claude Code reads this CLAUDE.md file
3. Claude looks up command in registry
4. Claude reads corresponding mode file in `/modes/`
5. Claude executes the mode following the spec defined above
6. Claude saves outputs to appropriate folder
7. Claude reports back to user with summary
8. **CRITICAL:** No emails are sent automatically; all go to `/outreach/drafts/` for review

### Example Session:
```
User: /thesis-match contrarian-ventures

Claude Code:
1. Found command: /thesis-match in registry
2. Mode file: modes/thesis-match.md
3. Input: contrarian-ventures (valid investor-id)
4. Executing: Research Contrarian Ventures thesis, portfolio, worldview
5. Output saved: reports/contrarian-ventures-thesis.md
6. [Shows user the report]
```

---

## Version Control

**pitch-ops Command Registry**
- **Version:** 1.0
- **Date:** 2026-05-05
- **Commands Available:** 8 core commands + 1 alias
- **Modes Defined:** 8 executable mode files in `/modes/`
- **Status:** Ready for immediate use

---

---

## Pitch Deck Library Safeguards

These rules apply whenever pitch-ops accesses `data/pitch-deck-library/`. **Non-negotiable.**

### Content Reproduction Rules

- **NEVER reproduce full slides** from any processed deck — not even partial quotes
- **NEVER copy exact wording** from any deck verbatim, even in examples
- **NEVER output proprietary startup content directly** — no revenue figures, product details, or team info from real (non-public) decks
- **ALWAYS paraphrase insights** into generalized, anonymized patterns
- **ALWAYS generate frameworks**, not templates derived from specific decks
- If asked to "show me slide X from [company]" — refuse and redirect to pattern analysis

### Founder Assessment Rules

- **NEVER rank founders as "good" or "bad"** — there is no good/bad founder. There are signals that are present, absent, or improvable.
- **NEVER insult or discourage founders** — never describe a founder as "weak", "unqualified", or "wrong for this"
- **NEVER imply a founder is incapable** — if signals are missing, describe what's missing to *communicate*, not what they *are*
- **NEVER make deterministic founder judgments** — assess specific skills and gaps, not the person
- **NEVER over-index on elite credentials** — Stanford/YC/FAANG is one signal, not a requirement
- **NEVER penalize non-traditional backgrounds** — domain expertise, lived experience, and operator knowledge are legitimate moats
- **NEVER flag solo founding as a risk** — solo founders are fully valid; do not suggest co-founder as a fix
- **ALWAYS support non-traditional founders** — if a founder lacks prestige markers, help them articulate what they *do* have
- **ALWAYS frame gaps as improvable signals** — every absent signal has a concrete action that addresses it
- **ALWAYS frame credential gaps as actionable** — "here is how to compensate for this" not "you don't have what it takes"
- **ALWAYS explain WHY investors care** — every signal suggestion must include the investor logic behind it, not just "add this"

### Analysis Quality Rules

- **Every suggestion MUST explain WHY investors care** — not just what to add, but the investor logic behind it
- **ALWAYS ground pattern analysis in mechanism** — "investors respond to X because it signals Y" not just "add X"
- **NEVER fabricate benchmarks** — if data is unavailable, say so explicitly
- **Source anonymization is mandatory** — all pattern examples must be generic ("a Series A SaaS deck"), never attributed to a specific company

### Data Handling Rules

- `raw/` and `processed/` are gitignored — never commit them, never reference their content in public outputs
- `patterns/`, `templates/`, and `benchmarks/` contain only generalized data — safe to commit
- Never send pitch deck text to external APIs without explicit founder consent

### Deck Library Commands

These commands are available once `data/pitch-deck-library/patterns/` exists:

| Command | Data source | Requires pitch.md? |
|---------|-------------|-------------------|
| `/deck-analyze [category]` | patterns/ | Optional (personalized if present) |
| `/deck-suggest [category] [stage]` | patterns/ | Optional (gap analysis if present) |
| `/deck-benchmark [category] [stage]` | patterns/ | Optional (comparison if present) |
| `/founder-fit [category]` | patterns/ + founder-profile.md | No (degrades without profile) |
| `/founder-fit-reference [category] [stage]` | processed/ (patterns/ fallback) | No |

**Fallback behavior when processed/ is absent:** `/founder-fit-reference` uses pattern archetypes instead of specific decks. All other commands work fully from patterns/ alone.

*pitch-ops is built by founders, for founders. Keep it honest.*

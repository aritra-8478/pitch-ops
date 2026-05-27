Execute the /fit-score investor scoring command with arguments: $ARGUMENTS

Parse $ARGUMENTS as one of:
- `all` — score every investor in investors.yml
- `{investor-id}` — score a single investor (e.g., contrarian-ventures)
- `grade:A` or `grade:B` — filter and show investors with that grade
- `top5` — show top 5 highest-ranked investors

---

## EXECUTION STEPS

### 1. READ REQUIRED FILES

Read these files FIRST (mandatory):
- `pitch.md` — source of truth for all evaluations
- `config/profile.yml` — scoring weights and founder preferences
- `investors.yml` — full investor database

If `pitch.md` is missing or has empty placeholder sections, STOP and ask the founder to fill it in.

### 2. DETERMINE SCOPE

Based on $ARGUMENTS:
- `all` → score every investor in investors.yml
- `{investor-id}` → find that specific investor, score only them
- `grade:X` → filter existing scores and display matching investors
- `top5` → sort by existing fit_score, show top 5

If the argument is `grade:X` or `top5` and scores already exist, just display them.
If scores don't exist yet, run full scoring.

### 3. SCORE EACH INVESTOR

For each investor in scope, score across 7 dimensions (0-100 each):

| Dimension | Weight | Scoring Logic |
|-----------|--------|---------------|
| Thesis Alignment | 30% | Does their stated thesis match our sector, problem, and approach? Read their thesis statement carefully. |
| Stage Fit | 20% | Do they regularly fund at our stage (pre-seed/seed)? Series B funds that "occasionally do seed" score low. |
| Geography Fit | 15% | Do they fund in Europe/Baltics? US-only = low score. Explicit Europe/Baltic focus = high. |
| Check Size Fit | 15% | Does their typical check overlap with our ask (€150K)? Exact overlap = 95+. |
| Portfolio Signal | 10% | Related companies in portfolio? Complementary = high. Direct competitor = flag as deal-breaker. |
| Impact Alignment | 5% | Do they have an impact/ESG mandate? Sustainability thesis? |
| Network Value | 5% | Would their brand, network, or expertise help beyond capital? |

**Calculate weighted total:**
```
total = (thesis * 0.30) + (stage * 0.20) + (geo * 0.15) + (check * 0.15) + (portfolio * 0.10) + (impact * 0.05) + (network * 0.05)
```

**Assign grade:**
- A = 85-100 (Strong fit — high priority outreach)
- B = 70-84 (Good fit — include in next batch)
- C = 55-69 (Moderate fit — low priority)
- D = 40-54 (Weak fit — only with warm intro)
- F = 0-39 (No fit — skip, log reason)

**For C/D/F investors — generate a `rejection_reason` string:**

Identify the top 1–2 dimensions with the lowest weighted contribution. Express each as a short, concrete phrase (≤10 words). Format:

```
"{Reason 1} + {Reason 2}"
```

Reason templates (use exact phrasing where applicable):
- Check size mismatch: `"Check size: {fund min} min vs your {ask} ask"`
- Stage mismatch: `"Stage: {fund stage} focus, you're {your stage}"`
- Geography mismatch: `"Geography: {fund geo} only, you're {your geo}"`
- Thesis mismatch: `"Thesis: {their focus} — not {your sector}"`
- Portfolio conflict: `"Portfolio conflict: {competing company}"`
- No impact mandate: `"No impact/ESG mandate"`

Examples:
- `"Check size: €1M min vs your €150K ask + Stage: Series A focus, you're pre-seed"`
- `"Geography: US-only, you're Europe-based + Thesis: consumer fintech — not cleantech"`
- `"Stage: growth-stage only + No impact/ESG mandate"`

Single reason (if only one dimension clearly dominates): `"{Reason 1}"`

### 4. GENERATE INDIVIDUAL SCORECARDS

For each scored investor, create `/reports/{investor-id}-scorecard.md`:

```markdown
# Fit Scorecard: {Firm Name}
Date: {YYYY-MM-DD}
Grade: {A/B/C/D/F}
Total Score: {0-100}

## Dimension Scores
| Dimension | Score | Weight | Weighted |
|-----------|-------|--------|---------|
| Thesis Alignment | {score} | 30% | {weighted} |
| Stage Fit | {score} | 20% | {weighted} |
| Geography Fit | {score} | 15% | {weighted} |
| Check Size Fit | {score} | 15% | {weighted} |
| Portfolio Signal | {score} | 10% | {weighted} |
| Impact Alignment | {score} | 5% | {weighted} |
| Network Value | {score} | 5% | {weighted} |
| **Total** | | 100% | **{total}** |

## Reasoning
{2-3 sentences per dimension explaining the score}

## Deal-Breakers
{Any automatic disqualifiers — competitor in portfolio, explicit exclusions, etc.}

## Recommendation
{One sentence: prioritize outreach / include in batch / low priority / skip}
```

### 4b. WRITE REJECTION REASON TO CACHE

For every investor with grade C, D, or F:

1. Read their cache file at `cache/{investor-id}.json` (if it exists).
2. Merge in these fields:
   ```json
   {
     "fit_score": {total},
     "fit_grade": "{grade}",
     "rejection_reason": "{the rejection_reason string from Step 3}"
   }
   ```
3. Write the updated JSON back to `cache/{investor-id}.json` with 2-space indent, UTF-8.
4. If the cache file doesn't exist, create it with just `{ "id": "{investor-id}", "fit_score": ..., "fit_grade": ..., "rejection_reason": ... }`.

For A/B investors: update `fit_score` and `fit_grade` in cache (same merge), but omit `rejection_reason` (or clear it if previously set: `"rejection_reason": null`).

### 5. GENERATE MASTER RANKING

Create `/reports/investor-ranking-{YYYY-MM-DD}.tsv`:
```
Rank	Investor ID	Firm	Score	Grade	Thesis	Stage	Geo	Check	Portfolio	Impact	Network
1	{id}	{firm}	{total}	{grade}	{s1}	{s2}	{s3}	{s4}	{s5}	{s6}	{s7}
...
```

Sort by total score descending.

### 6. UPDATE investors.yml

Update each scored investor's entry in `investors.yml`:
- Set `fit_score: {total score}`
- Add `grade: {A/B/C/D/F}` field

### 7. REPORT TO USER

Print summary:
```
Scoring Complete — {date}

Total Scored: {N} investors

By Grade:
  A (85+): {count} — prioritize outreach
  B (70-84): {count} — next batch
  C (55-69): {count} — low priority
  D (40-54): {count} — warm intro only
  F (0-39): {count} — skip

Top 5:
  1. {firm} — {score}/100 ({grade})
  2. {firm} — {score}/100 ({grade})
  3. {firm} — {score}/100 ({grade})
  4. {firm} — {score}/100 ({grade})
  5. {firm} — {score}/100 ({grade})

Reports: /reports/{investor-id}-scorecard.md
Ranking: /reports/investor-ranking-{date}.tsv

Next: /outreach-gen grade:A  (draft emails for top investors)
```

---

## SCORING RULES (CRITICAL)

- NEVER score based on brand name alone ("Sequoia = A" without thesis analysis)
- ALWAYS reason about thesis fit — read the investor's actual thesis, not just sector tags
- Geography is REAL — a US-only fund is NOT a fit for a Latvia-based pre-seed
- Stage discipline — a Series B fund that "sometimes does seed" is WEAK fit, not strong
- If thesis-match report exists for an investor, use it for more accurate scoring
- F-grade investors are NEVER included in outreach batches
- Log reasoning for every score — no magic numbers

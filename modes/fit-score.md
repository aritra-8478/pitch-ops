# Mode: fit-score
# Score investors across 7 weighted dimensions. Grade A–F. Skip F entirely.

## Trigger
Run after: thesis-match completes for an investor, or batch-score all investors in investors.yml.

## Inputs
- `pitch.md`
- `config/profile.yml` (scoring weights)
- `investors.yml` (investor entry)
- `/reports/{investor-id}-thesis.md` (if available)

## Scoring Dimensions

| Dimension | Weight | Scoring Logic |
|-----------|--------|---------------|
| Thesis Alignment | 30% | Does their stated thesis match our sector, problem, and approach? |
| Stage Fit | 20% | Do they regularly fund at pre-seed/seed? Or just "occasionally"? |
| Geography Fit | 15% | Do they fund in Europe/Baltics, or US-only? |
| Check Size Fit | 15% | Is their typical check within €100K–€2M range? |
| Portfolio Signal | 10% | Related companies in portfolio? Competitor? Adjacent? |
| Impact Alignment | 5% | Impact/ESG mandate? Sustainability thesis? |
| Network Value | 5% | Would their brand, network, or expertise help beyond capital? |

## Grading

| Grade | Score | Action |
|-------|-------|--------|
| A | 85–100 | Strong fit — high priority outreach |
| B | 70–84 | Good fit — include in next batch |
| C | 55–69 | Moderate fit — low priority |
| D | 40–54 | Weak fit — only if warm intro available |
| F | 0–39 | No fit — skip, log reason |

## Process
1. Score each dimension 0–100
2. Apply weights from `config/profile.yml`
3. Calculate weighted total
4. Assign grade
5. Write reasoning for each dimension (2–3 sentences)
6. Flag any deal-breakers (competitor portfolio, explicit sector exclusions)

## Output
Save to: `/reports/{investor-id}-scorecard.md`
Update `investors.yml`: set `fit_score` and `grade` fields

### Scorecard Template
```
# Fit Scorecard: {Firm Name}
Date: {YYYY-MM-DD}
Grade: {A/B/C/D/F}
Total Score: {0-100}

## Dimension Scores
| Dimension | Score | Weight | Weighted |
|-----------|-------|--------|---------|
| Thesis Alignment | | 30% | |
| Stage Fit | | 20% | |
| Geography Fit | | 15% | |
| Check Size Fit | | 15% | |
| Portfolio Signal | | 10% | |
| Impact Alignment | | 5% | |
| Network Value | | 5% | |
| **Total** | | 100% | |

## Reasoning
[2-3 sentences per dimension]

## Deal-Breakers
[Any automatic disqualifiers]

## Recommendation
[One sentence: what to do next]
```

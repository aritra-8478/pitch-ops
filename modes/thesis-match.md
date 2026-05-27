# Mode: thesis-match
# Deep thesis analysis — read fund docs, partner writing, portfolio patterns. Not keyword matching.

## Trigger
Run for: any investor before generating outreach or final scoring.

## Inputs
- `pitch.md`
- Investor entry from `investors.yml`
- Public sources: fund website, partner blog posts, portfolio pages, Twitter/X threads, podcast interviews

## Process
1. Visit investor's website — read their "thesis", "about", and "portfolio" pages
2. Find and read at least 2 public statements from partners (blog posts, tweets, podcast quotes)
3. Analyze portfolio for patterns: what stage, what sectors, what business models
4. Identify: what does this investor actually believe? What world are they building towards?
5. Cross-reference with `pitch.md`: where does PrānaPure fit in their worldview?
6. Identify the strongest thesis hook — the specific angle that makes this investor care
7. Identify any concerns: competitor in portfolio, geography mismatch, stage drift

## Output
Save to: `/reports/{investor-id}-thesis.md`

### Template
```
# Thesis Analysis: {Firm Name}
Date: {YYYY-MM-DD}

## Their Thesis (in their words)
[Direct quote from fund website or partner writing]

## What They Actually Believe
[2-3 sentences synthesizing their real worldview, beyond marketing language]

## Portfolio Pattern
[What types of companies do they consistently back? What is the common thread?]

## PrānaPure Fit Angle
[The specific angle that connects our work to their thesis — be precise]

## Concerns
[Competitor portfolio, geography gap, stage mismatch, etc.]

## Strongest Hook
[One sentence: the thing that should open the cold email]
```

## Anti-Patterns
- "They invest in cleantech and we're cleantech" is NOT thesis analysis
- Do not fabricate quotes or portfolio companies
- Do not assume a fund invests in a sector because one portfolio company is adjacent

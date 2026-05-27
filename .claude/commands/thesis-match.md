Execute the /thesis-match deep research command for investor: $ARGUMENTS

$ARGUMENTS should be a valid investor-id from investors.yml (e.g., contrarian-ventures, pale-blue-dot, tera-ventures).

---

## EXECUTION STEPS

### 1. VALIDATE INPUT

- Read `investors.yml`
- Find the investor with id matching $ARGUMENTS
- If not found, STOP and show available investor IDs
- Extract: firm name, website, stage, sector, geography, thesis (if any)

### 2. READ CONTEXT

Read these files:
- `pitch.md` — to understand our startup for cross-referencing
- `config/profile.yml` — founder preferences

### 3. RESEARCH THE INVESTOR

Use WebSearch and WebFetch to deeply research this investor:

**Search queries:**
- "{firm name} investment thesis"
- "{firm name} portfolio companies"
- "{firm name} partner blog post"
- "{firm name} cleantech climate investment"
- "{firm name} fund size stage"

**Visit their website (WebFetch):**
- Homepage / About page — for thesis statement
- Portfolio page — for company patterns
- Blog / Insights — for partner thinking
- Team page — for relevant partners to address emails to

**Extract:**
1. Their thesis IN THEIR OWN WORDS (direct quotes from website/blog)
2. What they actually believe (synthesized worldview)
3. Portfolio pattern (what types of companies they consistently back)
4. Fund size and typical check size
5. Recent investments (last 12 months)
6. Partners most relevant to our pitch
7. Any public statements about cleantech/climate/biotech

### 4. CROSS-REFERENCE WITH pitch.md

Analyze:
- Where does PrānaPure fit in their worldview?
- What's the specific intersection of their thesis and our company?
- What aspect of our pitch would they care about MOST?
- Are there concerns? (competitor in portfolio, geography gap, stage mismatch)

### 5. IDENTIFY STRONGEST HOOK

Find the ONE thing that should open a cold email to this investor:
- A portfolio company we complement (not compete with)
- A thesis statement that describes exactly what we're doing
- A blog post where they wrote about our problem space
- A recent investment that shows they're active in our area

### 6. GENERATE REPORT

Save to `/reports/{investor-id}-thesis.md`:

```markdown
# Thesis Analysis: {Firm Name}
Date: {YYYY-MM-DD}
Investor ID: {investor-id}
Website: {url}

## Their Thesis (in their words)
"{Direct quote from fund website or partner writing}"

Source: {URL where quote was found}

## What They Actually Believe
{2-3 sentences synthesizing their real worldview, beyond marketing language.
What kind of companies do they ACTUALLY fund? What patterns emerge?}

## Portfolio Pattern
{Analysis of their portfolio:
- Stages they actually invest at
- Common company characteristics
- Sector patterns
- Geography patterns
- Notable companies relevant to us}

## PrānaPure Fit Angle
{The specific angle that connects our work to their thesis.
Be precise — not "we're both cleantech" but the exact intersection.}

## Concerns
{Flag any issues:
- Competitor in portfolio?
- Geography mismatch?
- Stage drift (they say seed but mostly do Series A)?
- Thesis narrower than it appears?
- Check size mismatch?}

## Strongest Hook
{One sentence: the thing that should open the cold email.
This must reference something SPECIFIC about them — a portfolio company,
a thesis quote, a blog post, a recent investment.}

## Key People
{Partner(s) most relevant to approach:
- Name, title
- Why they're the right contact
- Any public content they've written relevant to us}
```

### 7. REPORT TO USER

Print:
```
Thesis Analysis Complete: {Firm Name}

Grade Estimate: {A/B/C/D based on thesis fit}
Strongest Hook: "{one-liner}"
Key Concern: "{main concern if any}"

Report saved: /reports/{investor-id}-thesis.md

Next steps:
  /fit-score {investor-id}     (formal scoring)
  /outreach-gen {investor-id}  (draft email using this research)
```

---

## RESEARCH STANDARDS (CRITICAL)

- "They invest in cleantech and we're cleantech" is NOT thesis analysis
- Do NOT fabricate quotes — use only real text from their website/blog
- Do NOT hallucinate portfolio companies — verify everything
- Do NOT assume a fund invests in a sector because one portfolio company is adjacent
- Portfolio signal MATTERS — if they backed a direct competitor, flag it prominently
- Geography is REAL — check where their portfolio companies are actually based
- Read ACTUAL writing from partners, not just the homepage tagline
- If you cannot verify information, say "unverified" explicitly

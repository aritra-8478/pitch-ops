# Mode: exec-summary
# Generate a tailored one-pager executive summary per investor.

## Trigger
Run for: investors who have replied, requested materials, or are heading into a first meeting.

## Inputs
- `pitch.md`
- `/reports/{investor-id}-thesis.md`
- `/reports/{investor-id}-scorecard.md`
- `templates/exec-summary-template.md`

## What Makes It Personalized
Each exec summary is NOT a generic one-pager. It is tailored to:
- **Thesis angle**: Lead with the framing that matches their investment thesis
- **Portfolio resonance**: Reference how PrānaPure complements (not competes with) their portfolio
- **Geography framing**: Emphasize the European expansion angle for EU funds; global scalability for US funds
- **Stage framing**: For pre-seed: potential and defensibility; for seed: traction and scale path

## One-Pager Sections
```
[Startup Name] — Executive Summary
{date}

WHAT WE DO
{One line — specific, not generic}

THE PROBLEM
{2 sentences with cited statistic}

OUR SOLUTION
{2 sentences — what makes it defensible}

TRACTION
• {Signal 1}
• {Signal 2}
• {Signal 3}

MARKET
TAM: {$XB} | SAM: {$XB} | Beachhead: {specific segment}

TEAM
{Founder name, title, 1-line credential}
{Co-founder if applicable}

THE ASK
{Amount} {Instrument} | Use: {top 3 allocations}

CONTACT
{Name} | {Email} | {LinkedIn} | {Calendly}
```

## Output
Save as markdown: `/outreach/{investor-id}-exec-summary-{date}.md`
(PDF conversion: use /make-pdf skill if available)

## Anti-Patterns
- Do not pad to fill space — a crisp half-page beats a padded full page
- Do not include slides or visuals not yet designed
- Do not fabricate metrics or team credentials

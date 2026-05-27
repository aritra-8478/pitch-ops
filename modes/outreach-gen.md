# Mode: outreach-gen
# Generate personalized cold outreach grounded in thesis analysis and your pitch.

## HARD RULE
Never auto-send. All drafts go to /outreach/drafts/ for human review.

## Trigger
Run for: A and B grade investors after thesis-match and fit-score complete.

## Inputs
- `pitch.md` — grounding document
- `config/profile.yml` — sender details, signature
- `/reports/{investor-id}-thesis.md` — thesis analysis
- `/reports/{investor-id}-scorecard.md` — fit scores and reasoning

## Email Principles
1. **Open with their thesis, not your pitch** — show you've done the work
2. **One hook sentence** — the intersection of their worldview and your company
3. **Three traction bullets** — most credible signals only (LOIs, grants, pilots, metrics)
4. **Crisp ask** — meeting, not funding ("15 minutes to share what we're building")
5. **No attachments in cold email** — deck link only if they ask, or use Docsend
6. **Under 200 words** — respect their time

## Email Structure
```
Subject: {Specific hook} — {Startup name}

Hi {first name},

{Opening: reference their thesis, a portfolio company, or something they wrote/said — be specific}

{One sentence: the intersection of their thesis and what PrānaPure is building}

{2-3 traction bullets — numbers only, no fluff}
• {Most credible signal}
• {Second signal}
• {Third signal}

{Ask: "Would you be open to 15 minutes to share what we're building?"}

{Signature from config/profile.yml}
```

## Process
1. Read `pitch.md` fully
2. Read `/reports/{investor-id}-thesis.md` — find the strongest hook
3. Draft email using structure above
4. Self-review: Is it under 200 words? Does it open with THEIR thesis? Is the ask specific?
5. Save draft

## Output
Save to: `/outreach/drafts/{investor-id}-email-{date}.md`

## Anti-Patterns
- Do not open with "I hope this email finds you well"
- Do not use "revolutionary", "disruptive", "world-changing" — show, don't tell
- Do not paste the entire pitch.md into the email
- Do not include the deck link unsolicited in the first email
- Do not send to F-grade investors

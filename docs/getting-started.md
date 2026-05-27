# Getting Started with pitch-ops

## Prerequisites
- Node.js 18+
- Claude Code (claude.ai/code)
- A startup with a pitch you can write down

## Step 1: Fill in pitch.md
Open `pitch.md` and fill every section. Be specific:
- Traction with real numbers, not "growing interest"
- Team with real credentials
- Ask with specific amount and instrument

## Step 2: Configure profile.yml
Open `config/profile.yml` and set:
- Your email and LinkedIn
- Raise target (min/max EUR)
- Geography preferences
- Scoring weights (or use defaults)

## Step 3: Review investors.yml
20 investors are pre-loaded for CleanTech/GreenTech at pre-seed/seed.
- Add notes in the `notes` field for any you know personally
- Remove any that are clearly wrong fits
- The `status` field defaults to `not_contacted`

## Step 4: Run thesis-match for your top 5
Before scoring anyone, run thesis analysis on your highest-priority investors.

## Step 5: Score and grade
Run fit-score to grade your full list. Focus on A and B grades.

## Step 6: Generate outreach
Run outreach-gen for A and B investors. Review every draft before sending.

## Step 7: Track your pipeline
Update investors.yml status fields as you make progress. Run pipeline-track for a dashboard view.

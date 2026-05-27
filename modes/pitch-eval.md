# Mode: pitch-eval
# Evaluate your pitch against investor thesis — find gaps before they do.

## Trigger
Run when: updating pitch.md, before a meeting, or when adding a new investor to the list.

## Inputs
- `pitch.md` — your startup pitch (required)
- `investors.yml` — investor list with thesis statements
- `config/profile.yml` — founder preferences

## Process
1. Read `pitch.md` fully
2. For each investor in scope, read their thesis statement and portfolio
3. Identify gaps between pitch framing and investor thesis language
4. Flag missing sections (empty team, no traction metrics, vague ask)
5. Score pitch completeness: 0–100

## Output
Save to: `/reports/pitch-eval-{date}.md`

## Checklist
- [ ] One-line is specific, not generic ("biological air purification" > "cleantech startup")
- [ ] Problem has a cited statistic (WHO, IEA, etc.)
- [ ] Solution explains the defensible moat (IP, bio-substrate, not just "better product")
- [ ] Market size is bottoms-up, not just TAM citation
- [ ] Traction section has real numbers (LOIs, pilots, grants, not "we have interest")
- [ ] Team section is non-empty with relevant credentials
- [ ] Ask is specific (amount, instrument, use of funds)
- [ ] Use of funds sums to 100%

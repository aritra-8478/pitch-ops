# pitch-ops Setup Guide

Get your AI fundraising agent running in 5 minutes.

---

## Prerequisites

- [Claude Code](https://claude.ai/code) installed
- Node.js 18+ (for PDF generation)
- Git

---

## Step 1: Clone

```bash
git clone https://github.com/your-username/pitch-ops.git
cd pitch-ops
```

## Step 2: Install Dependencies

```bash
npm install
```

This installs Puppeteer (for PDF one-pager generation). If Puppeteer fails to install its bundled Chromium:

```bash
# macOS
npx puppeteer browsers install chrome

# Linux (Debian/Ubuntu)
sudo apt-get install -y libatk1.0-0 libatk-bridge2.0-0 libcups2 libxdamage1 libxrandr2 libgbm1 libpango-1.0-0 libcairo2 libasound2
npx puppeteer browsers install chrome

# If all else fails, use system Chrome
export PUPPETEER_EXECUTABLE_PATH=/usr/bin/google-chrome
```

## Step 3: Create Your Pitch File

```bash
cp pitch.example.md pitch.md
```

Open `pitch.md` and fill in every section. This is the single source of truth — every email, score, and one-pager is generated from it.

**Required sections:**
- Startup Name
- One Line (be specific, not generic)
- Problem (with cited statistic)
- Solution (with defensible moat)
- Traction (real numbers only)
- Team (names + credentials)
- Ask (amount + instrument + close date)

## Step 4: Create Your Profile

```bash
cp config/profile.example.yml config/profile.yml
```

Fill in your founder details, fundraise targets, and scoring preferences.

**Key fields:**
- `founder.name` and `founder.email` — used in email signatures
- `fundraise.target_raise_min/max` — your raise amount
- `fundraise.currency` — USD, EUR, GBP
- `preferences.geography_priority` — where you want investors from
- `preferences.minimum_outreach_grade` — B means only A+B grade investors get emails

## Step 5: Seed Your Investor List

```bash
cp investors.example.yml investors.yml
```

The example has 10 investors across sectors. Replace with investors relevant to YOUR sector. Or start empty and use `/scan` to discover investors.

## Step 6: Verify Setup

Open Claude Code in the pitch-ops directory:

```bash
claude
```

Then type:

```
/pitch-eval
```

This evaluates your `pitch.md` and flags any missing sections before you start outreach.

---

## Usage

### Quick Start: Full Pipeline

```
/pipeline signal cleantech pre-seed europe
```

This runs the complete workflow: scan → score → one-pager → email draft.

### Individual Commands

| Command | What It Does |
|---------|-------------|
| `/scan signal cleantech pre-seed europe` | Discover new investors |
| `/fit-score all` | Score all investors A-F |
| `/thesis-match contrarian-ventures` | Deep research on one investor |
| `/outreach-gen top5` | Draft emails for top 5 |
| `/one-pager contrarian-ventures` | Generate tailored PDF |
| `/track check` | View pipeline dashboard |
| `/track update {id} replied` | Update investor status |
| `/follow-up stale` | Draft follow-ups for non-responders |
| `/pitch-eval` | Check pitch completeness |

### Auto-Detect Mode

Paste an investor URL or firm name directly into Claude Code:

```
https://paleblue.vc
```

or

```
Sequoia Capital
```

pitch-ops will automatically run: thesis-match → fit-score → one-pager → outreach email.

---

## Folder Structure

```
pitch-ops/
├── pitch.md                    # YOUR pitch (gitignored)
├── config/profile.yml          # YOUR profile (gitignored)
├── investors.yml               # YOUR investor list (gitignored)
├── outreach/
│   ├── drafts/                 # Email drafts (gitignored)
│   └── one-pagers/             # PDF exec summaries (gitignored)
├── reports/                    # Thesis reports, scorecards (gitignored)
├── pipeline/                   # Pipeline status snapshots (gitignored)
├── .claude/commands/           # Slash commands (committed)
├── modes/                      # Mode specifications (committed)
├── scripts/                    # PDF generator, etc. (committed)
├── pitch.example.md            # Template (committed)
├── config/profile.example.yml  # Template (committed)
├── investors.example.yml       # Starter list (committed)
└── CLAUDE.md                   # System rules (committed)
```

**Personal data** (pitch.md, investors.yml, outreach/, reports/) is gitignored.
**Templates and tools** (examples, commands, scripts) are committed and shared.

---

## Troubleshooting

### "pitch.md is missing or empty"
Run `cp pitch.example.md pitch.md` and fill in your details.

### "investor-id not found"
Check `investors.yml` for valid IDs. IDs are kebab-case: `contrarian-ventures`, not `Contrarian Ventures`.

### Puppeteer/PDF fails
```bash
# Reinstall Puppeteer with bundled Chrome
npm install puppeteer
npx puppeteer browsers install chrome

# Or skip PDF and use markdown one-pagers instead
```

### WebSearch returns no results
Some investor websites block automated access. If thesis-match can't fetch a site:
- Try searching for "{firm name} investment thesis blog" instead
- Check Crunchbase or PitchBook for public data
- Manually add thesis info to investors.yml

### Scoring seems wrong
- Check `config/profile.yml` weights — they must sum to 100
- Run `/pitch-eval` to verify your pitch.md has all sections filled
- Geography and stage fit are the most common scoring issues

---

## Privacy & Security

- All data stays local — nothing is sent to third-party services
- `.gitignore` protects personal files from accidental commits
- `auto_send_emails: false` prevents any automated sending
- The founder approves every email before it's sent

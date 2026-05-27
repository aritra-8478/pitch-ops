#!/bin/bash
set -e

echo "Setting up pitch-ops..."

# Install Node dependencies
npm install

# Install Chromium for PDF generation
npx playwright install chromium

# Copy example files (only if destination doesn't already exist)
[ -f pitch.md ]                  || cp pitch.example.md pitch.md
[ -f config/profile.yml ]        || cp config/profile.example.yml config/profile.yml
[ -f investors.yml ]             || cp investors.example.yml investors.yml

# Create required directories
mkdir -p cache reports outreach/drafts outreach/one-pagers pipeline data/imports

echo ""
echo "Setup complete! Next steps:"
echo "1. Edit pitch.md with your startup details"
echo "2. Edit config/profile.yml with your profile"
echo "3. Open Claude Code: claude"
echo "4. Run: /pitch-eval     (score your pitch — required before outreach)"
echo "5. Run: /scan signal [sector] [stage] [geo]"

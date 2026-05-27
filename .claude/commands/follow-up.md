Execute the /follow-up email generation command with arguments: $ARGUMENTS

Parse $ARGUMENTS as one of:
- `{investor-id}` — generate follow-up for specific investor
- `stale` — find all investors needing follow-up (>7 days, no reply)
- `batch` — generate follow-ups for all eligible investors

---

## HARD RULE

**NEVER auto-send. All drafts go to /outreach/drafts/ for founder review.**

---

## EXECUTION STEPS

### 1. READ REQUIRED FILES

- `investors.yml` — investor statuses, last_contacted dates, followup_count
- `config/profile.yml` — sender details, signature
- Original email: `/outreach/drafts/{investor-id}-email*.md`
- Thesis report: `/reports/{investor-id}-thesis.md` (for context)

### 2. DETERMINE SCOPE

**If $ARGUMENTS = "stale":**
- Scan investors.yml for all with status `outreach_sent`
- Check `last_contacted` date — flag any >7 days old
- These are the follow-up candidates
- If none found, report "No stale entries — all investors either replied or were contacted recently"

**If $ARGUMENTS = "batch":**
- Find ALL investors eligible for follow-up (outreach_sent, no reply, >7 days)
- Generate follow-ups for all of them

**If $ARGUMENTS = {investor-id}:**
- Find that specific investor
- Validate they're in `outreach_sent` status
- If not, WARN: "This investor hasn't been contacted yet. Run /outreach-gen first."

### 3. DETERMINE FOLLOW-UP NUMBER

For each investor:
- Check `followup_count` field in investors.yml (default: 0)
- FU #1: 7-10 days after initial cold email
- FU #2: 14 days after FU #1
- FU #3: 21 days after FU #2
- After FU #3: mark `on_hold`, revisit in 60 days

### 4. GENERATE FOLLOW-UP EMAIL

**FU #1 (Brief bump — 3 sentences max):**
```
Subject: Re: {Original subject line}

Hi {first name},

Wanted to bump this up — happy to share a brief update on {one new development since last email} if helpful.

Would 15 minutes work this week or next?

Best,
{Signature}
```

**FU #2 (Add new signal):**
```
Subject: Re: {Original subject line}

Hi {first name},

Quick update since my last note — {new signal: grant awarded / LOI signed / pilot launched / new metric / press mention / partnership}.

{One sentence connecting this signal to their thesis.}

Still happy to connect for 15 minutes if the timing works.

Best,
{Signature}
```

**FU #3 (Graceful exit — leave door open):**
```
Subject: Re: {Original subject line}

Hi {first name},

I'll leave it here — understood if the timing or fit isn't right.

If PrānaPure comes back on your radar as we hit our next milestones, I'd welcome the conversation.

Best,
{Signature}
```

### 5. FOLLOW-UP PRINCIPLES

- NEVER guilt-trip — no "I know you're busy" or "Just circling back" or "Just checking in"
- FU #2 MUST add new signal — something that happened since last contact
- Keep each FU shorter than the previous email
- FU #3 is a breakup email — close gracefully, preserve relationship
- After FU #3 with no reply → mark investor as `on_hold`

### 6. SAVE DRAFTS

Save to: `/outreach/drafts/{investor-id}-followup-{N}-{YYYY-MM-DD}.md`

Format:
```markdown
# Follow-Up #{N}: {Firm Name}

**To:** [{Partner Name}]
**Subject:** Re: {Original subject}
**Follow-Up Number:** {N} of 3
**Days Since Last Contact:** {days}

---

{Full email body}

---

**Status:** DRAFT — Pending founder review before sending
**Word Count:** {N} words
**Original Email:** /outreach/drafts/{investor-id}-email-{date}.md
```

### 7. UPDATE investors.yml

After generating follow-up:
- Increment `followup_count` for the investor
- Update `last_contacted` to today's date (ONLY after founder actually sends)
- If FU #3 generated, note: "After sending, update status to on_hold if no reply in 7 days"

### 8. REPORT TO USER

```
Follow-Up Drafts Generated — {date}

| Investor | FU # | Days Since Contact | File |
|----------|------|-------------------|------|
| {firm} | {N} | {days} | /outreach/drafts/{id}-followup-{N}-{date}.md |

Status: All drafts in /outreach/drafts/ — review before sending
After sending: /track update {investor-id} outreach_sent

{If FU #3}: After FU #3, if no reply in 7 days, run:
  /track update {investor-id} on_hold
```

---

## ANTI-PATTERNS

- NEVER use "Just checking in" or "I know you're busy"
- NEVER guilt-trip the investor
- NEVER send FU #2 without adding a new signal/update
- NEVER exceed 3 follow-ups — after FU #3, move to on_hold
- NEVER auto-send — all drafts require founder approval

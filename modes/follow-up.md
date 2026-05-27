# Mode: follow-up
# Draft follow-up emails based on pipeline stage and days elapsed.

## HARD RULE
Never auto-send. All drafts go to /outreach/drafts/ for human review.

## Trigger
Run when: pipeline-track flags a stale entry (>7 days, no reply).

## Inputs
- `investors.yml` — investor status, last_contacted date
- `/outreach/drafts/{investor-id}-email-{date}.md` — original cold email
- `/reports/{investor-id}-thesis.md` — thesis context

## Follow-Up Timing
| Follow-Up | Timing | Tone |
|-----------|--------|------|
| FU #1 | 7–10 days after cold email | Brief, light bump |
| FU #2 | 14 days after FU #1 | Add new signal (update, press, grant) |
| FU #3 | 21 days after FU #2 | Graceful exit — leave door open |

After FU #3 with no reply: mark `on_hold`, revisit in 60 days.

## Follow-Up Principles
1. **Never guilt-trip** — no "I know you're busy" or "Just circling back"
2. **Add new signal in FU #2** — new traction, press mention, grant decision, pilot update
3. **Keep it shorter than the original** — FU #1 is 3 sentences max
4. **FU #3 is a breakup email** — close the loop gracefully, leave door open

## Follow-Up Templates

### FU #1 (7–10 days)
```
Subject: Re: {Original subject}

Hi {first name},

Wanted to bump this up — happy to share a brief update on {one new thing} if helpful.

{Signature}
```

### FU #2 (14 days after FU #1)
```
Subject: Re: {Original subject}

Hi {first name},

Quick update since my last note — {new signal: grant/LOI/pilot/metric}.

Still happy to connect for 15 minutes if the timing works.

{Signature}
```

### FU #3 (21 days after FU #2)
```
Subject: Re: {Original subject}

Hi {first name},

I'll leave it here — understood if the timing or fit isn't right.

If PrānaPure comes back on your radar as we grow, I'd welcome the conversation.

{Signature}
```

## Output
Save to: `/outreach/drafts/{investor-id}-followup-{n}-{date}.md`
Update `investors.yml`: increment `followup_count`, update `last_contacted`

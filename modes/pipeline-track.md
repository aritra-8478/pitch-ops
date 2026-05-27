# Mode: pipeline-track
# Log outreach status, next actions, and follow-up queue across all investors.

## Trigger
Run when: after sending outreach, after a reply, after a meeting, or weekly pipeline review.

## Inputs
- `investors.yml` — investor list with status fields
- `/outreach/drafts/` — sent email history
- `config/profile.yml` — pipeline stages definition

## Pipeline Stages
```
identified → researched → scored → outreach_drafted → outreach_sent
→ replied → meeting_scheduled → meeting_done → dd_requested
→ term_sheet → closed_won / closed_lost / on_hold
```

## Process
1. Read current status from `investors.yml`
2. Show pipeline summary: how many investors at each stage
3. Flag stale entries: outreach sent >7 days ago with no reply → suggest follow-up
4. Flag upcoming follow-ups based on last_contacted date
5. Highlight investors who replied — what is the next action?
6. Show closed pipeline: wins and losses with reason

## Output
Save pipeline snapshot to: `/pipeline/status-{date}.yml`
Print dashboard to terminal

### Dashboard Format
```
=== pitch-ops Pipeline — {date} ===

ACTIVE (by stage)
  identified:         {n}
  researched:         {n}
  scored:             {n} (A: {a}, B: {b}, C: {c}, D: {d})
  outreach_drafted:   {n}
  outreach_sent:      {n}
  replied:            {n}
  meeting_scheduled:  {n}
  meeting_done:       {n}
  dd_requested:       {n}
  term_sheet:         {n}

CLOSED
  won:  {n}
  lost: {n}

ACTION QUEUE
  [!] Follow up needed (>7 days):  {investor names}
  [>] Replied — next step needed:  {investor names}
  [M] Meeting this week:           {investor names}
```

## Anti-Patterns
- Do not auto-advance stages — founder must confirm each stage change
- Do not mark closed_won until a signed term sheet exists

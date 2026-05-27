Execute the /track pipeline management command with arguments: $ARGUMENTS

Parse $ARGUMENTS as one of:
- `check` — display full pipeline dashboard
- `update {investor-id} {new-stage}` — move investor to a new stage

---

## VALID PIPELINE STAGES

```
identified → researched → scored → outreach_drafted → outreach_sent
→ replied → meeting_scheduled → meeting_done → dd_requested
→ term_sheet → closed_won / closed_lost / on_hold
```

---

## IF $ARGUMENTS = "check" — DISPLAY DASHBOARD

### 1. Read investors.yml

Read the full `investors.yml` file. For each investor, extract:
- `id`, `firm`, `status`, `grade`, `fit_score`, `last_contacted` (if exists)

### 2. Count by stage

Count how many investors are at each pipeline stage.

### 3. Count by grade

Count A, B, C, D, F grade investors separately. Also count unscored (fit_score: null).

### 4. Check for stale entries

An entry is stale if:
- `status` is `outreach_sent`
- `last_contacted` exists and is more than 7 days ago
- No reply recorded

### 5. Check for action items

- Investors with `status: replied` — need next step (schedule meeting)
- Investors with `status: meeting_scheduled` — upcoming this week?
- Investors with `status: outreach_drafted` — drafts ready, need founder review to send

### 6. Print dashboard

```
=== pitch-ops Pipeline — {YYYY-MM-DD} ===

PIPELINE STATUS
  identified:         {n}
  researched:         {n}
  scored:             {n}
  outreach_drafted:   {n}
  outreach_sent:      {n}
  replied:            {n}
  meeting_scheduled:  {n}
  meeting_done:       {n}
  dd_requested:       {n}
  term_sheet:         {n}

CLOSED
  won:     {n}
  lost:    {n}
  on_hold: {n}

GRADE BREAKDOWN
  A (85+):  {count} — {firm names, comma-separated}
  B (70-84): {count} — {firm names}
  C (55-69): {count} — {firm names}
  D/F:      {count} — {firm names}
  Unscored: {count} — {firm names}

ACTION QUEUE
  [!] Follow up needed (sent >7 days, no reply):
      {investor names or "None"}

  [>] Replied — schedule meeting:
      {investor names or "None"}

  [M] Meetings this week:
      {investor names or "None"}

  [D] Drafts ready to review & send:
      {investor names or "None"}

TOTAL: {total} investors tracked
```

### 7. Save snapshot

Save pipeline state to `pipeline/status-{YYYY-MM-DD}.yml`.

---

## IF $ARGUMENTS starts with "update" — CHANGE STATUS

Parse: `update {investor-id} {new-stage}`

### 1. Validate

- Read `investors.yml`
- Find investor with matching `id`
- If not found, list all valid IDs and STOP
- Validate `new-stage` is in the valid stages list above
- If invalid, list valid stages and STOP

### 2. Update investors.yml

Using the Edit tool on `investors.yml`:
- Find the investor's entry
- Change `status: {old}` to `status: {new-stage}`
- If new stage is `outreach_sent`: also add/update `last_contacted: "{YYYY-MM-DD}"`
- If new stage is `replied`: note that next step is to schedule a meeting

### 3. Confirm

```
Pipeline Updated

  {Firm Name}: {old_status} → {new_stage}
  Updated: {YYYY-MM-DD}

  {Context-specific next step suggestion}

  /track check — view full dashboard
```

---

## ANTI-PATTERNS

- Do NOT auto-advance stages — founder must explicitly request
- Do NOT mark closed_won without confirmed signed term sheet
- Do NOT remove investors — use closed_lost or on_hold instead
- Do NOT skip stale-entry check when showing dashboard
- Do NOT update investors.yml without reading it first

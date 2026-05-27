This command drafts ONE personalized email grounded in the investor's actual thesis. It is not a template system.

Execute the /outreach-gen email drafting command with arguments: $ARGUMENTS

Parse $ARGUMENTS as one of:
- `{investor-id}` — generate email for single investor (e.g., contrarian-ventures)
- `top5` — generate emails for top 5 from fit-score ranking
- `grade:A` or `grade:B` — generate emails for all investors with that grade
- `batch:1` or `batch:2` — generate emails for pre-defined batch
- `--no-limit` — append to any argument above to bypass the per-session email cap

If `--no-limit` is present, strip it from $ARGUMENTS before processing scope, and set `LIMIT_OVERRIDE = true`.

---

## HARD RULE

**NEVER auto-send emails. All drafts go to /outreach/drafts/ for founder review.**

---

## EXECUTION STEPS

### 0. PITCH QUALITY GATE

Run before generating any emails:
```bash
node scripts/pitch-gate.js
```

- **Exit 0 (PASS, ≥75):** Proceed silently.
- **Exit 4 (WARN, 60–74):** Print the WARN message, then proceed.
- **Exit 3 (BLOCKED, <60):** Print the BLOCKED message. **Do not generate any emails. Stop here.**
- **Exit 1/2 (NO_EVAL/STALE):** Ask founder to run `/pitch-eval` first. Stop here.

### 0b. SESSION LIMIT CHECK

**Skip this step entirely if `LIMIT_OVERRIDE = true`.**

1. Read `max_emails_per_session` from `config/profile.yml` → `outreach.max_emails_per_session`. Default: **15**.
2. Read `pipeline/session-counter.json` if it exists:
   ```json
   { "session_start": "ISO-timestamp", "count": 0, "emails_drafted": [] }
   ```
3. **Determine if this is a new session:** If `session_start` is more than 4 hours ago, treat as a new session — reset `count` to 0 and update `session_start` to now.
4. If file does not exist, initialize it: `{ "session_start": now, "count": 0, "emails_drafted": [] }`.
5. Calculate remaining capacity: `remaining = max_emails_per_session - count`.
6. If `remaining <= 0`, print and **STOP**:
   ```
   ⏸ Session limit reached: {count}/{max_emails_per_session} emails drafted this session.
   Review these drafts before generating more: /review all
   To continue without reviewing, run: /outreach-gen {args} --no-limit

   pitch-ops prioritizes quality matches over volume.
   Review each batch of {max_emails_per_session} before generating more.
   ```
7. If the current scope would exceed the limit, warn and **trim the scope**:
   ```
   ⚠ {scope_count} emails requested, {remaining} slots remaining this session.
   Generating {remaining} emails. Run again after reviewing to continue.
   ```
   Trim the investor list to `remaining` investors.
8. Proceed with the (possibly trimmed) scope.

---

### 1. READ REQUIRED FILES (mandatory)

- `pitch.md` — source of truth for all content
- `config/profile.yml` — sender name, email, signature preferences, **writing_style**
- `investors.yml` — investor data and grades

Read `outreach.writing_style` from `config/profile.yml`. Valid values: `casual`, `professional`, `technical`, `storyteller`. Default to `professional` if missing or unrecognized.

If `pitch.md` is missing or empty, STOP immediately.

### 2. DETERMINE SCOPE

Based on $ARGUMENTS:
- Single `{investor-id}` → generate 1 email
- `top5` → read `/reports/investor-ranking-{latest}.tsv`, take top 5
- `grade:A` → filter investors.yml for grade A
- `grade:B` → filter for grade B
- `batch:N` → use batch definition from config

**IMPORTANT:** Never generate emails for F-grade investors.

**Email Structure Rotation (assign before drafting):**
Read `templates/email-structures.json`. Assign one structure per investor:
- Sequence: A → B → C → D → E → A (loop)
- Skip **C (Mutual Connection)** unless a real mutual connection exists in the investor's data
- Never assign the same structure to consecutive investors in a batch
- For a single investor: use A (or the next in sequence if previous email is known)
- Record each assignment so self-review can verify no consecutive repeats

### 2b. FIRM DEDUP CHECK

**Prevent duplicate outreach to the same fund.**

For each investor in scope:

1. Read their `firm` field from `investors.yml`.
2. Normalize the firm name for comparison: lowercase, strip punctuation, strip common suffixes (`capital`, `ventures`, `vc`, `fund`, `partners`). Apply aliases:
   - `a16z` = `andreessen horowitz`
   - `sequoia` = `sequoia capital`
   - `gv` = `google ventures`
   - `yc` = `y combinator`
3. Scan ALL other investors in `investors.yml` for matching normalized firm name.
4. **If another entry at the same firm exists with any contacted status** (`outreach_drafted`, `outreach_sent`, `replied`, `meeting_scheduled`, `term_sheet`), print this warning and **pause**:

   ```
   ⚠ SAME-FIRM OUTREACH WARNING
   ─────────────────────────────
   You are about to draft for: {investor-id} ({firm})
   {other-investor-id} at {firm} already has status: {status}

   Partners at the same fund talk. Reaching out to multiple people
   at the same firm without a warm handoff can signal that you're
   spamming the fund — and can kill both threads.

   Options:
     [skip]  — Remove {investor-id} from scope. Recommended.
     [yes]   — Generate email anyway. A warning note will be added to the draft header.
     [abort] — Stop the entire batch.
   ```

   - **skip**: Remove from scope, continue batch. Log to console: `⏭ Skipped {investor-id} — same-firm conflict with {other-id} ({firm})`.
   - **yes**: Generate the email. Prepend this line to the draft file's metadata block:
     `⚠ SAME-FIRM WARNING: {other-investor-id} at {firm} already has status {status}. Review before sending.`
   - **abort**: Stop everything.

5. **If the current scope itself contains multiple investors at the same firm** (you're about to email two people at the same fund in one batch), warn before drafting any of them:

   ```
   ⚠ BATCH SAME-FIRM WARNING
   {investor-id-1} and {investor-id-2} are both at {firm}.
   Generating emails for both creates two parallel threads at the same fund.
   Keeping higher-scored entry: {higher-scored-id}. Remove the other? [yes / keep both]
   ```

   Default: keep the higher-scored investor, remove the lower-scored one from scope.

---

### 3. CHECK PREREQUISITES

For each investor in scope:
- Check if `/reports/{investor-id}-thesis.md` exists
- If NO thesis report: WARN user, recommend running `/thesis-match` first
- Check if `/reports/{investor-id}-scorecard.md` exists
- Proceed even without scorecard, but note reduced personalization quality

### 3b. DATA QUALITY GATE

For each investor in scope, before drafting:
1. Run: `node scripts/cache-manager.js quality-check {investor-id}`
2. Read `data_quality_score` from the output.
3. If score < 40 OR cache does not exist, STOP for that investor and print:
   ```
   ⚠ Investor data too incomplete for personalized outreach.
   Run /research {investor-id} first.
   Data quality score: {score}/100
   ```
4. Do NOT generate an email draft for this investor.
5. In batch mode, skip and continue to next investor.

### 4. GENERATE EMAIL FOR EACH INVESTOR

Read the thesis report and scorecard for context. Then draft email following these principles:

**Email Principles:**
1. Open with THEIR thesis, not your pitch — show you've done homework
2. One hook sentence — the intersection of their worldview and PrānaPure
3. Three traction bullets — most credible signals only
4. Crisp ask — meeting, not money ("15 minutes to share what we're building")
5. No attachments in cold email
6. Under 200 words total

**Email Structure Selection:**
Apply the structure assigned in Step 2. Each structure has a fixed section order and opener pattern:

| Structure | Name | Section Order | Opener Pattern |
|-----------|------|--------------|----------------|
| **A** | Portfolio Hook | portfolio_hook → traction → ask → cta | Name a portfolio company; explain why it signals they understand this space |
| **B** | Thesis Quote | thesis_quote → problem_framing → solution → cta | Use their exact words or a paraphrase from their website/writing |
| **C** | Mutual Connection | mutual_connection → credibility → traction → cta | Name the shared connection explicitly — no vague "I came across your work" |
| **D** | Industry Insight | industry_insight → our_approach → metrics → cta | Lead with a specific stat or non-obvious market observation |
| **E** | Direct Ask | direct_ask → why_us → proof_points → cta | First sentence IS the ask, framed around their thesis |

**Variation Rules (enforce all, track across the batch):**

1. **First word** — Never start two emails in a batch with the same first word. Banned openers: "Hi", "I", "We", "Your". Use the investor name, a portfolio company name, a stat, or a thesis reference instead.

2. **CTA** — Never reuse the same CTA phrasing in the same batch. Draw from this pool (track which have been used):
   - "Would 15 minutes make sense this week?"
   - "Open to a quick call to share what we're seeing?"
   - "I'd love 15 minutes to show you what we've built."
   - "Worth 15 minutes to dig into the data?"
   - "15 minutes this week?"
   - "Happy to share more — 15 minutes?"
   - "Could be interesting to compare notes — open to a call?"
   - "Would a short intro call be useful?"

3. **Sentence length** — Mix short (5–8 words) with medium (12–18 words). Pattern: short → medium → medium → short → medium. Never write three consecutive sentences of the same length.

4. **Tone** — Match tone to investor archetype from their profile:
   - `institutional_vc` → formal: precise language, data-forward, no contractions
   - `early_stage_vc` → analytical: thesis-first, concise, one casual phrase allowed
   - `angel` → conversational: first-name basis, direct, warmer close
   - `impact_fund` → values-aligned: lead with mission, ground in impact metrics
   - `corporate_vc` → professional: ROI framing, partnership angle, strategic fit
   - Default (unknown archetype): analytical

**Writing Style (from config/profile.yml `outreach.writing_style`):**

Apply the founder's writing style across every sentence. Style overrides defaults — same investor data, same structure, fundamentally different email voice:

**`casual`**
- Short sentences (5–8 words dominant). Contractions throughout ("we're", "it's", "can't").
- First-person singular and direct. Reads like a text from a founder you already know.
- Lowercase subject line acceptable. No formal openers. CTA is blunt and warm.
- Example opener: "Saw Pale Blue Dot backed Kite. Makes me think you'd get what we're doing."

**`professional`**
- Clean, structured paragraphs. No contractions. Subject line title-cased.
- Clear value proposition format: context → differentiation → traction → ask.
- Neutral register — confident but not aggressive. Industry-standard cold email voice.
- Example opener: "Your investment in Kite demonstrated a conviction in hardware-enabled sustainability solutions."

**`technical`**
- Lead with the technical differentiation before the market framing.
- Assume the investor understands the domain — skip analogies, use precise terminology.
- Include a specific technical claim or metric upfront (bio-filtration efficiency, AWG yield rate, etc.).
- No throat-clearing. Dense information per sentence.
- Example opener: "We've achieved 94% PM2.5 removal at 0.8L/h AWG yield using mycelium-bound substrate — without HEPA media."

**`storyteller`**
- Open with a narrative hook: a scene, a person, a moment that created the problem.
- Origin story angle — why THIS founder, THIS problem, THIS moment in time.
- Emotional connection before commercial logic. Traction lands as proof, not the lead.
- Longer sentences to build tension; short sentence to land the punch.
- Example opener: "Three years ago, my co-founder's son was hospitalized with severe asthma — and the air purifier in his room had a Clean Air Delivery Rate sticker but no actual clean air."

**Email template (apply chosen structure's section order):**
```
Subject: {≤60 chars — specific hook, no generic "intro to startup"}

{Opening per assigned structure — first word must be unique in this batch}

{One sentence: intersection of their thesis and what we're building}

{2–3 traction bullets:}
- {Most credible signal — LOI, pilot, grant, program selection}
- {Second signal — partnership, validation, key metric}
- {Third signal — team credential, accelerator, recognition}

{CTA — select unused variant from pool above}

Best,
{Founder name from config/profile.yml}
{Title}
{Accelerator/credential}
{Email}
```

### 5. SELF-REVIEW EACH EMAIL

Before saving, check:
- [ ] Under 200 words?
- [ ] Opens with THEIR thesis/portfolio, not our pitch?
- [ ] Contains exactly 2-3 traction bullets?
- [ ] Ask is for a meeting, not money?
- [ ] No "revolutionary", "disruptive", "world-changing"?
- [ ] No "I hope this email finds you well"?
- [ ] Subject line is specific and under 60 characters?
- [ ] Signature matches config/profile.yml?
- [ ] Assigned structure matches rotation sequence (no consecutive repeat)?
- [ ] First word is unique across this batch?
- [ ] CTA not reused from another email in this batch?
- [ ] No three consecutive sentences of the same length?
- [ ] Tone matches investor archetype?
- [ ] Writing style matches `outreach.writing_style` from profile.yml (contraction usage, sentence density, opener type)?

### 6. SAVE DRAFTS

After saving each draft, increment the session counter (unless `LIMIT_OVERRIDE = true`):
- Read `pipeline/session-counter.json`
- Increment `count` by 1, append `investor-id` to `emails_drafted`
- Write back to `pipeline/session-counter.json`

Save each email to: `/outreach/drafts/{investor-id}-email-{YYYY-MM-DD}.md`

Format:
```markdown
# Email Draft: {Firm Name}

**To:** [{Partner Name or Firm Name} Partner]
**Subject:** {subject line}

---

{Full email body}

---

**Status:** DRAFT — Pending founder review before sending
**Word Count:** {N} words
**Based On:** /reports/{investor-id}-thesis.md
**Score:** {fit_score}/100 ({grade})

<!-- Structure: {A|B|C|D|E} | Personalization: {1-10}/10 | Tone: {tone} | Style: {casual|professional|technical|storyteller} -->
```

### 7. REPORT TO USER

```
Outreach Drafts Generated — {date}

Emails created: {N}

| Investor | Grade | Word Count | File |
|----------|-------|-----------|------|
| {firm1} | {grade} | {words} | /outreach/drafts/{id}-email-{date}.md |
| ... |

Status: All drafts saved to /outreach/drafts/
Action Required: Review and approve before sending

Next: Review emails, then /track update {id} outreach_sent
```

---

> **pitch-ops prioritizes quality matches over volume. Review each batch of 15 before generating more.**
> One bad cold email to a warm lead costs more than 10 great emails to cold ones.

---

## ANTI-PATTERNS (NEVER DO)

- Do NOT open with "I hope this email finds you well"
- Do NOT use "revolutionary", "disruptive", "world-changing"
- Do NOT paste the entire pitch.md into the email
- Do NOT include deck link unsolicited in first email
- Do NOT send to F-grade investors
- Do NOT generate emails for investors with data_quality_score < 40 — require /research first
- Do NOT auto-send — EVERYTHING goes to /outreach/drafts/
- Do NOT generate generic spray-and-pray emails
- Do NOT fabricate traction, revenue, or team credentials
- Do NOT use the same email structure for two consecutive investors in a batch
- Do NOT repeat CTA phrasing within a batch
- Do NOT start two emails with the same first word in a batch
- Do NOT ignore `writing_style` — casual and technical emails must sound fundamentally different, not just word-swapped

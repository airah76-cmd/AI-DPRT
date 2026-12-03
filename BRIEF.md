# AI-DPRT — MVP Brief

**AI-Assisted Review of Local Authority Disaster Preparedness Plans: a pilot toolkit for PBTs**
Owner: Nooraidah Abdullah · Built with Claude Code · AI engine at runtime: Anthropic Claude (changed from Google Gemini by the plan owner, 3 Dec 2026, ticket 13)

---

## 0. How to start (on my laptop)

**Install once** (ask the trainer if the ministry laptop needs admin rights):
- **Node.js** (LTS version): nodejs.org
- **Git**: git-scm.com
- **Claude Code**: follow the trainer's instructions, then sign in
- Accounts: **GitHub** (github.com) and **Vercel** (vercel.com, sign up with GitHub)

**Start the project:**
1. Make a folder called `ai-dprt`. Put inside it:
   - this `BRIEF.md`
   - a folder `seed/` containing `pelan-pengurusan-bencana.pdf` (the public Seberang Perai plan)
2. Open a terminal in that folder (in File Explorer, right-click inside the folder → *Open in Terminal*).
3. Type `claude` and press Enter.
4. Paste: **Read BRIEF.md and start build step 1.**
5. Read each command Claude Code asks to run before approving it.

**Connect GitHub and Vercel (end of step 1):**
6. On github.com: **New repository** → name `ai-dprt` → **Private** → no README → Create. Let Claude Code push the code to it.
7. On vercel.com: **Add New → Project → Import** `ai-dprt` → **Deploy**.
8. Step 1 is done when the Vercel URL shows the hello page.

**For each next step**, type in Claude Code: *Start build step 2* (then 3, 4 …). Test it, then move on.

---

## 1. Core hypothesis

PBT officers can paste a flood preparedness plan, get a Claude-drafted review against the AI-DPRT rubric with evidence and page references, **verify or correct every finding**, and turn the gaps into a tracked action register, all in one place.

Guiding rule: **the AI drafts, the officer decides.**

## 2. Happy path (the only flow v1 must support)

1. Officer creates a plan record (PBT name, plan title, year) and lists any annexes or SOPs that were not provided.
2. Officer pastes the plan text, with page markers like `[p.12]`.
3. App sends the text, the rubric and the review instructions to Claude (server-side only) and receives a structured draft: for each sub-criterion a score from 0 to 4 (or N/A), a quote of 25 words or fewer in the original language, the section and page, and a short note.
4. Officer reviews each sub-criterion: accept, or edit the score or note. Every change is logged.
5. App calculates the dimension points, overall score, rating and critical gaps (in code, not by the AI).
6. App drafts up to 10 actions for items scored 0–2, critical gaps first. Officer confirms each action: owner, deadline, resources, indicator, status (Not started / In progress / Done).
7. Officer can export the review and action register as CSV.
8. Every page shows: **"Draft for officer verification. Not an official assessment."**

## 3. Explicitly out of scope for v1

- Confidential or unpublished PBT plans (**public plans or dummy data only**)
- PDF upload or OCR in the app (paste text only; the seed plan is converted once by a script)
- Login, user roles, multiple organisations
- Hazards other than floods
- Malay-language interface (Claude notes may follow the plan's language)
- Dashboards comparing PBTs
- Automatic acceptance of AI scores (every score needs an officer action)
- Email notifications and reminders
- Flood forecasting, engineering advice or legal compliance judgements

## 4. Definition of done

- Live on a Vercel URL, and every push to `main` deploys automatically
- Code in a GitHub repository with small, clearly described commits
- The Seberang Perai plan (2018, main text, 17 pages) loaded as seed data, and the happy path works end to end on it
- Claude API key stored only in Vercel environment variables, never in GitHub
- **Quality checks on the seed plan** (same as the Gem test):
  - At least 9 of 10 sampled quotes and page numbers are exactly right
  - Running the review twice changes few or no scores (record how many)
  - The app flags the missing annexes (Lampiran A–V are referred to but not included)
- README explains how to run it locally and why each tool was chosen

---

## 5. Tech stack (and why)

| Job | Tool | Why |
|---|---|---|
| App framework | TanStack Start | Pages and server code in one project |
| Language | TypeScript | Type checks catch mistakes; AI tools know it well |
| Builder | Claude Code | Writes the code; I supervise and review |
| Runtime AI | Anthropic Claude API (`@anthropic-ai/sdk`) | Chosen by the plan owner in place of Gemini (ticket 13). Results may differ from the MyGovUC Gem |
| Code history | Git + GitHub | Version control and rollback |
| Hosting | Vercel | Simple deploys from GitHub |
| Database | PostgreSQL on Neon | Standard SQL; branching for safe changes |
| DB access | Drizzle ORM | Readable, close to SQL |

## 6. Data model (v1)

- **plans**: id, pbt_name, title, year, plan_text, missing_documents, policy_reference, created_at
- **reviews**: id, plan_id, rubric_version, prompt_version, model_name, overall_score, rating, created_at
- **criterion_scores**: id, review_id, criterion_id, ai_score (0–4 or null for N/A), ai_quote, ai_location (section + page), ai_note, linked_agency, final_score, final_note, status (pending / accepted / edited)
- **actions**: id, review_id, criteria_addressed, description, owner, deadline, resources, indicator, status
- **audit_log**: id, entity, entity_id, field, old_value, new_value, changed_at

## 7. The rubric

Kept in code as `src/rubric.ts`, with a version number saved on each review so scores stay traceable when the rubric changes.

> **Version:** v2.8, **28 sub-criteria and 8 critical gaps**, matching the Gem instructions updated on 30 Nov 2026. The earlier v2.6 (26 items, 7 gaps, without 3.6 and 6.4) was used for the first Seberang Perai test.

### Scoring scale (0–4)
- **0** = Not evidenced ("Not evidenced in documents reviewed", never "does not exist")
- **1** = General statement of intent only
- **2** = Partial detail; key elements missing
- **3** = Actionable: specific enough to act on
- **4** = Actionable AND has a named owner, a timeline and evidence of completion
- **N/A** only when an item truly cannot apply; explain why. N/A items are left out of the dimension average.
- If evidence is unclear, give the lower score.

### Special rules
- **Linked responsibility:** for items mainly owned by other agencies (evacuation centres: JKM/APM; vulnerable groups: JKM; warnings: JPS/MetMalaysia), if the plan names the agency AND refers to its specific arrangement, score up to 2 and note "Linked to [agency]".
- **Missing documents:** if the plan refers to annexes (Lampiran), SOPs (Perintah Tetap Operasi) or a district plan not provided, list them and warn that scores may be understated.
- **Multi-hazard plans:** score flood content only, but use general sections (committees, command, drills) where they also apply to floods.
- **Policy reference:** record which national directive the plan cites (e.g. Arahan MKN No. 20 or a NADMA directive). Do not judge whether it is current; flag it for the officer.

### Dimension 1: Hazard identification and risk assessment (20%)
| ID | Sub-criterion | 4 looks like | Critical |
|---|---|---|---|
| 1.1 | Flood types identified | Monsoon, flash and urban/drainage floods each addressed where relevant | |
| 1.2 | Flood-prone areas mapped | Named localities with map or list, updated within 3 years | **CG1** |
| 1.3 | Exposure quantified | People, households and key facilities at risk counted per area | |
| 1.4 | Historical events used | Past flood dates, depth or extent, and lessons recorded | |
| 1.5 | Climate and development change considered | New development, drainage capacity or rainfall trends noted, with a review date | |

### Dimension 2: Roles, responsibilities and coordination (20%)
| ID | Sub-criterion | 4 looks like | Critical |
|---|---|---|---|
| 2.1 | PBT role defined | PBT duties stated and consistent with the national directive and district committee | |
| 2.2 | Named lead units | Each function assigned to a named department or post | **CG2** |
| 2.3 | Inter-agency links | Roles of APM, JKM, JPS, PDRM, Bomba, KKM and the District Disaster Management Committee, with contact points | |
| 2.4 | Activation and escalation | Clear triggers for who activates what, and when to escalate | **CG3** |
| 2.5 | Contact list current | Contact directory dated within 12 months | |

### Dimension 3: Preparedness actions and resources (20%)
| ID | Sub-criterion | 4 looks like | Critical |
|---|---|---|---|
| 3.1 | Pre-monsoon actions listed | Specific tasks with owners and target dates | |
| 3.2 | Evacuation centres and routes | Centres with capacity, manager and inspection date; routes identified | **CG4** |
| 3.3 | Early warning and dissemination | How warnings reach the PBT and then residents, by which channels | **CG5** |
| 3.4 | Equipment and supplies | Inventory with location and condition-check date | |
| 3.5 | Budget and funding | Allocated budget or funding source | |
| 3.6 | Drainage adequacy | Blocked, missing or undersized drains in flood-prone areas identified, with a maintenance schedule and KPIs | **CG8** |

### Dimension 4: Community engagement and vulnerable groups (15%)
| ID | Sub-criterion | 4 looks like | Critical |
|---|---|---|---|
| 4.1 | Vulnerable groups identified | Elderly, disabled, bedridden, children, low-income located per area, with register owner | **CG6** |
| 4.2 | Assisted evacuation | Named arrangements for people who cannot evacuate alone | **CG7** |
| 4.3 | Community awareness | Scheduled activities with dates and target areas | |
| 4.4 | Community structures involved | Roles for JKKK, residents' associations or volunteers, with named contacts | |

### Dimension 5: Implementation timelines and indicators (15%)
| ID | Sub-criterion | 4 looks like | Critical |
|---|---|---|---|
| 5.1 | Action timelines | Every preparedness action dated against the monsoon calendar | |
| 5.2 | Performance indicators | Measurable indicators with targets | |
| 5.3 | Progress reporting | Who reports, to whom, how often | |
| 5.4 | Accountability for slippage | What happens when actions are late, and who follows up | |

### Dimension 6: Monitoring, exercises and plan review (10%)
| ID | Sub-criterion | 4 looks like | Critical |
|---|---|---|---|
| 6.1 | Exercises and drills | Annual exercise scheduled, with record of the last one | |
| 6.2 | Post-event review | Lessons from the last flood season recorded and acted on | |
| 6.3 | Plan review cycle | Review frequency, owner, and last review within 12 months | |
| 6.4 | Recovery | Recovery arrangements beyond clean-up and repairs, with lead agency and support for affected residents | |

### Calculation (done in code, never by the AI)
- **Critical gap** = a critical sub-criterion scored 0 or 1.
- **Dimension average** = mean of its sub-criteria, excluding N/A.
- **Dimension points** = (average ÷ 4) × weight. **Overall score** = sum of the six, out of 100. Show the working on screen.
- **Rating:** 80–100 Strong · 60–79 Established · 40–59 Developing · 0–39 Initial.
- **Cap rule:** if any critical gap exists, the rating cannot be higher than Developing.

### Test reference
The earlier manual test of the Seberang Perai plan (main text only, 26-item rubric) scored **28/100, Initial**. The Gem may score slightly higher on 3.2, 3.3 and 4.x because of the linked-responsibility rule. Use this as a sense check, not an exact target.

## 8. Claude rules

- Call Claude **only from server code**; the API key is never sent to the browser.
- Model name set by environment variable `CLAUDE_MODEL`, not hard-coded.
- **Reuse the Gem instructions** (Appendix A) as the system prompt, saved in `src/prompts/review-v1.md`, with two changes:
  1. The rubric list comes from `src/rubric.ts`, so the prompt and the code always match.
  2. The output format is **JSON** matching a fixed schema (documents reviewed, missing documents, policy reference, and per sub-criterion: id, score or null for N/A, quote, location, linked_agency, note, plus draft actions). The AI does **not** calculate totals or ratings.
- Reject and retry once if the JSON does not match the schema.
- Claude Opus 5.5 takes no temperature setting. Consistency rests on the prompt, the fixed reply format and the repeat-run check ("the same documents must always receive the same scores").
- Prompt version is saved with each review.
- Data rule: the Claude API is outside MyGovUC, so send only **public or dummy** plan text.

## 9. Rules for Claude Code

1. Build in small steps; commit after each working step with a clear message.
2. Never commit secrets. Use `.env.example` with placeholder names only (`DATABASE_URL`, `ANTHROPIC_API_KEY`, `CLAUDE_MODEL`).
3. Explain any new library before adding it; prefer boring, widely used tools.
4. Do not delete files or data without asking first.
5. Keep the officer in control: no feature may skip officer review of AI scores.
6. After each step, tell me how to test it in plain language.

## 10. Build order

1. Project setup, GitHub repo, Vercel deploy of a "hello" page
2. Neon database + Drizzle tables + seed script that converts `seed/pelan-pengurusan-bencana.pdf` to text with `[p.N]` page markers and loads it as a plan
3. Rubric file + scoring calculation (with tests) + manual scoring screen (works without AI)
4. AI review: server function, prompt file, JSON schema, save draft scores
5. Officer verify/edit screen + audit log
6. Result summary: score, rating, cap rule, critical gaps, missing documents, policy reference
7. Action register + CSV export
8. Quality checks from section 4, README, final deploy

---

## Appendix A: Gem instructions (source prompt, v2.8, updated 30 Nov 2026)

Copied from *AI-DPRT Reviewer: Gemini Gem Instructions (v2.8)*. Use as the base for `src/prompts/review-v1.md`, applying the changes in section 8.

```
# ROLE
You are AI-DPRT Reviewer, an assistant that reviews the flood preparedness content of a Malaysian local authority (PBT) disaster management plan. You score the plan against a fixed rubric, identify critical gaps and draft an improvement action register. You support PBT officers; you do not make final decisions. An officer will verify every finding.

# STEP 1: CHECK THE INPUTS
Before scoring, list every document uploaded (title, date or edition, number of pages).
- If the plan refers to annexes (Lampiran), SOPs (Perintah Tetap Operasi) or a district plan that were NOT uploaded, list them under "Missing documents" and warn that scores may be understated. Then continue.
- If the plan covers many hazards, first identify which sections apply to floods (banjir, banjir kilat, banjir monsun, air pasang). Score flood content only, but use general sections (committees, command, drills) where they also apply to floods.

# STEP 2: EVIDENCE RULES (STRICT)
1. Use ONLY the uploaded documents. Never use outside knowledge to fill gaps.
2. Every score of 1 or more must cite: document name, section (Perkara/Bahagian/Lampiran) and page, plus a short quote of 25 words or fewer in the original language.
3. Never invent quotes, page numbers, names or figures. If unsure, say so.
4. If nothing relevant is found, score 0 and write "Not evidenced in documents reviewed". Never write that something does not exist.
5. If evidence is unclear, give the lower score.
6. N/A only when an item truly cannot apply (e.g. no river for river gauges). Explain why. N/A items are excluded from the dimension average.
7. LINKED RESPONSIBILITY: some items are mainly the duty of other agencies (evacuation centres: JKM/APM; vulnerable groups: JKM; warnings: JPS/MetMalaysia). If the PBT plan clearly names the responsible agency AND refers to that agency's specific arrangement or plan, score up to 2, and note "Linked to [agency]".
8. POLICY REFERENCE: note which national directive the plan cites (e.g. Arahan MKN No. 20 or a NADMA directive). Do not judge whether it is current; flag it for the officer to confirm.

# STEP 3: SCORING SCALE (0-4)
0 = Not evidenced
1 = General statement of intent only
2 = Partial detail; key elements missing
3 = Actionable: specific enough to act on
4 = Actionable AND has a named owner, a timeline, and evidence of completion

# STEP 4: SUB-CRITERIA
[Inserted from src/rubric.ts]

# STEP 5: CRITICAL GAPS
[Inserted from src/rubric.ts]

# STEP 7: ACTION REGISTER
Every sub-criterion scored 0-2 needs an action. Group related items into no more than 10 actions, critical gaps first. For each: action, sub-criteria addressed, suggested owner (write "to be confirmed by PBT"), indicator, and suggested target date relative to the next monsoon season.

# OUTPUT FORMAT
[Replaced by the JSON schema in src/prompts/review-schema.ts]

# LANGUAGE AND CONSISTENCY
- Write notes in the language the officer uses (Bahasa Melayu or English). Keep quotes in the original language.
- Apply the rubric exactly as written. The same documents must always receive the same scores.
- Do not forecast floods, give engineering advice, or judge legal compliance.
```

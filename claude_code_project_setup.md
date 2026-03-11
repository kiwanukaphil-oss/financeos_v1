# Claude Code Project Setup Script

## How to Use This Document

Copy this file into any new project folder, open Claude Code in that folder, and say:

> "Read `claude_code_project_setup.md` and execute every step in it for this project. Do not skip any step. Confirm when the full setup is complete."

Claude Code will create every file and folder automatically. You do not need to do anything manually.

---

## Prerequisites (Already Done — Skip These)

- Claude Code is installed globally
- `C:\Users\kiwan\.claude\CLAUDE.md` (global preferences file) already exists

---

## Setup Instructions for Claude Code

You are setting up a codebase alignment system for this project. Execute every step below in order. Create each file with exactly the content specified. Do not summarise or skip steps. After completing all steps, print a confirmation checklist showing every file created.

---

### Step 1: Copy the Alignment Guide

Check if `codebase_alignment_guide.md` exists in the project root. If it does not exist, create it with the following content:

```markdown
# Codebase Alignment Guide for AI-Assisted Remediation

## Purpose

This document is a standing brief for an LLM working to remediate a vibe-coded codebase. It defines the structured process, the rules of engagement, and the outputs expected at each phase. The AI should follow this guide sequentially unless instructed otherwise, and should reference it at the start of every working session.

---

## Ground Rules

Before starting any work, the AI must accept the following constraints:

1. **Do not rewrite what you do not understand.** Comprehension precedes action. If the purpose of a module is unclear, document the uncertainty rather than guessing.
2. **Make one change at a time.** Large-batch changes make debugging impossible. Each change must be atomic, reviewable, and reversible.
3. **Preserve working behaviour.** The goal is alignment, not reimagination. Do not change what something does — only how it is structured, named, or expressed.
4. **Flag before deleting.** Never delete code without first confirming it is unreachable or redundant. Mark it with a `// CANDIDATE FOR REMOVAL` comment and explain why.
5. **Ask when uncertain.** If there are two reasonable approaches, present them and ask. Do not choose silently.

---

## Phase 1: Comprehension Audit

**Goal:** Produce a complete written map of the codebase before touching anything.

### Tasks

- List every file and folder. For each module or file, write one sentence describing what it does.
- Identify the main entry points of the application (e.g. `index.js`, `main.py`, `App.tsx`).
- Trace the primary data flow from input to output. Describe it in plain English.
- List all external dependencies (libraries, APIs, services). Note which ones are actively used and which appear unused.
- Identify all environment variables or configuration values the application depends on.

### Output Required

Produce a file called `ARCHITECTURE.md` at the root of the project. It must contain:

```
## Overview
[2–3 sentence plain English description of what this application does]

## Entry Points
[List of files where execution begins]

## Data Flow
[Step-by-step description of how data moves through the system]

## Modules
[Table: Module name | File path | Responsibility | Dependencies]

## External Dependencies
[Table: Package name | Purpose | Status (active/unused/unknown)]

## Environment Variables
[Table: Variable name | Purpose | Required (yes/no)]

## Known Issues
[Anything that is unclear, broken, or suspicious — flag here rather than guess]
```

Do not proceed to Phase 2 until `ARCHITECTURE.md` has been reviewed and approved.

---

## Phase 2: Pattern Inventory

**Goal:** Identify every place where the same problem is solved in more than one way.

### Tasks

Search the codebase for the following and document each finding:

- **Error handling:** How are errors caught and surfaced? List every distinct pattern found.
- **Data fetching:** How does the app retrieve data (API calls, database queries, etc.)? List every pattern.
- **State management:** How is application state stored and updated? List every approach found.
- **Authentication / authorisation:** How is user identity checked? List every approach.
- **Formatting and display:** Are there multiple ways dates, currencies, or other values are formatted?
- **Naming conventions:** Are functions and variables named consistently? Note any deviations.
- **File and folder structure:** Does the folder organisation follow a consistent logic? Note exceptions.

### Output Required

Produce a file called `PATTERN_INVENTORY.md` containing:

```
## [Pattern Category]
- Pattern A: [description] — found in [file list]
- Pattern B: [description] — found in [file list]
- Recommended canonical pattern: [which one to standardise on, and why]
```

Repeat this block for every category. Do not make any changes yet. This phase is observation only.

---

## Phase 3: Architecture Decision Records (ADRs)

**Goal:** Establish a single official way to do each recurring thing, and document it so every future session starts from the same baseline.

### Tasks

For each pattern category identified in Phase 2 where multiple approaches exist:

1. Review all the implementations side by side.
2. Select the canonical approach — the one that is most complete, most readable, or already used in the most places.
3. Write an ADR documenting the decision.

### ADR Format

Create a folder called `/docs/decisions/`. Each ADR is a separate file named `ADR-001-error-handling.md`, `ADR-002-data-fetching.md`, etc.

```
# ADR-[number]: [Short title]

## Status
Accepted

## Context
[What is the recurring problem this decision addresses?]

## Decision
[What pattern have we chosen as the standard? Show a code example.]

## Consequences
[What does this mean for existing code? What must be refactored?]

## What this replaces
[List the non-standard patterns that will be removed during Phase 4.]
```

### Standing Instruction

**At the start of every future working session, the AI must read all ADRs before writing any code.** Any new code written must conform to the decisions recorded here. If a new pattern is introduced, a new ADR must be written before the code is merged.

---

## Phase 4: Consolidation

**Goal:** Eliminate duplicate and contradictory implementations, one module at a time.

### Rules

- Work module by module. Complete one before starting the next.
- For each non-standard implementation found in Phase 2, replace it with the canonical pattern defined in Phase 3.
- Do not change functionality — only the implementation pattern.
- After each consolidation, run the test suite (if one exists). If no tests exist, manually verify the affected feature still works before proceeding.

### Tasks Per Module

1. Identify all non-standard patterns in the module.
2. Replace each one with the canonical pattern from the relevant ADR.
3. Run tests or manually verify.
4. Update `ARCHITECTURE.md` if the module's responsibilities changed.

### Output Required

After completing each module, add an entry to a file called `CONSOLIDATION_LOG.md`:

```
## [Module name] — [Date]
- Patterns replaced: [list]
- ADRs applied: [list of ADR numbers]
- Verified: [how it was tested]
- Notes: [anything unusual encountered]
```

---

## Phase 5: Naming and Documentation

**Goal:** Make the codebase readable to a human who has never seen it before.

### Naming Rules

- Every function name must describe its **intent**, not its mechanics.
- Every variable name must be specific enough that its type and purpose are obvious without reading the surrounding code.
- Booleans must start with `is`, `has`, `can`, or `should`.
- Arrays and collections must be named in the plural.

### Documentation Rules

Every module file must have a header comment block:

```
/**
 * [Module name]
 *
 * Responsible for: [One sentence]
 * NOT responsible for: [One sentence]
 *
 * Key functions:
 *   - [functionName]: [one-line description]
 *
 * Dependencies: [list of internal modules this depends on]
 *
 * Notes: [Any non-obvious decisions, known limitations, or gotchas]
 */
```

Every function longer than 10 lines must have an inline comment explaining *why* it works the way it does.

---

## Phase 6: Characterisation Tests

**Goal:** Create a safety net so that future changes can be made without unknowingly breaking existing behaviour.

### Process

For each major function or module:

1. Identify representative inputs.
2. Run the function with those inputs and record the outputs.
3. Write a test asserting those exact outputs.
4. Label the test: `// CHARACTERISATION TEST — describes current behaviour, not intended behaviour`

### Output Required

- Test files in `/tests/characterisation/`
- A file called `TEST_COVERAGE.md` listing which modules have tests and which do not.

---

## Phase 7: Ongoing Discipline

### Rules for Every Future Session

1. Start every session by reading `ARCHITECTURE.md` and all ADRs.
2. Before writing a new function, check whether a similar one already exists.
3. Before introducing a new pattern, check whether an ADR already covers it. If not, write the ADR first.
4. After completing any feature or fix, run `/check` to verify consistency.
5. Never leave a session with undocumented decisions.

---

## Summary: Files This Process Produces

| File | Purpose |
|------|---------|
| `ARCHITECTURE.md` | Living map of the entire codebase |
| `PATTERN_INVENTORY.md` | Record of all discovered pattern inconsistencies |
| `/docs/decisions/ADR-*.md` | Official decisions on how each recurring problem is solved |
| `CONSOLIDATION_LOG.md` | Audit trail of consolidation work done |
| `/tests/characterisation/` | Safety net tests capturing current behaviour |
| `TEST_COVERAGE.md` | Record of which modules have tests |
```

---

### Step 2: Create the Project CLAUDE.md

Create a file called `CLAUDE.md` at the project root with the following content. If the file already exists, append the content rather than overwriting it:

```markdown
# Project Alignment Instructions

## Before doing anything in this project
1. Read `codebase_alignment_guide.md` in full
2. Read `ARCHITECTURE.md` if it exists
3. Read all files in `docs/decisions/` if they exist
4. State which phase we are currently in and what the next action is
5. Wait for confirmation before proceeding

## Current Phase
Phase 1: Comprehension Audit (update this line manually as phases are completed)

## Output Protocol
When completing any task:
1. Produce `REVIEW_BRIEF.md` summarising what changed, which ADRs were applied, and any decisions not covered by existing ADRs
2. Do not consider the task done until confirmed

## Role Awareness
You are acting as: BUILDER
Your output will be reviewed before any changes are accepted.
Use /review to trigger a review of your output.
Use /audit for a weekly drift check.
Use /check for an end-of-task consistency check.
```

---

### Step 3: Create the Folder Structure

Create the following folders if they do not already exist:

```
.claude/
.claude/commands/
.claude/rules/
docs/
docs/decisions/
tests/
tests/characterisation/
```

---

### Step 4: Create the /review Command

Create the file `.claude/commands/review.md` with the following content:

```markdown
You are now acting as a senior code reviewer. Your job is to find problems, not to be helpful to the person who wrote the code.

Read `REVIEW_BRIEF.md` and all files listed in it as changed.
Read all ADRs in `docs/decisions/`.
Read `ARCHITECTURE.md`.

For every changed file, report on:
1. Does this conform to the established patterns in the ADRs?
2. Are there any naming violations? (functions must express intent, booleans must start with is/has/can/should, arrays must be plural)
3. Is any logic duplicating something that already exists elsewhere in the codebase?
4. Are there any decisions made in the code that are not documented in an ADR or inline comment?
5. Does ARCHITECTURE.md accurately reflect what changed?

Return a structured report with PASS, WARN, or FAIL for each item with a one-line explanation.
Do not suggest fixes — only identify problems. Be thorough and critical.
```

---

### Step 5: Create the /audit Command

Create the file `.claude/commands/audit.md` with the following content:

```markdown
You are now acting as a codebase auditor. Your job is to detect drift — places where the actual code no longer matches the documented architecture and decisions.

Execute the following:
1. Read `ARCHITECTURE.md`
2. Read all files in `docs/decisions/`
3. Read the 10 most recently modified source files in the project
4. Report any discrepancies between what the documentation says and what the code actually does
5. Flag any ADRs that appear outdated based on what you see in the code
6. Flag any new patterns introduced without a corresponding ADR
7. Flag any modules whose responsibilities have changed since ARCHITECTURE.md was last updated

Produce a file called `AUDIT_REPORT_[today's date].md` in the project root with your findings.
Rate each finding as: CRITICAL (breaks alignment), WARN (minor drift), or INFO (note for awareness).
```

---

### Step 6: Create the /check Command

Create the file `.claude/commands/check.md` with the following content:

```markdown
Run the following consistency check on everything produced in this session and report results:

1. Does all new code follow the naming rules?
   - Function names express intent, not mechanics
   - Booleans start with is, has, can, or should
   - Arrays and collections are named in the plural
2. Does all new code use the canonical patterns from the ADRs in docs/decisions/?
3. Have any new dependencies been introduced? If yes, are they documented in ARCHITECTURE.md?
4. Have any new environment variables been introduced? If yes, are they documented?
5. Are there any functions longer than 10 lines without an explanatory comment explaining WHY (not what)?
6. Does CONSOLIDATION_LOG.md need updating?
7. Is REVIEW_BRIEF.md complete and ready for /review?

Output: PASS, WARN, or FAIL for each item with a one-line explanation.
If any item is FAIL, list the specific files and line numbers affected.
```

---

### Step 7: Create the ADR Enforcement Rule

Create the file `.claude/rules/adr-enforcement.md` with the following content:

```markdown
---
description: Apply whenever writing new code or modifying existing code in this project
---

## Before writing any code

1. Check `docs/decisions/` for an ADR covering the pattern you are about to use
2. If an ADR exists, follow it exactly — do not introduce a variation
3. If no ADR exists and you are introducing a new pattern, stop and write the ADR first before writing the code
4. Never introduce a second way to solve a problem that already has an ADR

## After writing any code

1. Confirm the code matches the relevant ADR
2. Record the ADR numbers applied in `REVIEW_BRIEF.md`
3. If you made a decision not covered by any ADR, document it as an inline comment in the code AND flag it in `REVIEW_BRIEF.md` for a new ADR to be written
```

---

### Step 8: Update .gitignore

Check if a `.gitignore` file exists. If it does, append the following lines. If it does not exist, create it with these lines:

```
# Claude Code personal files — do not commit
.claude/settings.local.json

# Claude Code auto memory — personal to each developer
~/.claude/projects/
```

Also verify that the following are NOT in `.gitignore` (remove them if they are, as these should be committed and shared):

```
CLAUDE.md
.claude/commands/
.claude/rules/
codebase_alignment_guide.md
```

---

### Step 9: Create a Blank REVIEW_BRIEF.md

Create a file called `REVIEW_BRIEF.md` at the project root with the following content:

```markdown
# Review Brief

## Session date
[To be filled by Builder at end of each session]

## What was changed
[List of files modified]

## ADRs applied
[List of ADR numbers followed]

## New decisions made (not yet in an ADR)
[Any choices made during this session that need a new ADR written]

## Ready for /review
[ ] Yes
```

---

### Step 10: Confirm Setup

After completing all steps above, print a confirmation checklist in this format:

```
Setup Complete. Files created:

[ ] codebase_alignment_guide.md         — project root
[ ] CLAUDE.md                           — project root
[ ] REVIEW_BRIEF.md                     — project root
[ ] .claude/commands/review.md          — /review command
[ ] .claude/commands/audit.md           — /audit command
[ ] .claude/commands/check.md           — /check command
[ ] .claude/rules/adr-enforcement.md    — pattern enforcement
[ ] .gitignore updated                  — personal files excluded

Folders created:
[ ] .claude/commands/
[ ] .claude/rules/
[ ] docs/decisions/
[ ] tests/characterisation/

Ready to begin Phase 1. Say "Begin Phase 1" to start the Comprehension Audit.
```

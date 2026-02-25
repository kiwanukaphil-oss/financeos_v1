# Codebase Alignment Guide for AI-Assisted Remediation

## Purpose

This document is a standing brief for an LLM working to remediate a vibe-coded codebase. It defines the structured process, the rules of engagement, and the outputs expected at each phase. The AI should follow this guide sequentially unless instructed otherwise, and should reference it at the start of every working session.

---

## Ground Rules

Before starting any work, the AI must accept the following constraints:

1. **Do not rewrite what you do not understand.** Comprehension precedes action. If the purpose of a module is unclear, document the uncertainty rather than guessing.
2. **Make one change at a time.** Large-batch changes make debugging impossible. Each change must be atomic, reviewable, and reversible.
3. **Preserve working behavior.** The goal is alignment, not reimagination. Do not change what something does — only how it is structured, named, or expressed.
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
- **Authentication / authorization:** How is user identity checked? List every approach.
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

- Every function name must describe its **intent**, not its mechanics. `processData()` is not acceptable. `reconcileMonthlyFxPositions()` is.
- Every variable name must be specific enough that its type and purpose are obvious without reading the surrounding code.
- Booleans must start with `is`, `has`, `can`, or `should` — e.g. `isAuthenticated`, `hasOpenPosition`.
- Arrays and collections must be named in the plural — e.g. `transactions`, `userAccounts`.

### Documentation Rules

Every module file must have a header comment block in the following format:

```
/**
 * [Module name]
 *
 * Responsible for: [One sentence — what this module owns]
 * NOT responsible for: [One sentence — what it explicitly delegates elsewhere]
 *
 * Key functions:
 *   - [functionName]: [one-line description]
 *
 * Dependencies: [list of internal modules this depends on]
 *
 * Notes: [Any non-obvious decisions, known limitations, or gotchas]
 */
```

Every function longer than 10 lines must have an inline comment explaining *why* it works the way it does — not just *what* it does. The code already shows what it does.

### Tasks

1. Go through every function and variable in the codebase. Rename anything that does not meet the naming rules above.
2. Add header comment blocks to every module file.
3. Add explanatory comments to every non-obvious function.
4. Update `ARCHITECTURE.md` to reflect any renames.

---

## Phase 6: Characterization Tests

**Goal:** Create a safety net so that future changes can be made without unknowingly breaking existing behaviour.

### What is a Characterization Test

A characterization test does not test what the code *should* do. It tests what the code *currently does*. It exists to detect unintended regressions — not to validate correctness. It is a snapshot of current behaviour.

### Process

For each major function or module:

1. Identify representative inputs — typical cases, edge cases, and boundary values.
2. Run the function with those inputs and record the outputs.
3. Write a test that asserts those exact outputs for those inputs.
4. Label the test clearly as a characterization test: `// CHARACTERIZATION TEST — describes current behaviour, not intended behaviour`

### Output Required

- A test file for each major module, placed in a `/tests/characterization/` folder.
- A file called `TEST_COVERAGE.md` listing which modules have characterization tests and which do not.

### Important Note

Characterization tests are a starting point, not an end state. As understanding of the codebase improves, these tests should be reviewed and replaced with intent-based tests that assert correct behaviour rather than current behaviour.

---

## Phase 7: Ongoing Discipline

**Goal:** Prevent the same problems from recurring.

### Rules for Every Future Working Session

The AI must follow these rules without exception:

1. **Start every session by reading `ARCHITECTURE.md` and all ADRs.** Do not write any code before doing this.
2. **Before writing a new function**, check whether a similar one already exists. If it does, extend it rather than creating a duplicate.
3. **Before introducing a new pattern**, check whether an ADR already covers it. If it does, follow the ADR. If it does not, write an ADR first.
4. **After completing any feature or fix**, do a consistency check: "Does what I just wrote match the patterns established in the ADRs and the rest of the codebase?"
5. **Never leave a session with undocumented decisions.** If a new approach was used, document it in an ADR or in an inline comment before closing.

### Consistency Check Prompt

At the end of every session, the AI should run the following self-check and report findings:

```
Consistency Check:
1. Does all new code follow the naming rules in Phase 5?
2. Does all new code use the canonical patterns defined in the ADRs?
3. Have any new dependencies been introduced? If so, have they been added to ARCHITECTURE.md?
4. Have any new environment variables been introduced? If so, documented?
5. Are there any new functions longer than 10 lines without explanatory comments?
6. Does the CONSOLIDATION_LOG need updating?
```

---

## Summary: Files This Process Produces

| File | Purpose |
|------|---------|
| `ARCHITECTURE.md` | Living map of the entire codebase |
| `PATTERN_INVENTORY.md` | Record of all discovered pattern inconsistencies |
| `/docs/decisions/ADR-*.md` | Official decisions on how each recurring problem is solved |
| `CONSOLIDATION_LOG.md` | Audit trail of consolidation work done |
| `/tests/characterization/` | Safety net tests capturing current behaviour |
| `TEST_COVERAGE.md` | Record of which modules have tests |

---

## How to Use This Document

Give this document to your LLM at the start of every working session with the following prompt:

> "Here is our codebase alignment guide. Before doing anything else, read it fully. Then read ARCHITECTURE.md and all ADRs in /docs/decisions/. Once you have done that, tell me what phase we are currently in and what the next action is. Wait for my confirmation before proceeding."

This ensures every session starts from a shared, consistent understanding of where the work stands.

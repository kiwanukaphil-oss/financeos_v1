# Claude Code Instructions — FinanceOS

## Session Startup

1. Read `ARCHITECTURE.md` in full.
2. Read all ADR files in `/docs/decisions/`.
3. Read `TEST_COVERAGE.md` to know what has characterization tests.
4. Only then begin work.

## Rules (Follow Without Exception)

### Before Writing Code

- **Check for duplicates.** Before writing a new function, search for an existing one that does the same thing. Extend it rather than creating a duplicate.
- **Follow the ADRs.** Before introducing a pattern, check whether an ADR covers it. If it does, follow the ADR. If it does not, write a new ADR first, then follow it.
- **Use the canonical imports:**
  - Prisma: `import prisma from '../config/database'` (ADR-002)
  - Logging: `import { loggers } from '../utils/logger'` — use the appropriate child logger (ADR-004)
  - Error handling: Wrap async handlers with `asyncHandler`, throw `AppError` from services (ADR-001)
  - Validation: Use Zod schemas via `validateBody`/`validateQuery`/`validateParams` middleware (ADR-001)
  - Responses: Use `{ success: true, ...data }` envelope or `sendSuccess`/`sendPaginated` helpers (ADR-005)

### While Writing Code

- **Naming:** Files use camelCase for modules, PascalCase for classes/services. Booleans start with `is`/`has`/`can`/`should`. Arrays are plural. (ADR-010)
- **Header comments:** Every new module file must have the standard header block (module name, responsible for, not responsible for, key functions, dependencies, notes).
- **Inline comments:** Every function longer than 10 lines must have a comment explaining *why* it works the way it does.
- **No console.log.** Use Pino loggers exclusively (`loggers.route`, `loggers.service`, `loggers.payroll`, `loggers.gl`, `loggers.consolidation`, etc.).
- **No inline `new PrismaClient()`.** Always use the shared singleton from `config/database`.

### After Completing Work

Run the consistency check and report findings:

```
Consistency Check:
1. Does all new code follow the naming rules (ADR-010)?
2. Does all new code use the canonical patterns from the ADRs?
3. Have any new dependencies been introduced? If so, added to ARCHITECTURE.md?
4. Have any new environment variables been introduced? If so, documented?
5. Are there any new functions longer than 10 lines without explanatory comments?
6. Does the CONSOLIDATION_LOG need updating?
7. Should any new characterization tests be written for new pure functions?
```

### Documentation

- **Never leave a session with undocumented decisions.** If a new approach was used, document it in an ADR or inline comment.
- **Update ARCHITECTURE.md** if modules, entry points, dependencies, or env vars changed.
- **Update CONSOLIDATION_LOG.md** if consolidation/alignment work was done.

## Key Files

| File | Purpose |
|------|---------|
| `ARCHITECTURE.md` | Living map of the entire codebase |
| `PATTERN_INVENTORY.md` | Record of all discovered pattern inconsistencies |
| `docs/decisions/ADR-*.md` | Official decisions on how each recurring problem is solved |
| `CONSOLIDATION_LOG.md` | Audit trail of consolidation work done |
| `TEST_COVERAGE.md` | Record of which modules have characterization tests |
| `packages/backend/tests/characterization/` | Safety net tests capturing current behaviour |
| `codebase_alignment_guide.md` | The 7-phase remediation process (reference only — all phases complete) |

## Test Commands

```bash
cd packages/backend
npm run test          # Single run (vitest run)
npm run test:watch    # Watch mode (vitest)
npx tsc --noEmit      # Type-check without emitting
```

## Slash Commands

| Command | Purpose |
|---------|---------|
| `/review` | Senior code review against ADRs and naming rules |
| `/audit` | Detect drift between code and documentation |
| `/check` | End-of-task consistency check |

## Output Protocol

After completing any task, update `REVIEW_BRIEF.md` with:
- Files changed
- ADR numbers applied
- Any decisions not covered by existing ADRs

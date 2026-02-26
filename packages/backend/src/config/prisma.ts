/**
 * Prisma Re-export Shim (CANDIDATE FOR REMOVAL)
 *
 * Responsible for: Backwards-compatible re-export of the Prisma singleton.
 * NOT responsible for: Anything — all logic lives in config/database.ts.
 *
 * Dependencies: config/database
 *
 * Notes: Exists only so stale imports still resolve. Delete once all imports
 *        point to config/database (ADR-002).
 */
export { default } from './database';

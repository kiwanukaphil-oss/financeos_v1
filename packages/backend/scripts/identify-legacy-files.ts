/**
 * Legacy File Identification Script
 *
 * This script identifies legacy/unused files in the FinanceOS codebase
 * that can be safely removed.
 *
 * Run with: npx ts-node scripts/identify-legacy-files.ts
 *
 * Actions:
 *   --dry-run (default): Show what would be deleted
 *   --delete: Actually delete the legacy files
 */

import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.resolve(__dirname, '../../..');

interface LegacyFile {
  path: string;
  reason: string;
  category: 'backend-service' | 'backend-route' | 'frontend-component' | 'backend-modular-routes';
  safeToDelete: boolean;
}

const LEGACY_FILES: LegacyFile[] = [
  // ============================================================================
  // BACKEND - Legacy Services (replaced by gl-processor)
  // ============================================================================
  {
    path: 'packages/backend/src/services/classificationEngine.ts',
    reason: 'Legacy GL classification - only used by legacy upload.ts route. Replaced by gl-processor.',
    category: 'backend-service',
    safeToDelete: true,
  },
  {
    path: 'packages/backend/src/services/fileProcessor.ts',
    reason: 'Legacy file processor - only used by legacy upload.ts route. Replaced by gl-processor/GLFileProcessor.ts.',
    category: 'backend-service',
    safeToDelete: true,
  },

  // ============================================================================
  // BACKEND - Legacy Routes
  // ============================================================================
  {
    path: 'packages/backend/src/routes/upload.ts',
    reason: 'Legacy upload route (/api/upload) - replaced by glUploadRoutes.ts (/api/gl-upload). Frontend only uses /api/gl-upload.',
    category: 'backend-route',
    safeToDelete: true,
  },

  // ============================================================================
  // BACKEND - Unused Modular Payroll Routes (started but never completed)
  // ============================================================================
  {
    path: 'packages/backend/src/routes/payroll/index.ts',
    reason: 'Unused modular payroll routes - app.ts uses payrollRoutes.ts directly, not this modular version.',
    category: 'backend-modular-routes',
    safeToDelete: true,
  },
  {
    path: 'packages/backend/src/routes/payroll/employeeRoutes.ts',
    reason: 'Part of unused modular payroll routes.',
    category: 'backend-modular-routes',
    safeToDelete: true,
  },
  {
    path: 'packages/backend/src/routes/payroll/payrollRecordRoutes.ts',
    reason: 'Part of unused modular payroll routes.',
    category: 'backend-modular-routes',
    safeToDelete: true,
  },
  {
    path: 'packages/backend/src/routes/payroll/reconciliationRoutes.ts',
    reason: 'Part of unused modular payroll routes.',
    category: 'backend-modular-routes',
    safeToDelete: true,
  },
  {
    path: 'packages/backend/src/routes/payroll/taxCalculationRoutes.ts',
    reason: 'Part of unused modular payroll routes.',
    category: 'backend-modular-routes',
    safeToDelete: true,
  },
  {
    path: 'packages/backend/src/routes/payroll/salaryAdvanceRoutes.ts',
    reason: 'Part of unused modular payroll routes.',
    category: 'backend-modular-routes',
    safeToDelete: true,
  },
  {
    path: 'packages/backend/src/routes/payroll/bankFileRoutes.ts',
    reason: 'Part of unused modular payroll routes.',
    category: 'backend-modular-routes',
    safeToDelete: true,
  },
  {
    path: 'packages/backend/src/routes/payroll/personalSavingsRoutes.ts',
    reason: 'Part of unused modular payroll routes.',
    category: 'backend-modular-routes',
    safeToDelete: true,
  },
  {
    path: 'packages/backend/src/routes/payroll/payrollReportRoutes.ts',
    reason: 'Part of unused modular payroll routes.',
    category: 'backend-modular-routes',
    safeToDelete: true,
  },

  // ============================================================================
  // FRONTEND - Legacy Components (replaced by newer versions)
  // ============================================================================
  {
    path: 'packages/frontend/src/components/AccountLedger.tsx',
    reason: 'Legacy AccountLedger - not imported anywhere. Replaced by gl/tabs/AccountLedgerTab.tsx.',
    category: 'frontend-component',
    safeToDelete: true,
  },
  {
    path: 'packages/frontend/src/components/Reports.tsx',
    reason: 'Legacy Reports component - not imported anywhere. Functionality in ReportsDashboard.tsx.',
    category: 'frontend-component',
    safeToDelete: true,
  },
  {
    path: 'packages/frontend/src/components/GLViewer.tsx',
    reason: 'Legacy GLViewer - still used by ReportsDashboard but may be superseded by gl/tabs components.',
    category: 'frontend-component',
    safeToDelete: false, // User mentioned as legacy but still referenced
  },
];

async function main() {
  const args = process.argv.slice(2);
  const shouldDelete = args.includes('--delete');

  console.log('='.repeat(80));
  console.log('Legacy File Identification Report');
  console.log('='.repeat(80));
  console.log(`\nRoot directory: ${ROOT}`);
  console.log(`Mode: ${shouldDelete ? 'DELETE' : 'DRY RUN'}\n`);

  // Group by category
  const byCategory = LEGACY_FILES.reduce((acc, file) => {
    if (!acc[file.category]) acc[file.category] = [];
    acc[file.category].push(file);
    return acc;
  }, {} as Record<string, LegacyFile[]>);

  let totalFiles = 0;
  let existingFiles = 0;
  let deletedFiles = 0;
  const errors: string[] = [];

  for (const [category, files] of Object.entries(byCategory)) {
    console.log(`\n${'─'.repeat(80)}`);
    console.log(`📁 ${category.toUpperCase().replace(/-/g, ' ')}`);
    console.log('─'.repeat(80));

    for (const file of files) {
      totalFiles++;
      const fullPath = path.join(ROOT, file.path);
      const exists = fs.existsSync(fullPath);

      if (exists) {
        existingFiles++;
        const status = file.safeToDelete ? '🗑️  SAFE TO DELETE' : '⚠️  REVIEW NEEDED';
        console.log(`\n${status}: ${file.path}`);
        console.log(`   Reason: ${file.reason}`);

        if (shouldDelete && file.safeToDelete) {
          try {
            fs.unlinkSync(fullPath);
            deletedFiles++;
            console.log(`   ✅ DELETED`);
          } catch (err) {
            errors.push(`Failed to delete ${file.path}: ${err}`);
            console.log(`   ❌ DELETE FAILED`);
          }
        }
      } else {
        console.log(`\n✓ Already removed: ${file.path}`);
      }
    }
  }

  // Summary
  console.log(`\n${'='.repeat(80)}`);
  console.log('SUMMARY');
  console.log('='.repeat(80));
  console.log(`Total legacy files identified: ${totalFiles}`);
  console.log(`Files still existing: ${existingFiles}`);

  if (shouldDelete) {
    console.log(`Files deleted: ${deletedFiles}`);
    if (errors.length > 0) {
      console.log(`\n❌ Errors encountered:`);
      errors.forEach(e => console.log(`   ${e}`));
    }
  } else {
    const safeToDelete = LEGACY_FILES.filter(f => f.safeToDelete && fs.existsSync(path.join(ROOT, f.path))).length;
    console.log(`Files safe to delete: ${safeToDelete}`);
    console.log(`\n📝 This is a DRY RUN. No files were deleted.`);
    console.log(`   Run with --delete to remove legacy files.`);
  }

  // Additional cleanup recommendations
  console.log(`\n${'='.repeat(80)}`);
  console.log('ADDITIONAL CLEANUP REQUIRED');
  console.log('='.repeat(80));
  console.log(`
After deleting legacy files, you should also:

1. Remove the legacy route from app.ts:
   - Remove: import uploadRoutes from "./routes/upload";
   - Remove: app.use("/api/upload", devAuthBypass, uploadRoutes);

2. Delete the payroll modular routes folder:
   - packages/backend/src/routes/payroll/ (entire folder)

3. Consider reviewing GLViewer.tsx usage in ReportsDashboard.tsx
   - It may be replaceable with gl/tabs components
`);

  console.log('='.repeat(80));
}

main().catch(console.error);

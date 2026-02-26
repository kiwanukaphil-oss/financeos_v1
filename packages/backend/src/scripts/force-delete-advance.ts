// scripts/force-delete-advance.ts
/**
 * Force delete a salary advance (bypasses repayment checks)
 * WARNING: Use with caution - this permanently deletes the advance
 */

import prisma from '../config/database';

async function forceDeleteAdvance(advanceId: string) {
  const advance = await prisma.salaryAdvance.findUnique({
    where: { id: advanceId },
    include: {
      employee: true,
    },
  });

  if (!advance) {
    console.error(`Advance ${advanceId} not found`);
    return;
  }

  console.log('\n=== Advance to Delete ===');
  console.log(`Employee: ${advance.employee.firstName} ${advance.employee.lastName}`);
  console.log(`Advance Amount: ${advance.advanceAmount}`);
  console.log(`Amount Repaid: ${advance.amountRepaid}`);
  console.log(`Balance Remaining: ${advance.balanceRemaining}`);
  console.log(`Status: ${advance.status}`);

  // Check for payroll records with this advance
  const payrollWithAdvance = await prisma.payrollRecord.findMany({
    where: {
      employeeId: advance.employeeId,
      advanceRepayment: { gt: 0 },
      period: {
        gte: advance.startRepaymentDate.toISOString().substring(0, 7),
      },
    },
  });

  if (payrollWithAdvance.length > 0) {
    console.log('\n⚠️  WARNING: Payroll records exist with this advance deduction!');
    console.log(`   Found ${payrollWithAdvance.length} payroll record(s):`);
    payrollWithAdvance.forEach((pr) => {
      console.log(`   - Period: ${pr.period}, Status: ${pr.status}, Deduction: ${pr.advanceRepayment}`);
    });
    console.log('   Deleting this advance may cause data integrity issues.');
    console.log('   Consider deleting those payroll records first.');
  }

  if (Number(advance.amountRepaid) > 0) {
    console.log('\n⚠️  WARNING: This advance has started repayment!');
    console.log(`   Amount repaid: ${advance.amountRepaid}`);
    console.log('   Deleting this may cause accounting discrepancies.');
  }

  // Force delete
  await prisma.salaryAdvance.delete({
    where: { id: advanceId },
  });

  console.log('\n✅ Advance deleted successfully (FORCED)');
}

// Run the script
const advanceId = process.argv[2];

if (!advanceId) {
  console.error('Usage: npx ts-node src/scripts/force-delete-advance.ts <advanceId>');
  process.exit(1);
}

forceDeleteAdvance(advanceId)
  .then(() => {
    console.log('\nDeletion completed');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Deletion failed:', error);
    process.exit(1);
  });

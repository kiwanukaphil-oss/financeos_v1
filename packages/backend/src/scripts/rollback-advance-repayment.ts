// scripts/rollback-advance-repayment.ts
/**
 * Rollback advance repayment to allow deletion
 * Use this for advances that were locked by old payroll draft system
 */

import prisma from '../config/database';

async function rollbackAdvanceRepayment(advanceId: string) {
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

  console.log('\n=== Current Advance State ===');
  console.log(`Employee: ${advance.employee.firstName} ${advance.employee.lastName}`);
  console.log(`Advance Amount: ${advance.advanceAmount}`);
  console.log(`Amount Repaid: ${advance.amountRepaid}`);
  console.log(`Balance Remaining: ${advance.balanceRemaining}`);
  console.log(`Status: ${advance.status}`);

  // Rollback the repayment
  const updated = await prisma.salaryAdvance.update({
    where: { id: advanceId },
    data: {
      amountRepaid: 0,
      balanceRemaining: advance.advanceAmount,
      status: 'active',
      completionDate: null,
    },
  });

  console.log('\n=== After Rollback ===');
  console.log(`Amount Repaid: ${updated.amountRepaid}`);
  console.log(`Balance Remaining: ${updated.balanceRemaining}`);
  console.log(`Status: ${updated.status}`);
  console.log('\nAdvance can now be edited or deleted.');
}

// Run the script
const advanceId = process.argv[2];

if (!advanceId) {
  console.error('Usage: npx ts-node src/scripts/rollback-advance-repayment.ts <advanceId>');
  process.exit(1);
}

rollbackAdvanceRepayment(advanceId)
  .then(() => {
    console.log('\nRollback completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Rollback failed:', error);
    process.exit(1);
  });

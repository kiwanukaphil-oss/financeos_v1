// scripts/list-advances.ts
/**
 * List all salary advances with their IDs and status
 */

import prisma from '../config/database';

async function listAdvances() {
  const advances = await prisma.salaryAdvance.findMany({
    include: {
      employee: {
        select: {
          employeeId: true,
          firstName: true,
          lastName: true,
          company: {
            select: {
              name: true,
            },
          },
        },
      },
    },
    orderBy: {
      advanceDate: 'desc',
    },
  });

  console.log(`\n=== Found ${advances.length} Salary Advances ===\n`);

  advances.forEach((advance, index) => {
    console.log(`[${index + 1}]`);
    console.log(`  ID: ${advance.id}`);
    console.log(`  Company: ${advance.employee.company.name}`);
    console.log(`  Employee: ${advance.employee.firstName} ${advance.employee.lastName} (${advance.employee.employeeId})`);
    console.log(`  Amount: ${advance.advanceAmount}`);
    console.log(`  Repaid: ${advance.amountRepaid}`);
    console.log(`  Balance: ${advance.balanceRemaining}`);
    console.log(`  Status: ${advance.status}`);
    console.log(`  Advance Date: ${advance.advanceDate.toISOString().split('T')[0]}`);
    console.log(`  Can Delete: ${Number(advance.amountRepaid) === 0 ? 'YES' : 'NO (locked)'}`);
    console.log('');
  });

  // Show locked advances specifically
  const lockedAdvances = advances.filter((a) => Number(a.amountRepaid) > 0);
  if (lockedAdvances.length > 0) {
    console.log(`\n=== ${lockedAdvances.length} Locked Advances (amountRepaid > 0) ===\n`);
    lockedAdvances.forEach((advance) => {
      console.log(`  ${advance.id}`);
      console.log(`    → ${advance.employee.firstName} ${advance.employee.lastName}`);
      console.log(`    → Repaid: ${advance.amountRepaid} / ${advance.advanceAmount}`);
      console.log('');
    });
  }
}

listAdvances()
  .then(() => {
    console.log('Done');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Error:', error);
    process.exit(1);
  });

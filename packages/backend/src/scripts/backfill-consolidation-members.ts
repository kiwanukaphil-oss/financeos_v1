// Backfill script to add existing subsidiaries to consolidation_group_members table
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function backfillConsolidationMembers() {
  try {
    console.log("🔍 Finding existing company relationships...");

    // Get all active consolidation groups
    const consolidationGroups = await prisma.consolidationGroup.findMany({
      where: { isActive: true },
      include: {
        parentCompany: {
          select: { name: true },
        },
      },
    });

    console.log(`✅ Found ${consolidationGroups.length} active consolidation groups`);

    let totalAdded = 0;
    let totalSkipped = 0;

    for (const group of consolidationGroups) {
      console.log(`\n📊 Processing group: ${group.groupName} (Parent: ${group.parentCompany.name})`);

      // Find all subsidiaries of the parent company
      const subsidiaries = await prisma.companyRelationship.findMany({
        where: {
          parentCompanyId: group.parentCompanyId,
          disposalDate: null,
          relationshipStatus: "active",
        },
        include: {
          subsidiaryCompany: {
            select: { name: true },
          },
        },
      });

      console.log(`   Found ${subsidiaries.length} subsidiaries`);

      for (const subsidiary of subsidiaries) {
        // Check if already exists in consolidation_group_members
        const existingMember = await prisma.consolidationGroupMember.findFirst({
          where: {
            consolidationGroupId: group.id,
            companyId: subsidiary.subsidiaryCompanyId,
          },
        });

        if (existingMember) {
          console.log(`   ⚠️  ${subsidiary.subsidiaryCompany.name} already in group - skipping`);
          totalSkipped++;
        } else {
          // Add to consolidation_group_members
          await prisma.consolidationGroupMember.create({
            data: {
              consolidationGroupId: group.id,
              companyId: subsidiary.subsidiaryCompanyId,
              consolidationPercentage: subsidiary.ownershipPercentage,
              memberStatus: "active",
              inclusionDate: subsidiary.acquisitionDate,
            },
          });
          console.log(`   ✅ Added ${subsidiary.subsidiaryCompany.name} to group (${subsidiary.ownershipPercentage}%)`);
          totalAdded++;
        }
      }
    }

    console.log(`\n\n✅ Backfill complete!`);
    console.log(`   Added: ${totalAdded} members`);
    console.log(`   Skipped: ${totalSkipped} members (already existed)`);

    // Show final results
    console.log(`\n📋 Final consolidation group membership:`);
    for (const group of consolidationGroups) {
      const members = await prisma.consolidationGroupMember.findMany({
        where: {
          consolidationGroupId: group.id,
          memberStatus: "active",
        },
        include: {
          company: {
            select: { name: true },
          },
        },
      });

      console.log(`\n   ${group.groupName}:`);
      if (members.length === 0) {
        console.log(`      (no members)`);
      } else {
        for (const member of members) {
          console.log(`      - ${member.company.name} (${member.consolidationPercentage}%)`);
        }
      }
    }
  } catch (error) {
    console.error("❌ Error during backfill:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Run the script
backfillConsolidationMembers()
  .then(() => {
    console.log("\n✅ Script completed successfully");
    process.exit(0);
  })
  .catch((error) => {
    console.error("\n❌ Script failed:", error);
    process.exit(1);
  });

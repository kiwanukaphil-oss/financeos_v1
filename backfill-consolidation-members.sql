-- Backfill consolidation_group_members from existing company_relationships
-- This script finds all subsidiaries in company_relationships where the parent is in a consolidation group
-- and creates corresponding consolidation_group_member entries

INSERT INTO consolidation_group_members (
  id,
  "consolidationGroupId",
  "companyId",
  "consolidationPercentage",
  "memberStatus",
  "inclusionDate",
  "createdAt",
  "updatedAt"
)
SELECT
  gen_random_uuid() as id,
  cg.id as "consolidationGroupId",
  cr."subsidiaryCompanyId" as "companyId",
  cr."ownershipPercentage" as "consolidationPercentage",
  'active' as "memberStatus",
  cr."acquisitionDate" as "inclusionDate",
  NOW() as "createdAt",
  NOW() as "updatedAt"
FROM company_relationships cr
INNER JOIN consolidation_groups cg ON cg."parentCompanyId" = cr."parentCompanyId" AND cg."isActive" = true
WHERE cr."disposalDate" IS NULL
  AND cr."relationshipStatus" = 'active'
  AND NOT EXISTS (
    -- Don't insert if already exists
    SELECT 1 FROM consolidation_group_members cgm
    WHERE cgm."consolidationGroupId" = cg.id
      AND cgm."companyId" = cr."subsidiaryCompanyId"
  );

-- Show results
SELECT
  cg."groupName",
  c."name" as "subsidiaryName",
  cgm."consolidationPercentage"
FROM consolidation_group_members cgm
INNER JOIN consolidation_groups cg ON cgm."consolidationGroupId" = cg.id
INNER JOIN companies c ON cgm."companyId" = c.id
ORDER BY cg."groupName", c."name";

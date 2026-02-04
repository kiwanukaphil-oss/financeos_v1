-- Drop template-based financial statement tables and enums
-- These are being replaced with dimensional reporting (tag-based aggregation)

-- Drop tables in order (foreign keys first)
DROP TABLE IF EXISTS "fs_cash_flow_mappings" CASCADE;
DROP TABLE IF EXISTS "fs_account_mappings" CASCADE;
DROP TABLE IF EXISTS "fs_line_items" CASCADE;
DROP TABLE IF EXISTS "fs_template_sections" CASCADE;
DROP TABLE IF EXISTS "fs_templates" CASCADE;

-- Drop enums
DROP TYPE IF EXISTS "FSTemplateType";
DROP TYPE IF EXISTS "FSLineItemType";
DROP TYPE IF EXISTS "FSTemplateScope";

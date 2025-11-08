-- Insert default GL upload template
-- This is required for the GL upload system to function

INSERT INTO "gl_upload_templates" (
    "id",
    "templateName",
    "templateVersion",
    "requiredColumns",
    "optionalColumns",
    "validationRules",
    "isActive",
    "isCurrentVersion",
    "createdAt",
    "updatedAt"
) VALUES (
    'default_gl_template_v1',
    'FinanceOS_GL_Template',
    '1.0',
    -- Required columns
    '[
        {"name": "Date", "type": "date", "required": true},
        {"name": "Account Code", "type": "string", "required": true},
        {"name": "Account Name", "type": "string", "required": true},
        {"name": "Description", "type": "string", "required": true},
        {"name": "Debit Amount", "type": "number", "required": false},
        {"name": "Credit Amount", "type": "number", "required": false},
        {"name": "Reference", "type": "string", "required": true}
    ]'::jsonb,
    -- Optional columns
    '[
        {"name": "Department (Optional)", "type": "string", "required": false},
        {"name": "Project Code (Optional)", "type": "string", "required": false},
        {"name": "Notes (Optional)", "type": "string", "required": false},
        {"name": "Expense Function (Optional)", "type": "string", "required": false},
        {"name": "Revenue Type (Optional)", "type": "string", "required": false},
        {"name": "Business Segment (Optional)", "type": "string", "required": false},
        {"name": "Cost Center (Optional)", "type": "string", "required": false}
    ]'::jsonb,
    -- Validation rules
    '{
        "date_validation": {
            "allow_future_dates": false,
            "max_days_in_past": 1825,
            "enforce_fiscal_year": true
        },
        "amount_validation": {
            "max_amount": 999999999.99,
            "min_amount": 0.01,
            "no_negative_debits": false,
            "no_negative_credits": false
        },
        "reference_validation": {
            "require_uniqueness": true,
            "min_length": 1,
            "max_length": 100
        },
        "trial_balance": {
            "enforce_balance": true,
            "tolerance": 0.01
        }
    }'::jsonb,
    true,
    true,
    NOW(),
    NOW()
) ON CONFLICT (id) DO NOTHING;

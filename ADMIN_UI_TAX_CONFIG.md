# Tax Configuration Admin UI - Implementation Guide

## Overview

This guide outlines how to build an admin UI for managing tax configurations in FinanceOS.

---

## Backend API Endpoints (To Implement)

### 1. Tax Configurations

**File:** `packages/backend/src/routes/taxConfigRoutes.ts`

```typescript
import { Router } from 'express';
import { TaxConfigurationService } from '../services/payroll/TaxConfigurationService';
import prisma from '../config/prisma';

const router = Router();

// GET /api/admin/tax-configurations
// List all tax configurations with filters
router.get('/', async (req, res) => {
  try {
    const { jurisdiction, taxType, isActive } = req.query;

    const configs = await prisma.taxConfiguration.findMany({
      where: {
        ...(jurisdiction && { jurisdiction: jurisdiction as string }),
        ...(taxType && { taxType: taxType as string }),
        ...(isActive !== undefined && { isActive: isActive === 'true' }),
      },
      orderBy: [
        { jurisdiction: 'asc' },
        { effectiveFrom: 'desc' },
      ],
    });

    res.json({ data: configs });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch tax configurations' });
  }
});

// GET /api/admin/tax-configurations/:id
// Get single configuration
router.get('/:id', async (req, res) => {
  try {
    const config = await prisma.taxConfiguration.findUnique({
      where: { id: req.params.id },
    });

    if (!config) {
      return res.status(404).json({ error: 'Configuration not found' });
    }

    res.json({ data: config });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch configuration' });
  }
});

// POST /api/admin/tax-configurations
// Create new configuration
router.post('/', async (req, res) => {
  try {
    const {
      jurisdiction,
      taxType,
      configName,
      description,
      effectiveFrom,
      effectiveTo,
      taxBrackets,
      calculationMethod,
      currency,
      regulatoryReference,
    } = req.body;

    // Validate tax brackets structure
    if (!Array.isArray(taxBrackets) || taxBrackets.length === 0) {
      return res.status(400).json({ error: 'Invalid tax brackets' });
    }

    const config = await TaxConfigurationService.upsertTaxConfiguration({
      jurisdiction,
      taxType,
      configName,
      description,
      effectiveFrom: new Date(effectiveFrom),
      effectiveTo: effectiveTo ? new Date(effectiveTo) : null,
      taxBrackets,
      calculationMethod,
      currency,
      regulatoryReference,
      createdBy: req.user?.email || 'admin', // Assuming auth middleware
    });

    res.status(201).json({ data: config });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create configuration' });
  }
});

// PUT /api/admin/tax-configurations/:id
// Update configuration (creates new version)
router.put('/:id', async (req, res) => {
  try {
    const { effectiveTo } = req.body;

    // Mark old configuration as expired
    await prisma.taxConfiguration.update({
      where: { id: req.params.id },
      data: {
        effectiveTo: effectiveTo ? new Date(effectiveTo) : new Date(),
        isActive: false,
        updatedBy: req.user?.email || 'admin',
      },
    });

    // Create new version with updated data
    const newConfig = await TaxConfigurationService.upsertTaxConfiguration({
      ...req.body,
      effectiveFrom: new Date(req.body.effectiveFrom),
      createdBy: req.user?.email || 'admin',
    });

    res.json({ data: newConfig });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update configuration' });
  }
});

// DELETE /api/admin/tax-configurations/:id
// Soft delete (set isActive = false)
router.delete('/:id', async (req, res) => {
  try {
    await prisma.taxConfiguration.update({
      where: { id: req.params.id },
      data: {
        isActive: false,
        updatedBy: req.user?.email || 'admin',
      },
    });

    res.json({ message: 'Configuration deactivated successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete configuration' });
  }
});

export default router;
```

### 2. Social Security Configurations

**File:** `packages/backend/src/routes/socialSecurityConfigRoutes.ts`

```typescript
import { Router } from 'express';
import prisma from '../config/prisma';

const router = Router();

// GET /api/admin/social-security-configurations
router.get('/', async (req, res) => {
  try {
    const { jurisdiction, schemeName } = req.query;

    const configs = await prisma.socialSecurityConfiguration.findMany({
      where: {
        ...(jurisdiction && { jurisdiction: jurisdiction as string }),
        ...(schemeName && { schemeName: schemeName as string }),
      },
      orderBy: [
        { jurisdiction: 'asc' },
        { schemeName: 'asc' },
        { effectiveFrom: 'desc' },
      ],
    });

    res.json({ data: configs });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch configurations' });
  }
});

// POST /api/admin/social-security-configurations
router.post('/', async (req, res) => {
  try {
    const config = await prisma.socialSecurityConfiguration.create({
      data: {
        ...req.body,
        effectiveFrom: new Date(req.body.effectiveFrom),
        effectiveTo: req.body.effectiveTo ? new Date(req.body.effectiveTo) : null,
        createdBy: req.user?.email || 'admin',
      },
    });

    res.status(201).json({ data: config });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create configuration' });
  }
});

// Similar PUT and DELETE endpoints...

export default router;
```

### 3. Register Routes

**File:** `packages/backend/src/index.ts`

```typescript
import taxConfigRoutes from './routes/taxConfigRoutes';
import socialSecurityConfigRoutes from './routes/socialSecurityConfigRoutes';

// Add to your Express app
app.use('/api/admin/tax-configurations', taxConfigRoutes);
app.use('/api/admin/social-security-configurations', socialSecurityConfigRoutes);
```

---

## Frontend Admin UI (React Example)

### 1. Tax Configuration List Page

**File:** `packages/frontend/src/pages/admin/TaxConfigurations.tsx`

```typescript
import React, { useState, useEffect } from 'react';
import { Table, Button, Select, Tag } from 'antd'; // Using Ant Design
import { PlusOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';

interface TaxConfig {
  id: string;
  jurisdiction: string;
  taxType: string;
  configName: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
}

export default function TaxConfigurationsPage() {
  const [configs, setConfigs] = useState<TaxConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [jurisdiction, setJurisdiction] = useState<string>('all');

  useEffect(() => {
    fetchConfigs();
  }, [jurisdiction]);

  const fetchConfigs = async () => {
    setLoading(true);
    const params = jurisdiction !== 'all' ? `?jurisdiction=${jurisdiction}` : '';
    const response = await fetch(`/api/admin/tax-configurations${params}`);
    const data = await response.json();
    setConfigs(data.data);
    setLoading(false);
  };

  const columns = [
    {
      title: 'Jurisdiction',
      dataIndex: 'jurisdiction',
      key: 'jurisdiction',
      render: (text: string) => <Tag color="blue">{text}</Tag>,
    },
    {
      title: 'Configuration',
      dataIndex: 'configName',
      key: 'configName',
    },
    {
      title: 'Type',
      dataIndex: 'taxType',
      key: 'taxType',
    },
    {
      title: 'Effective From',
      dataIndex: 'effectiveFrom',
      key: 'effectiveFrom',
      render: (date: string) => new Date(date).toLocaleDateString(),
    },
    {
      title: 'Effective To',
      dataIndex: 'effectiveTo',
      key: 'effectiveTo',
      render: (date: string | null) =>
        date ? new Date(date).toLocaleDateString() : <Tag color="green">Active</Tag>,
    },
    {
      title: 'Status',
      dataIndex: 'isActive',
      key: 'isActive',
      render: (isActive: boolean) => (
        <Tag color={isActive ? 'green' : 'red'}>{isActive ? 'Active' : 'Inactive'}</Tag>
      ),
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (record: TaxConfig) => (
        <div className="space-x-2">
          <Link to={`/admin/tax-configurations/${record.id}`}>
            <Button type="link">View</Button>
          </Link>
          <Link to={`/admin/tax-configurations/${record.id}/edit`}>
            <Button type="link">Edit</Button>
          </Link>
        </div>
      ),
    },
  ];

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Tax Configurations</h1>
        <Link to="/admin/tax-configurations/new">
          <Button type="primary" icon={<PlusOutlined />}>
            New Configuration
          </Button>
        </Link>
      </div>

      <div className="mb-4">
        <Select
          value={jurisdiction}
          onChange={setJurisdiction}
          style={{ width: 200 }}
        >
          <Select.Option value="all">All Jurisdictions</Select.Option>
          <Select.Option value="UG">Uganda</Select.Option>
          <Select.Option value="KE">Kenya</Select.Option>
          <Select.Option value="RW">Rwanda</Select.Option>
          <Select.Option value="TZ">Tanzania</Select.Option>
        </Select>
      </div>

      <Table
        dataSource={configs}
        columns={columns}
        loading={loading}
        rowKey="id"
      />
    </div>
  );
}
```

### 2. Tax Configuration Form

**File:** `packages/frontend/src/pages/admin/TaxConfigurationForm.tsx`

```typescript
import React, { useState } from 'react';
import { Form, Input, DatePicker, Select, Button, InputNumber, Card, Space } from 'antd';
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons';

interface TaxBracket {
  min: number;
  max: number | null;
  rate: number;
  baseAmount: number;
  threshold: number;
}

export default function TaxConfigurationForm() {
  const [form] = Form.useForm();
  const [brackets, setBrackets] = useState<TaxBracket[]>([
    { min: 0, max: 235000, rate: 0, baseAmount: 0, threshold: 0 },
  ]);

  const addBracket = () => {
    setBrackets([
      ...brackets,
      { min: 0, max: null, rate: 0, baseAmount: 0, threshold: 0 },
    ]);
  };

  const removeBracket = (index: number) => {
    setBrackets(brackets.filter((_, i) => i !== index));
  };

  const updateBracket = (index: number, field: keyof TaxBracket, value: any) => {
    const newBrackets = [...brackets];
    newBrackets[index] = { ...newBrackets[index], [field]: value };
    setBrackets(newBrackets);
  };

  const handleSubmit = async (values: any) => {
    const payload = {
      ...values,
      taxBrackets: brackets,
    };

    const response = await fetch('/api/admin/tax-configurations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (response.ok) {
      // Navigate back or show success message
      alert('Configuration created successfully!');
    }
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">New Tax Configuration</h1>

      <Form form={form} layout="vertical" onFinish={handleSubmit}>
        <Form.Item
          label="Jurisdiction"
          name="jurisdiction"
          rules={[{ required: true }]}
        >
          <Select placeholder="Select jurisdiction">
            <Select.Option value="UG">Uganda</Select.Option>
            <Select.Option value="KE">Kenya</Select.Option>
            <Select.Option value="RW">Rwanda</Select.Option>
            <Select.Option value="TZ">Tanzania</Select.Option>
          </Select>
        </Form.Item>

        <Form.Item
          label="Configuration Name"
          name="configName"
          rules={[{ required: true }]}
        >
          <Input placeholder="e.g., Uganda PAYE (2024)" />
        </Form.Item>

        <Form.Item label="Description" name="description">
          <Input.TextArea rows={3} />
        </Form.Item>

        <Form.Item
          label="Effective From"
          name="effectiveFrom"
          rules={[{ required: true }]}
        >
          <DatePicker style={{ width: '100%' }} />
        </Form.Item>

        <Form.Item label="Effective To" name="effectiveTo">
          <DatePicker style={{ width: '100%' }} />
        </Form.Item>

        <Form.Item label="Currency" name="currency" initialValue="UGX">
          <Select>
            <Select.Option value="UGX">UGX</Select.Option>
            <Select.Option value="KES">KES</Select.Option>
            <Select.Option value="RWF">RWF</Select.Option>
            <Select.Option value="TZS">TZS</Select.Option>
          </Select>
        </Form.Item>

        <Form.Item label="Regulatory Reference" name="regulatoryReference">
          <Input placeholder="e.g., URA Notice 2024/01" />
        </Form.Item>

        <h3 className="text-lg font-semibold mt-6 mb-4">Tax Brackets</h3>

        {brackets.map((bracket, index) => (
          <Card key={index} className="mb-4" size="small">
            <Space direction="vertical" style={{ width: '100%' }}>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label>Min Amount</label>
                  <InputNumber
                    value={bracket.min}
                    onChange={(val) => updateBracket(index, 'min', val || 0)}
                    style={{ width: '100%' }}
                  />
                </div>
                <div>
                  <label>Max Amount (null for infinity)</label>
                  <InputNumber
                    value={bracket.max}
                    onChange={(val) => updateBracket(index, 'max', val)}
                    style={{ width: '100%' }}
                  />
                </div>
                <div>
                  <label>Tax Rate (%)</label>
                  <InputNumber
                    value={bracket.rate * 100}
                    onChange={(val) => updateBracket(index, 'rate', (val || 0) / 100)}
                    min={0}
                    max={100}
                    step={0.1}
                    style={{ width: '100%' }}
                  />
                </div>
                <div>
                  <label>Base Amount</label>
                  <InputNumber
                    value={bracket.baseAmount}
                    onChange={(val) => updateBracket(index, 'baseAmount', val || 0)}
                    style={{ width: '100%' }}
                  />
                </div>
                <div>
                  <label>Threshold</label>
                  <InputNumber
                    value={bracket.threshold}
                    onChange={(val) => updateBracket(index, 'threshold', val || 0)}
                    style={{ width: '100%' }}
                  />
                </div>
              </div>
              <Button
                type="link"
                danger
                icon={<DeleteOutlined />}
                onClick={() => removeBracket(index)}
              >
                Remove Bracket
              </Button>
            </Space>
          </Card>
        ))}

        <Button
          type="dashed"
          icon={<PlusOutlined />}
          onClick={addBracket}
          block
          className="mb-6"
        >
          Add Tax Bracket
        </Button>

        <Form.Item>
          <Button type="primary" htmlType="submit" size="large">
            Create Configuration
          </Button>
        </Form.Item>
      </Form>
    </div>
  );
}
```

---

## Quick Win: Minimal UI Setup

If you want something quick right now:

### Step 1: Add API Routes (15 minutes)
Create the backend routes above.

### Step 2: Simple Admin Page (30 minutes)
Create a basic page that lists configurations and allows JSON editing:

```typescript
// Simple JSON editor approach
<TextArea
  rows={20}
  value={JSON.stringify(taxBrackets, null, 2)}
  onChange={(e) => setTaxBrackets(JSON.parse(e.target.value))}
/>
```

### Step 3: Use Existing Tools
For now, use database clients like:
- **Prisma Studio**: `npx prisma studio` (visual database editor)
- **pgAdmin**: PostgreSQL GUI
- **DBeaver**: Universal database tool

---

## Summary

**Current State:**
- ✅ Backend infrastructure complete
- ✅ Database models created
- ✅ Seed script available
- ❌ No admin UI yet

**Immediate Options:**
1. Run seed script (fastest)
2. Use database client (flexible)
3. Write custom SQL inserts (precise)

**For Production:**
Build the admin UI following the implementation guide above.

Would you like me to help you:
1. **Run the seed script now** to populate default configurations?
2. **Create the API routes** for tax configuration management?
3. **Build a simple admin UI page** for managing tax configs?

Let me know which you'd prefer! 🚀

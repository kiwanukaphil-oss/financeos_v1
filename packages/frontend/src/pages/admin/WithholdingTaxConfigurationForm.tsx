// pages/admin/WithholdingTaxConfigurationForm.tsx
/**
 * Withholding Tax Configuration Form
 * Create and edit WHT configurations with real-time preview
 */

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Save, ArrowLeft, Calculator } from 'lucide-react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

interface FormData {
  jurisdiction: string;
  whtType: string;
  description: string;
  whtRate: number;
  calculationBase: string;
  effectiveFrom: string;
  effectiveTo: string;
  currency: string;
  hasExemptionThreshold: boolean;
  exemptionThreshold: number | null;
  regulatoryReference: string;
}

export default function WithholdingTaxConfigurationForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const isEditMode = !!id;

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testPayment, setTestPayment] = useState(1000000);

  const [formData, setFormData] = useState<FormData>({
    jurisdiction: searchParams.get('jurisdiction') || '',
    whtType: 'contractors',
    description: '',
    whtRate: 0.06,
    calculationBase: 'gross_payment',
    effectiveFrom: new Date().toISOString().split('T')[0],
    effectiveTo: '',
    currency: 'UGX',
    hasExemptionThreshold: false,
    exemptionThreshold: null,
    regulatoryReference: '',
  });

  useEffect(() => {
    if (isEditMode) {
      loadConfiguration();
    }
  }, [id]);

  const loadConfiguration = async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/admin/withholding-tax-configurations/${id}`);
      const data = await response.json();

      if (data.success) {
        const config = data.data;
        setFormData({
          jurisdiction: config.jurisdiction,
          whtType: config.whtType,
          description: config.description || '',
          whtRate: config.whtRate,
          calculationBase: config.calculationBase,
          effectiveFrom: new Date(config.effectiveFrom).toISOString().split('T')[0],
          effectiveTo: config.effectiveTo
            ? new Date(config.effectiveTo).toISOString().split('T')[0]
            : '',
          currency: config.currency,
          hasExemptionThreshold: config.hasExemptionThreshold,
          exemptionThreshold: config.exemptionThreshold,
          regulatoryReference: config.regulatoryReference || '',
        });
      }
    } catch (error) {
      console.error('Error loading configuration:', error);
      alert('Failed to load configuration');
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (field: keyof FormData, value: any) => {
    setFormData({ ...formData, [field]: value });
  };

  const calculatePreview = () => {
    // Check exemption threshold
    if (formData.hasExemptionThreshold && formData.exemptionThreshold && testPayment < formData.exemptionThreshold) {
      return {
        isExempt: true,
        whtAmount: 0,
        netPayment: testPayment,
      };
    }

    const whtAmount = testPayment * formData.whtRate;
    const netPayment = testPayment - whtAmount;

    return {
      isExempt: false,
      whtAmount,
      netPayment,
    };
  };

  const validateForm = (): boolean => {
    if (!formData.jurisdiction) {
      alert('Please select a jurisdiction');
      return false;
    }

    if (!formData.whtType) {
      alert('Please select a WHT type');
      return false;
    }

    if (formData.whtRate < 0 || formData.whtRate > 1) {
      alert('WHT rate must be between 0 and 1 (0% to 100%)');
      return false;
    }

    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setSaving(true);

    try {
      const payload = {
        ...formData,
        effectiveFrom: new Date(formData.effectiveFrom).toISOString(),
        effectiveTo: formData.effectiveTo
          ? new Date(formData.effectiveTo).toISOString()
          : null,
        isActive: true,
      };

      const url = isEditMode
        ? `/api/admin/withholding-tax-configurations/${id}`
        : '/api/admin/withholding-tax-configurations';

      const method = isEditMode ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (result.success) {
        alert(
          isEditMode
            ? 'Configuration updated successfully!'
            : 'Configuration created successfully!'
        );
        navigate('/admin/withholding-tax-configurations');
      } else {
        alert(result.error || 'Failed to save configuration');
      }
    } catch (error) {
      console.error('Error saving configuration:', error);
      alert('Failed to save configuration');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto py-8 px-4">
        <p className="text-center text-gray-500">Loading configuration...</p>
      </div>
    );
  }

  const preview = calculatePreview();

  return (
    <div className="container mx-auto py-8 px-4 max-w-5xl">
      <div className="flex items-center gap-4 mb-6">
        <Button
          variant="outline"
          onClick={() => navigate('/admin/withholding-tax-configurations')}
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>
        <h1 className="text-3xl font-bold">
          {isEditMode ? 'Edit Withholding Tax Configuration' : 'New Withholding Tax Configuration'}
        </h1>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Form */}
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Basic Information</CardTitle>
                <CardDescription>Configure the withholding tax details</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="jurisdiction">Jurisdiction *</Label>
                    <Select
                      value={formData.jurisdiction}
                      onValueChange={(value) => handleInputChange('jurisdiction', value)}
                      disabled={isEditMode}
                    >
                      <SelectTrigger id="jurisdiction">
                        <SelectValue placeholder="Select jurisdiction" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="UG">Uganda (UG)</SelectItem>
                        <SelectItem value="KE">Kenya (KE)</SelectItem>
                        <SelectItem value="RW">Rwanda (RW)</SelectItem>
                        <SelectItem value="TZ">Tanzania (TZ)</SelectItem>
                        <SelectItem value="NG">Nigeria (NG)</SelectItem>
                        <SelectItem value="GH">Ghana (GH)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label htmlFor="currency">Currency *</Label>
                    <Select
                      value={formData.currency}
                      onValueChange={(value) => handleInputChange('currency', value)}
                    >
                      <SelectTrigger id="currency">
                        <SelectValue placeholder="Select currency" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="UGX">UGX (Uganda Shilling)</SelectItem>
                        <SelectItem value="KES">KES (Kenyan Shilling)</SelectItem>
                        <SelectItem value="RWF">RWF (Rwandan Franc)</SelectItem>
                        <SelectItem value="TZS">TZS (Tanzanian Shilling)</SelectItem>
                        <SelectItem value="NGN">NGN (Nigerian Naira)</SelectItem>
                        <SelectItem value="GHS">GHS (Ghanaian Cedi)</SelectItem>
                        <SelectItem value="USD">USD</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="md:col-span-2">
                    <Label htmlFor="whtType">WHT Type *</Label>
                    <Select
                      value={formData.whtType}
                      onValueChange={(value) => handleInputChange('whtType', value)}
                      disabled={isEditMode}
                    >
                      <SelectTrigger id="whtType">
                        <SelectValue placeholder="Select WHT type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="contractors">Contractors / Professional Services</SelectItem>
                        <SelectItem value="rent">Rent</SelectItem>
                        <SelectItem value="royalties">Royalties</SelectItem>
                        <SelectItem value="interest">Interest</SelectItem>
                        <SelectItem value="dividends">Dividends</SelectItem>
                        <SelectItem value="management_fees">Management Fees</SelectItem>
                        <SelectItem value="technical_fees">Technical Fees</SelectItem>
                        <SelectItem value="commissions">Commissions</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="md:col-span-2">
                    <Label htmlFor="description">Description</Label>
                    <Textarea
                      id="description"
                      value={formData.description}
                      onChange={(e) => handleInputChange('description', e.target.value)}
                      placeholder="Describe this WHT configuration..."
                      rows={2}
                    />
                  </div>

                  <div>
                    <Label htmlFor="effectiveFrom">Effective From *</Label>
                    <Input
                      id="effectiveFrom"
                      type="date"
                      value={formData.effectiveFrom}
                      onChange={(e) => handleInputChange('effectiveFrom', e.target.value)}
                      required
                    />
                  </div>

                  <div>
                    <Label htmlFor="effectiveTo">Effective To</Label>
                    <Input
                      id="effectiveTo"
                      type="date"
                      value={formData.effectiveTo}
                      onChange={(e) => handleInputChange('effectiveTo', e.target.value)}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Tax Rate Configuration</CardTitle>
                <CardDescription>Define the WHT rate and calculation method</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="whtRate">WHT Rate *</Label>
                    <div className="flex gap-2">
                      <Input
                        id="whtRate"
                        type="number"
                        value={formData.whtRate}
                        onChange={(e) => handleInputChange('whtRate', parseFloat(e.target.value) || 0)}
                        min="0"
                        max="1"
                        step="0.01"
                      />
                      <div className="flex items-center px-3 bg-gray-100 rounded-md min-w-[80px]">
                        <span className="font-semibold">{(formData.whtRate * 100).toFixed(1)}%</span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="calculationBase">Calculation Base *</Label>
                    <Select
                      value={formData.calculationBase}
                      onValueChange={(value) => handleInputChange('calculationBase', value)}
                    >
                      <SelectTrigger id="calculationBase">
                        <SelectValue placeholder="Select calculation base" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="gross_payment">Gross Payment</SelectItem>
                        <SelectItem value="net_of_expenses">Net of Expenses</SelectItem>
                        <SelectItem value="statutory_income">Statutory Income</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="md:col-span-2">
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        id="hasExemptionThreshold"
                        checked={formData.hasExemptionThreshold}
                        onChange={(e) => handleInputChange('hasExemptionThreshold', e.target.checked)}
                        className="mt-1 rounded border-gray-300"
                      />
                      <div className="flex-1">
                        <Label htmlFor="hasExemptionThreshold" className="font-normal cursor-pointer">
                          Enable Exemption Threshold
                        </Label>
                        {formData.hasExemptionThreshold && (
                          <Input
                            type="number"
                            value={formData.exemptionThreshold || ''}
                            onChange={(e) => handleInputChange('exemptionThreshold', parseFloat(e.target.value) || null)}
                            placeholder={`Payments below this amount are exempt (${formData.currency})`}
                            className="mt-2"
                            min="0"
                            step="1"
                          />
                        )}
                        <p className="text-xs text-gray-500 mt-1">
                          Payments below this threshold will not have WHT deducted
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <Label htmlFor="regulatoryReference">Regulatory Reference</Label>
                  <Input
                    id="regulatoryReference"
                    value={formData.regulatoryReference}
                    onChange={(e) => handleInputChange('regulatoryReference', e.target.value)}
                    placeholder="e.g., Income Tax Act 1997, Section 119(1)"
                  />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Preview Calculator - Sticky Sidebar */}
          <div className="lg:col-span-1">
            <div className="sticky top-8">
              <Card className="border-2 border-orange-200 bg-orange-50">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-orange-900">
                    <Calculator className="h-5 w-5" />
                    Preview Calculator
                  </CardTitle>
                  <CardDescription>Test your configuration</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Label htmlFor="testPayment">Test Payment Amount</Label>
                    <Input
                      id="testPayment"
                      type="number"
                      value={testPayment}
                      onChange={(e) => setTestPayment(parseFloat(e.target.value) || 0)}
                      min="0"
                      step="10000"
                    />
                  </div>

                  <div className="space-y-3 pt-4 border-t border-orange-200">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Gross Payment:</span>
                      <span className="font-semibold">{formData.currency} {testPayment.toLocaleString()}</span>
                    </div>

                    {preview.isExempt ? (
                      <div className="p-3 bg-green-100 rounded-lg">
                        <p className="text-sm font-semibold text-green-900">Exempt from WHT</p>
                        <p className="text-xs text-green-700 mt-1">
                          Payment is below exemption threshold
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-600">WHT Deduction ({(formData.whtRate * 100).toFixed(1)}%):</span>
                          <span className="font-semibold text-red-600">
                            -{formData.currency} {preview.whtAmount.toLocaleString()}
                          </span>
                        </div>

                        <div className="flex justify-between text-sm pt-3 border-t border-orange-200">
                          <span className="font-semibold text-gray-900">Net to Payee:</span>
                          <span className="font-bold text-orange-900">
                            {formData.currency} {preview.netPayment.toLocaleString()}
                          </span>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="p-3 bg-white rounded text-xs space-y-1">
                    <p className="font-semibold text-gray-900">Calculation:</p>
                    {formData.hasExemptionThreshold && formData.exemptionThreshold && (
                      <p className="text-blue-600">
                        • Exemption threshold: {formData.currency} {formData.exemptionThreshold.toLocaleString()}
                      </p>
                    )}
                    {preview.isExempt ? (
                      <p className="text-green-600">
                        • Payment below threshold - No WHT deducted
                      </p>
                    ) : (
                      <>
                        <p className="text-gray-700">
                          • WHT: {testPayment.toLocaleString()} × {(formData.whtRate * 100).toFixed(1)}% = {preview.whtAmount.toLocaleString()}
                        </p>
                        <p className="text-gray-700">
                          • Net: {testPayment.toLocaleString()} - {preview.whtAmount.toLocaleString()} = {preview.netPayment.toLocaleString()}
                        </p>
                      </>
                    )}
                  </div>

                  <div className="p-3 bg-blue-50 rounded text-xs">
                    <p className="font-semibold text-blue-900 mb-1">Common WHT Types:</p>
                    <ul className="space-y-1 text-blue-700">
                      <li>• Contractors: 6%</li>
                      <li>• Rent: 10%</li>
                      <li>• Royalties: 15%</li>
                      <li>• Interest: 15%</li>
                      <li>• Dividends: 15%</li>
                    </ul>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>

        {/* Form Actions */}
        <div className="flex justify-end gap-4 mt-6">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate('/admin/withholding-tax-configurations')}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={saving} className="bg-orange-600 hover:bg-orange-700">
            <Save className="h-4 w-4 mr-2" />
            {saving ? 'Saving...' : isEditMode ? 'Update Configuration' : 'Create Configuration'}
          </Button>
        </div>
      </form>
    </div>
  );
}

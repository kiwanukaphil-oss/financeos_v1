// pages/admin/SocialSecurityConfigurationForm.tsx
/**
 * Social Security Configuration Form
 * Create and edit NSSF/NHIF configurations with real-time preview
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
  schemeName: string;
  description: string;
  employeeRate: number;
  employerRate: number;
  calculationBase: string;
  effectiveFrom: string;
  effectiveTo: string;
  currency: string;
  hasSalaryCap: boolean;
  salaryCap: number | null;
  hasMinimumContribution: boolean;
  minimumContribution: number | null;
  hasMaximumContribution: boolean;
  maximumContribution: number | null;
  regulatoryReference: string;
}

export default function SocialSecurityConfigurationForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const isEditMode = !!id;

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testSalary, setTestSalary] = useState(50000);

  const [formData, setFormData] = useState<FormData>({
    jurisdiction: searchParams.get('jurisdiction') || '',
    schemeName: 'NSSF',
    description: '',
    employeeRate: 0.05,
    employerRate: 0.10,
    calculationBase: 'gross_salary',
    effectiveFrom: new Date().toISOString().split('T')[0],
    effectiveTo: '',
    currency: 'UGX',
    hasSalaryCap: false,
    salaryCap: null,
    hasMinimumContribution: false,
    minimumContribution: null,
    hasMaximumContribution: false,
    maximumContribution: null,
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
      const response = await fetch(`/api/admin/social-security-configurations/${id}`);
      const data = await response.json();

      if (data.success) {
        const config = data.data;
        setFormData({
          jurisdiction: config.jurisdiction,
          schemeName: config.schemeName,
          description: config.description || '',
          employeeRate: config.employeeRate,
          employerRate: config.employerRate,
          calculationBase: config.calculationBase,
          effectiveFrom: new Date(config.effectiveFrom).toISOString().split('T')[0],
          effectiveTo: config.effectiveTo
            ? new Date(config.effectiveTo).toISOString().split('T')[0]
            : '',
          currency: config.currency,
          hasSalaryCap: config.hasSalaryCap,
          salaryCap: config.salaryCap,
          hasMinimumContribution: config.hasMinimumContribution,
          minimumContribution: config.minimumContribution,
          hasMaximumContribution: config.hasMaximumContribution,
          maximumContribution: config.maximumContribution,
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
    let cappedSalary = testSalary;

    // Apply salary cap if enabled
    if (formData.hasSalaryCap && formData.salaryCap) {
      cappedSalary = Math.min(testSalary, formData.salaryCap);
    }

    // Calculate contributions
    let employeeContribution = cappedSalary * formData.employeeRate;
    let employerContribution = cappedSalary * formData.employerRate;

    // Apply minimum contribution if enabled
    if (formData.hasMinimumContribution && formData.minimumContribution) {
      employeeContribution = Math.max(employeeContribution, formData.minimumContribution);
      employerContribution = Math.max(employerContribution, formData.minimumContribution);
    }

    // Apply maximum contribution if enabled
    if (formData.hasMaximumContribution && formData.maximumContribution) {
      employeeContribution = Math.min(employeeContribution, formData.maximumContribution);
      employerContribution = Math.min(employerContribution, formData.maximumContribution);
    }

    return {
      cappedSalary,
      employeeContribution,
      employerContribution,
      totalContribution: employeeContribution + employerContribution,
    };
  };

  const validateForm = (): boolean => {
    if (!formData.jurisdiction) {
      alert('Please select a jurisdiction');
      return false;
    }

    if (!formData.schemeName.trim()) {
      alert('Please enter a scheme name');
      return false;
    }

    if (formData.employeeRate < 0 || formData.employeeRate > 1) {
      alert('Employee rate must be between 0 and 1 (0% to 100%)');
      return false;
    }

    if (formData.employerRate < 0 || formData.employerRate > 1) {
      alert('Employer rate must be between 0 and 1 (0% to 100%)');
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
        ? `/api/admin/social-security-configurations/${id}`
        : '/api/admin/social-security-configurations';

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
        navigate('/admin/social-security-configurations');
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
          onClick={() => navigate('/admin/social-security-configurations')}
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>
        <h1 className="text-3xl font-bold">
          {isEditMode ? 'Edit Social Security Configuration' : 'New Social Security Configuration'}
        </h1>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Form */}
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Basic Information</CardTitle>
                <CardDescription>Configure the social security scheme details</CardDescription>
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
                    <Label htmlFor="schemeName">Scheme Name *</Label>
                    <Input
                      id="schemeName"
                      value={formData.schemeName}
                      onChange={(e) => handleInputChange('schemeName', e.target.value)}
                      placeholder="e.g., NSSF, NHIF, Pension Fund"
                      required
                    />
                  </div>

                  <div className="md:col-span-2">
                    <Label htmlFor="description">Description</Label>
                    <Textarea
                      id="description"
                      value={formData.description}
                      onChange={(e) => handleInputChange('description', e.target.value)}
                      placeholder="Describe this social security configuration..."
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
                <CardTitle>Contribution Rates</CardTitle>
                <CardDescription>Define employee and employer contribution percentages</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="employeeRate">Employee Rate *</Label>
                    <div className="flex gap-2">
                      <Input
                        id="employeeRate"
                        type="number"
                        value={formData.employeeRate}
                        onChange={(e) => handleInputChange('employeeRate', parseFloat(e.target.value) || 0)}
                        min="0"
                        max="1"
                        step="0.01"
                      />
                      <div className="flex items-center px-3 bg-gray-100 rounded-md min-w-[80px]">
                        <span className="font-semibold">{(formData.employeeRate * 100).toFixed(1)}%</span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="employerRate">Employer Rate *</Label>
                    <div className="flex gap-2">
                      <Input
                        id="employerRate"
                        type="number"
                        value={formData.employerRate}
                        onChange={(e) => handleInputChange('employerRate', parseFloat(e.target.value) || 0)}
                        min="0"
                        max="1"
                        step="0.01"
                      />
                      <div className="flex items-center px-3 bg-gray-100 rounded-md min-w-[80px]">
                        <span className="font-semibold">{(formData.employerRate * 100).toFixed(1)}%</span>
                      </div>
                    </div>
                  </div>

                  <div className="md:col-span-2">
                    <Label htmlFor="calculationBase">Calculation Base *</Label>
                    <Select
                      value={formData.calculationBase}
                      onValueChange={(value) => handleInputChange('calculationBase', value)}
                    >
                      <SelectTrigger id="calculationBase">
                        <SelectValue placeholder="Select calculation base" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="gross_salary">Gross Salary</SelectItem>
                        <SelectItem value="basic_salary">Basic Salary</SelectItem>
                        <SelectItem value="pensionable_salary">Pensionable Salary</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="md:col-span-2 p-4 bg-blue-50 rounded-lg">
                    <p className="text-sm font-semibold text-blue-900">
                      Total Contribution Rate: {((formData.employeeRate + formData.employerRate) * 100).toFixed(1)}%
                    </p>
                    <p className="text-xs text-blue-700 mt-1">
                      Employee pays {(formData.employeeRate * 100).toFixed(1)}%, Employer pays {(formData.employerRate * 100).toFixed(1)}%
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Caps & Limits</CardTitle>
                <CardDescription>Optional salary caps and contribution limits</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      id="hasSalaryCap"
                      checked={formData.hasSalaryCap}
                      onChange={(e) => handleInputChange('hasSalaryCap', e.target.checked)}
                      className="mt-1 rounded border-gray-300"
                    />
                    <div className="flex-1">
                      <Label htmlFor="hasSalaryCap" className="font-normal cursor-pointer">
                        Enable Salary Cap
                      </Label>
                      {formData.hasSalaryCap && (
                        <Input
                          type="number"
                          value={formData.salaryCap || ''}
                          onChange={(e) => handleInputChange('salaryCap', parseFloat(e.target.value) || null)}
                          placeholder={`Maximum salary in ${formData.currency}`}
                          className="mt-2"
                          min="0"
                          step="1"
                        />
                      )}
                      <p className="text-xs text-gray-500 mt-1">
                        Contributions calculated only up to this salary amount
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      id="hasMaximumContribution"
                      checked={formData.hasMaximumContribution}
                      onChange={(e) => handleInputChange('hasMaximumContribution', e.target.checked)}
                      className="mt-1 rounded border-gray-300"
                    />
                    <div className="flex-1">
                      <Label htmlFor="hasMaximumContribution" className="font-normal cursor-pointer">
                        Enable Maximum Contribution
                      </Label>
                      {formData.hasMaximumContribution && (
                        <Input
                          type="number"
                          value={formData.maximumContribution || ''}
                          onChange={(e) => handleInputChange('maximumContribution', parseFloat(e.target.value) || null)}
                          placeholder={`Maximum contribution in ${formData.currency}`}
                          className="mt-2"
                          min="0"
                          step="1"
                        />
                      )}
                      <p className="text-xs text-gray-500 mt-1">
                        Cap the maximum contribution per period
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      id="hasMinimumContribution"
                      checked={formData.hasMinimumContribution}
                      onChange={(e) => handleInputChange('hasMinimumContribution', e.target.checked)}
                      className="mt-1 rounded border-gray-300"
                    />
                    <div className="flex-1">
                      <Label htmlFor="hasMinimumContribution" className="font-normal cursor-pointer">
                        Enable Minimum Contribution
                      </Label>
                      {formData.hasMinimumContribution && (
                        <Input
                          type="number"
                          value={formData.minimumContribution || ''}
                          onChange={(e) => handleInputChange('minimumContribution', parseFloat(e.target.value) || null)}
                          placeholder={`Minimum contribution in ${formData.currency}`}
                          className="mt-2"
                          min="0"
                          step="1"
                        />
                      )}
                      <p className="text-xs text-gray-500 mt-1">
                        Enforce a minimum contribution amount
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <Label htmlFor="regulatoryReference">Regulatory Reference</Label>
                  <Input
                    id="regulatoryReference"
                    value={formData.regulatoryReference}
                    onChange={(e) => handleInputChange('regulatoryReference', e.target.value)}
                    placeholder="e.g., NSSF Act 2024, Section 12(3)"
                  />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Preview Calculator - Sticky Sidebar */}
          <div className="lg:col-span-1">
            <div className="sticky top-8">
              <Card className="border-2 border-green-200 bg-green-50">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-green-900">
                    <Calculator className="h-5 w-5" />
                    Preview Calculator
                  </CardTitle>
                  <CardDescription>Test your configuration</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Label htmlFor="testSalary">Test Salary</Label>
                    <Input
                      id="testSalary"
                      type="number"
                      value={testSalary}
                      onChange={(e) => setTestSalary(parseFloat(e.target.value) || 0)}
                      min="0"
                      step="1000"
                    />
                  </div>

                  <div className="space-y-3 pt-4 border-t border-green-200">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Gross Salary:</span>
                      <span className="font-semibold">{formData.currency} {testSalary.toLocaleString()}</span>
                    </div>

                    {formData.hasSalaryCap && formData.salaryCap && preview.cappedSalary !== testSalary && (
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Capped Salary:</span>
                        <span className="font-semibold text-orange-600">
                          {formData.currency} {preview.cappedSalary.toLocaleString()}
                        </span>
                      </div>
                    )}

                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Employee ({(formData.employeeRate * 100).toFixed(1)}%):</span>
                      <span className="font-semibold text-red-600">
                        -{formData.currency} {preview.employeeContribution.toLocaleString()}
                      </span>
                    </div>

                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Employer ({(formData.employerRate * 100).toFixed(1)}%):</span>
                      <span className="font-semibold text-blue-600">
                        {formData.currency} {preview.employerContribution.toLocaleString()}
                      </span>
                    </div>

                    <div className="flex justify-between text-sm pt-3 border-t border-green-200">
                      <span className="font-semibold text-gray-900">Total Contribution:</span>
                      <span className="font-bold text-green-900">
                        {formData.currency} {preview.totalContribution.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div className="p-3 bg-white rounded text-xs space-y-1">
                    <p className="font-semibold text-gray-900">Calculation:</p>
                    {formData.hasSalaryCap && formData.salaryCap && testSalary > formData.salaryCap && (
                      <p className="text-orange-600">
                        • Salary capped at {formData.currency} {formData.salaryCap.toLocaleString()}
                      </p>
                    )}
                    <p className="text-gray-700">
                      • Employee: {preview.cappedSalary.toLocaleString()} × {(formData.employeeRate * 100).toFixed(1)}%
                    </p>
                    <p className="text-gray-700">
                      • Employer: {preview.cappedSalary.toLocaleString()} × {(formData.employerRate * 100).toFixed(1)}%
                    </p>
                    {formData.hasMaximumContribution && formData.maximumContribution && (
                      <p className="text-blue-600">
                        • Max capped at {formData.currency} {formData.maximumContribution.toLocaleString()}
                      </p>
                    )}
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
            onClick={() => navigate('/admin/social-security-configurations')}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={saving} className="bg-green-600 hover:bg-green-700">
            <Save className="h-4 w-4 mr-2" />
            {saving ? 'Saving...' : isEditMode ? 'Update Configuration' : 'Create Configuration'}
          </Button>
        </div>
      </form>
    </div>
  );
}

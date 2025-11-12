// pages/admin/TaxConfigurationForm.tsx
/**
 * Tax Configuration Form Component
 * Allows creating and editing tax configurations with visual tax bracket builder
 */

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PlusCircle, Trash2, Save, ArrowLeft } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';

interface TaxBracket {
  min: number;
  max: number | null;
  rate: number;
  baseAmount: number;
  threshold: number;
}

interface FormData {
  jurisdiction: string;
  taxType: string;
  configName: string;
  description: string;
  effectiveFrom: string;
  effectiveTo: string;
  currency: string;
  calculationMethod: string;
  regulatoryReference: string;
  isDefault: boolean;
}

export default function TaxConfigurationForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEditMode = !!id;

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState<FormData>({
    jurisdiction: '',
    taxType: 'income_tax',
    configName: '',
    description: '',
    effectiveFrom: new Date().toISOString().split('T')[0],
    effectiveTo: '',
    currency: 'UGX',
    calculationMethod: 'progressive',
    regulatoryReference: '',
    isDefault: false,
  });

  const [brackets, setBrackets] = useState<TaxBracket[]>([
    { min: 0, max: 235000, rate: 0, baseAmount: 0, threshold: 0 },
  ]);

  useEffect(() => {
    if (isEditMode) {
      loadConfiguration();
    }
  }, [id]);

  const loadConfiguration = async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/admin/tax-configurations/${id}`);
      const data = await response.json();

      if (data.success) {
        const config = data.data;
        setFormData({
          jurisdiction: config.jurisdiction,
          taxType: config.taxType,
          configName: config.configName,
          description: config.description || '',
          effectiveFrom: new Date(config.effectiveFrom).toISOString().split('T')[0],
          effectiveTo: config.effectiveTo
            ? new Date(config.effectiveTo).toISOString().split('T')[0]
            : '',
          currency: config.currency,
          calculationMethod: config.calculationMethod,
          regulatoryReference: config.regulatoryReference || '',
          isDefault: config.isDefault,
        });

        if (Array.isArray(config.taxBrackets)) {
          setBrackets(config.taxBrackets);
        }
      }
    } catch (error) {
      console.error('Error loading configuration:', error);
      alert('Failed to load configuration');
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (field: keyof FormData, value: string | boolean) => {
    setFormData({ ...formData, [field]: value });
  };

  const addBracket = () => {
    const lastBracket = brackets[brackets.length - 1];
    const newMin = lastBracket.max ? lastBracket.max + 1 : 0;

    setBrackets([
      ...brackets,
      {
        min: newMin,
        max: null,
        rate: 0,
        baseAmount: 0,
        threshold: newMin,
      },
    ]);
  };

  const removeBracket = (index: number) => {
    if (brackets.length === 1) {
      alert('You must have at least one tax bracket');
      return;
    }
    setBrackets(brackets.filter((_, i) => i !== index));
  };

  const updateBracket = (index: number, field: keyof TaxBracket, value: number | null) => {
    const newBrackets = [...brackets];
    newBrackets[index] = { ...newBrackets[index], [field]: value };
    setBrackets(newBrackets);
  };

  const validateForm = (): boolean => {
    if (!formData.jurisdiction) {
      alert('Please select a jurisdiction');
      return false;
    }

    if (!formData.configName.trim()) {
      alert('Please enter a configuration name');
      return false;
    }

    if (!formData.effectiveFrom) {
      alert('Please select an effective from date');
      return false;
    }

    if (brackets.length === 0) {
      alert('Please add at least one tax bracket');
      return false;
    }

    // Validate tax brackets
    for (let i = 0; i < brackets.length; i++) {
      const bracket = brackets[i];
      if (bracket.rate < 0 || bracket.rate > 1) {
        alert(`Bracket ${i + 1}: Tax rate must be between 0 and 1 (0% to 100%)`);
        return false;
      }

      if (bracket.max !== null && bracket.min >= bracket.max) {
        alert(`Bracket ${i + 1}: Min amount must be less than max amount`);
        return false;
      }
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
        taxBrackets: brackets,
        effectiveFrom: new Date(formData.effectiveFrom).toISOString(),
        effectiveTo: formData.effectiveTo
          ? new Date(formData.effectiveTo).toISOString()
          : null,
      };

      const url = isEditMode
        ? `/api/admin/tax-configurations/${id}`
        : '/api/admin/tax-configurations';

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
        navigate('/admin/tax-configurations');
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

  return (
    <div className="container mx-auto py-8 px-4 max-w-4xl">
      <div className="flex items-center gap-4 mb-6">
        <Button
          variant="outline"
          onClick={() => navigate('/admin/tax-configurations')}
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>
        <h1 className="text-3xl font-bold">
          {isEditMode ? 'Edit Tax Configuration' : 'New Tax Configuration'}
        </h1>
      </div>

      <form onSubmit={handleSubmit}>
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Basic Information</CardTitle>
            <CardDescription>Configure the basic tax configuration details</CardDescription>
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
                <Label htmlFor="taxType">Tax Type *</Label>
                <Select
                  value={formData.taxType}
                  onValueChange={(value) => handleInputChange('taxType', value)}
                  disabled={isEditMode}
                >
                  <SelectTrigger id="taxType">
                    <SelectValue placeholder="Select tax type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="income_tax">Income Tax (PAYE)</SelectItem>
                    <SelectItem value="social_security">Social Security</SelectItem>
                    <SelectItem value="withholding_tax">Withholding Tax</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="md:col-span-2">
                <Label htmlFor="configName">Configuration Name *</Label>
                <Input
                  id="configName"
                  value={formData.configName}
                  onChange={(e) => handleInputChange('configName', e.target.value)}
                  placeholder="e.g., Uganda PAYE (2024)"
                  required
                />
              </div>

              <div className="md:col-span-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => handleInputChange('description', e.target.value)}
                  placeholder="Describe this tax configuration..."
                  rows={3}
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
                <p className="text-xs text-gray-500 mt-1">Leave empty for current configuration</p>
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

              <div>
                <Label htmlFor="calculationMethod">Calculation Method *</Label>
                <Select
                  value={formData.calculationMethod}
                  onValueChange={(value) => handleInputChange('calculationMethod', value)}
                >
                  <SelectTrigger id="calculationMethod">
                    <SelectValue placeholder="Select method" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="progressive">Progressive</SelectItem>
                    <SelectItem value="flat">Flat Rate</SelectItem>
                    <SelectItem value="tiered">Tiered</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="md:col-span-2">
                <Label htmlFor="regulatoryReference">Regulatory Reference</Label>
                <Input
                  id="regulatoryReference"
                  value={formData.regulatoryReference}
                  onChange={(e) => handleInputChange('regulatoryReference', e.target.value)}
                  placeholder="e.g., URA Notice 2024/01"
                />
              </div>

              <div className="md:col-span-2">
                <div className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id="isDefault"
                    checked={formData.isDefault}
                    onChange={(e) => handleInputChange('isDefault', e.target.checked)}
                    className="rounded border-gray-300"
                  />
                  <Label htmlFor="isDefault" className="font-normal cursor-pointer">
                    Set as default configuration for this jurisdiction
                  </Label>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="mb-6">
          <CardHeader>
            <div className="flex justify-between items-center">
              <div>
                <CardTitle>Tax Brackets</CardTitle>
                <CardDescription>
                  Define the progressive tax brackets (rates should be in decimal, e.g., 0.1 for 10%)
                </CardDescription>
              </div>
              <Button type="button" onClick={addBracket} variant="outline">
                <PlusCircle className="h-4 w-4 mr-2" />
                Add Bracket
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {brackets.map((bracket, index) => (
              <Card key={index} className="border-2">
                <CardContent className="pt-6">
                  <div className="flex justify-between items-start mb-4">
                    <h4 className="font-semibold">Bracket {index + 1}</h4>
                    {brackets.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => removeBracket(index)}
                        className="text-red-600 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                    <div>
                      <Label htmlFor={`bracket-${index}-min`}>Min Amount</Label>
                      <Input
                        id={`bracket-${index}-min`}
                        type="number"
                        value={bracket.min}
                        onChange={(e) =>
                          updateBracket(index, 'min', parseFloat(e.target.value) || 0)
                        }
                        min="0"
                        step="1"
                      />
                    </div>

                    <div>
                      <Label htmlFor={`bracket-${index}-max`}>
                        Max Amount
                        <span className="text-xs text-gray-500 ml-1">(null = ∞)</span>
                      </Label>
                      <Input
                        id={`bracket-${index}-max`}
                        type="number"
                        value={bracket.max ?? ''}
                        onChange={(e) =>
                          updateBracket(
                            index,
                            'max',
                            e.target.value ? parseFloat(e.target.value) : null
                          )
                        }
                        placeholder="Leave empty for infinity"
                        min="0"
                        step="1"
                      />
                    </div>

                    <div>
                      <Label htmlFor={`bracket-${index}-rate`}>
                        Tax Rate
                        <span className="text-xs text-gray-500 ml-1">(0-1)</span>
                      </Label>
                      <Input
                        id={`bracket-${index}-rate`}
                        type="number"
                        value={bracket.rate}
                        onChange={(e) =>
                          updateBracket(index, 'rate', parseFloat(e.target.value) || 0)
                        }
                        min="0"
                        max="1"
                        step="0.01"
                      />
                      <p className="text-xs text-gray-500 mt-1">
                        {(bracket.rate * 100).toFixed(1)}%
                      </p>
                    </div>

                    <div>
                      <Label htmlFor={`bracket-${index}-baseAmount`}>Base Amount</Label>
                      <Input
                        id={`bracket-${index}-baseAmount`}
                        type="number"
                        value={bracket.baseAmount}
                        onChange={(e) =>
                          updateBracket(index, 'baseAmount', parseFloat(e.target.value) || 0)
                        }
                        min="0"
                        step="1"
                      />
                    </div>

                    <div>
                      <Label htmlFor={`bracket-${index}-threshold`}>Threshold</Label>
                      <Input
                        id={`bracket-${index}-threshold`}
                        type="number"
                        value={bracket.threshold}
                        onChange={(e) =>
                          updateBracket(index, 'threshold', parseFloat(e.target.value) || 0)
                        }
                        min="0"
                        step="1"
                      />
                    </div>
                  </div>

                  <div className="mt-3 p-3 bg-gray-50 rounded text-sm">
                    <strong>Formula:</strong> If income is between{' '}
                    {formData.currency} {bracket.min.toLocaleString()} and{' '}
                    {bracket.max ? `${formData.currency} ${bracket.max.toLocaleString()}` : '∞'}
                    , tax = {formData.currency} {bracket.baseAmount.toLocaleString()} +{' '}
                    {(bracket.rate * 100).toFixed(1)}% × (income - {formData.currency}{' '}
                    {bracket.threshold.toLocaleString()})
                  </div>
                </CardContent>
              </Card>
            ))}
          </CardContent>
        </Card>

        <div className="flex justify-end gap-4">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate('/admin/tax-configurations')}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            <Save className="h-4 w-4 mr-2" />
            {saving ? 'Saving...' : isEditMode ? 'Update Configuration' : 'Create Configuration'}
          </Button>
        </div>
      </form>
    </div>
  );
}

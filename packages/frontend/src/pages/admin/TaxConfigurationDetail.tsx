// pages/admin/TaxConfigurationDetail.tsx
/**
 * Tax Configuration Detail View
 * Displays full details of a tax configuration including all tax brackets
 */

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Edit, Trash2, Copy } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';

interface TaxBracket {
  min: number;
  max: number | null;
  rate: number;
  baseAmount: number;
  threshold: number;
}

interface TaxConfiguration {
  id: string;
  jurisdiction: string;
  taxType: string;
  configName: string;
  description: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
  isDefault: boolean;
  calculationMethod: string;
  currency: string;
  regulatoryReference: string | null;
  taxBrackets: TaxBracket[];
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
}

export default function TaxConfigurationDetail() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [config, setConfig] = useState<TaxConfiguration | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchConfiguration();
  }, [id]);

  const fetchConfiguration = async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/admin/tax-configurations/${id}`);
      const data = await response.json();

      if (data.success) {
        setConfig(data.data);
      } else {
        alert('Configuration not found');
        navigate('/admin/tax-configurations');
      }
    } catch (error) {
      console.error('Error fetching configuration:', error);
      alert('Failed to load configuration');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to deactivate this configuration?')) {
      return;
    }

    try {
      const response = await fetch(`/api/admin/tax-configurations/${id}`, {
        method: 'DELETE',
      });

      const result = await response.json();

      if (result.success) {
        alert('Configuration deactivated successfully');
        navigate('/admin/tax-configurations');
      } else {
        alert(result.error || 'Failed to deactivate configuration');
      }
    } catch (error) {
      console.error('Error deleting configuration:', error);
      alert('Failed to deactivate configuration');
    }
  };

  const handleDuplicate = () => {
    if (!config) return;

    // Navigate to create form with config data pre-filled
    navigate('/admin/tax-configurations/new', {
      state: { duplicateFrom: config },
    });
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    alert('Copied to clipboard!');
  };

  if (loading) {
    return (
      <div className="container mx-auto py-8 px-4">
        <p className="text-center text-gray-500">Loading configuration...</p>
      </div>
    );
  }

  if (!config) {
    return (
      <div className="container mx-auto py-8 px-4">
        <p className="text-center text-gray-500">Configuration not found</p>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-8 px-4 max-w-6xl">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <Button variant="outline" onClick={() => navigate('/admin/tax-configurations')}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-3xl font-bold">{config.configName}</h1>
              {config.isDefault && <Badge variant="default">Default</Badge>}
              {!config.isActive && <Badge variant="destructive">Inactive</Badge>}
            </div>
            <p className="text-gray-600 mt-1">{config.description || 'No description'}</p>
          </div>
        </div>

        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={handleDuplicate}
          >
            <Copy className="h-4 w-4 mr-2" />
            Duplicate
          </Button>
          <Button
            variant="outline"
            onClick={() => navigate(`/admin/tax-configurations/${id}/edit`)}
          >
            <Edit className="h-4 w-4 mr-2" />
            Edit
          </Button>
          <Button
            variant="outline"
            onClick={handleDelete}
            className="text-red-600 hover:text-red-700"
          >
            <Trash2 className="h-4 w-4 mr-2" />
            Deactivate
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-gray-500">Jurisdiction</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{config.jurisdiction}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-gray-500">Tax Type</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold capitalize">
              {config.taxType.replace('_', ' ')}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-gray-500">Status</CardTitle>
          </CardHeader>
          <CardContent>
            <Badge
              variant={config.isActive ? 'success' : 'secondary'}
              className="text-lg px-4 py-2"
            >
              {config.isActive ? 'Active' : 'Inactive'}
            </Badge>
          </CardContent>
        </Card>
      </div>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Configuration Details</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <p className="text-sm text-gray-500 mb-1">Configuration ID</p>
              <div className="flex items-center gap-2">
                <p className="font-mono text-sm">{config.id}</p>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => copyToClipboard(config.id)}
                >
                  <Copy className="h-3 w-3" />
                </Button>
              </div>
            </div>

            <div>
              <p className="text-sm text-gray-500 mb-1">Currency</p>
              <p className="font-semibold">{config.currency}</p>
            </div>

            <div>
              <p className="text-sm text-gray-500 mb-1">Calculation Method</p>
              <p className="font-semibold capitalize">{config.calculationMethod}</p>
            </div>

            <div>
              <p className="text-sm text-gray-500 mb-1">Effective From</p>
              <p className="font-semibold">
                {new Date(config.effectiveFrom).toLocaleDateString('en-US', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </p>
            </div>

            <div>
              <p className="text-sm text-gray-500 mb-1">Effective To</p>
              <p className="font-semibold">
                {config.effectiveTo
                  ? new Date(config.effectiveTo).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })
                  : 'Currently Active'}
              </p>
            </div>

            <div>
              <p className="text-sm text-gray-500 mb-1">Default Configuration</p>
              <Badge variant={config.isDefault ? 'default' : 'secondary'}>
                {config.isDefault ? 'Yes' : 'No'}
              </Badge>
            </div>

            {config.regulatoryReference && (
              <div className="md:col-span-2">
                <p className="text-sm text-gray-500 mb-1">Regulatory Reference</p>
                <p className="font-semibold">{config.regulatoryReference}</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Tax Brackets ({config.taxBrackets?.length || 0})</CardTitle>
          <CardDescription>
            Progressive tax brackets for {config.configName}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {config.taxBrackets && config.taxBrackets.length > 0 ? (
            <div className="space-y-4">
              {config.taxBrackets.map((bracket, index) => (
                <Card key={index} className="border-2">
                  <CardContent className="pt-6">
                    <div className="flex justify-between items-start mb-4">
                      <h4 className="font-semibold text-lg">Bracket {index + 1}</h4>
                      <Badge variant="outline">
                        {(bracket.rate * 100).toFixed(1)}% Tax Rate
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-4">
                      <div>
                        <p className="text-xs text-gray-500 mb-1">Min Amount</p>
                        <p className="font-semibold">
                          {config.currency} {bracket.min.toLocaleString()}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-gray-500 mb-1">Max Amount</p>
                        <p className="font-semibold">
                          {bracket.max !== null
                            ? `${config.currency} ${bracket.max.toLocaleString()}`
                            : '∞ (No Limit)'}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-gray-500 mb-1">Tax Rate</p>
                        <p className="font-semibold">{(bracket.rate * 100).toFixed(2)}%</p>
                      </div>

                      <div>
                        <p className="text-xs text-gray-500 mb-1">Base Amount</p>
                        <p className="font-semibold">
                          {config.currency} {bracket.baseAmount.toLocaleString()}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-gray-500 mb-1">Threshold</p>
                        <p className="font-semibold">
                          {config.currency} {bracket.threshold.toLocaleString()}
                        </p>
                      </div>
                    </div>

                    <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
                      <p className="text-sm">
                        <strong>Tax Formula:</strong> If taxable income is between{' '}
                        <span className="font-mono">
                          {config.currency} {bracket.min.toLocaleString()}
                        </span>{' '}
                        and{' '}
                        <span className="font-mono">
                          {bracket.max !== null
                            ? `${config.currency} ${bracket.max.toLocaleString()}`
                            : '∞'}
                        </span>
                        , then:
                      </p>
                      <p className="font-mono text-sm mt-2 ml-4">
                        Tax = {config.currency} {bracket.baseAmount.toLocaleString()} +{' '}
                        {(bracket.rate * 100).toFixed(1)}% × (Income - {config.currency}{' '}
                        {bracket.threshold.toLocaleString()})
                      </p>
                    </div>

                    {/* Example calculation */}
                    {bracket.max !== null && (
                      <div className="mt-4 p-3 bg-gray-50 rounded text-sm">
                        <p className="font-semibold mb-2">Example Calculation:</p>
                        <p>
                          For income of {config.currency} {bracket.max.toLocaleString()}:
                        </p>
                        <p className="font-mono mt-1">
                          Tax = {config.currency} {bracket.baseAmount.toLocaleString()} +{' '}
                          {(bracket.rate * 100).toFixed(1)}% × ({config.currency}{' '}
                          {bracket.max.toLocaleString()} - {config.currency}{' '}
                          {bracket.threshold.toLocaleString()})
                        </p>
                        <p className="font-mono">
                          = {config.currency} {bracket.baseAmount.toLocaleString()} +{' '}
                          {(bracket.rate * 100).toFixed(1)}% × {config.currency}{' '}
                          {(bracket.max - bracket.threshold).toLocaleString()}
                        </p>
                        <p className="font-mono font-semibold">
                          = {config.currency}{' '}
                          {(
                            bracket.baseAmount +
                            (bracket.max - bracket.threshold) * bracket.rate
                          ).toLocaleString()}
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <p className="text-gray-500 text-center py-8">No tax brackets defined</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Audit Information</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-gray-500 mb-1">Created At</p>
              <p className="font-semibold">
                {new Date(config.createdAt).toLocaleString('en-US', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>
            </div>

            <div>
              <p className="text-gray-500 mb-1">Last Updated</p>
              <p className="font-semibold">
                {new Date(config.updatedAt).toLocaleString('en-US', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>
            </div>

            {config.createdBy && (
              <div>
                <p className="text-gray-500 mb-1">Created By</p>
                <p className="font-semibold">{config.createdBy}</p>
              </div>
            )}

            {config.updatedBy && (
              <div>
                <p className="text-gray-500 mb-1">Updated By</p>
                <p className="font-semibold">{config.updatedBy}</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

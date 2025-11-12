// pages/admin/TaxConfigurations.tsx
/**
 * Tax Configuration Management Page
 * Allows administrators to view and manage tax configurations for different jurisdictions
 */

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PlusCircle, Edit, Trash2, Eye } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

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
  taxBrackets: any[];
}

export default function TaxConfigurationsPage() {
  const navigate = useNavigate();
  const [configs, setConfigs] = useState<TaxConfiguration[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState({
    jurisdiction: 'all',
    taxType: 'all',
  });

  useEffect(() => {
    fetchConfigs();
  }, [filter]);

  const fetchConfigs = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filter.jurisdiction !== 'all') params.append('jurisdiction', filter.jurisdiction);
      if (filter.taxType !== 'all') params.append('taxType', filter.taxType);

      const response = await fetch(`/api/admin/tax-configurations?${params}`);
      const data = await response.json();

      if (data.success) {
        setConfigs(data.data);
      }
    } catch (error) {
      console.error('Error fetching tax configurations:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to deactivate this configuration?')) return;

    try {
      const response = await fetch(`/api/admin/tax-configurations/${id}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        fetchConfigs();
      }
    } catch (error) {
      console.error('Error deleting configuration:', error);
    }
  };

  return (
    <div className="container mx-auto py-8 px-4">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold">Tax Configurations</h1>
          <p className="text-gray-600 mt-2">Manage PAYE, NSSF, and WHT configurations for different jurisdictions</p>
        </div>
        <div className="flex gap-3">
          <Button
            variant="outline"
            onClick={() => navigate('/admin/tax-management')}
          >
            Back to Dashboard
          </Button>
          <Button
            onClick={() => navigate('/admin/tax-configurations/new')}
            className="bg-blue-600 hover:bg-blue-700"
          >
            <PlusCircle className="mr-2 h-4 w-4" />
            New Configuration
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="mb-6">
        <CardContent className="pt-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium mb-2">Jurisdiction</label>
              <select
                value={filter.jurisdiction}
                onChange={(e) => setFilter({ ...filter, jurisdiction: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              >
                <option value="all">All Jurisdictions</option>
                <option value="UG">Uganda</option>
                <option value="KE">Kenya</option>
                <option value="RW">Rwanda</option>
                <option value="TZ">Tanzania</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Tax Type</label>
              <select
                value={filter.taxType}
                onChange={(e) => setFilter({ ...filter, taxType: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              >
                <option value="all">All Types</option>
                <option value="income_tax">Income Tax (PAYE)</option>
                <option value="social_security">Social Security</option>
                <option value="withholding_tax">Withholding Tax</option>
              </select>
            </div>
            <div className="flex items-end">
              <Button
                onClick={fetchConfigs}
                variant="outline"
                className="w-full"
              >
                Apply Filters
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Configurations List */}
      {loading ? (
        <div className="text-center py-12">
          <p className="text-gray-500">Loading configurations...</p>
        </div>
      ) : configs.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-gray-500 mb-4">No configurations found</p>
            <Button onClick={() => navigate('/admin/tax-configurations/new')}>
              Create First Configuration
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {configs.map((config) => (
            <Card key={config.id} className="hover:shadow-lg transition-shadow">
              <CardHeader>
                <div className="flex justify-between items-start">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      {config.configName}
                      {config.isDefault && (
                        <Badge variant="default">Default</Badge>
                      )}
                      {!config.isActive && (
                        <Badge variant="destructive">Inactive</Badge>
                      )}
                    </CardTitle>
                    <CardDescription className="mt-2">
                      {config.description || 'No description provided'}
                    </CardDescription>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => navigate(`/admin/tax-configurations/${config.id}`)}
                    >
                      <Eye className="h-4 w-4 mr-1" />
                      View
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => navigate(`/admin/tax-configurations/${config.id}/edit`)}
                    >
                      <Edit className="h-4 w-4 mr-1" />
                      Edit
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDelete(config.id)}
                      className="text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4 mr-1" />
                      Delete
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                  <div>
                    <p className="text-gray-500">Jurisdiction</p>
                    <p className="font-semibold">{config.jurisdiction}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Type</p>
                    <p className="font-semibold capitalize">{config.taxType.replace('_', ' ')}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Currency</p>
                    <p className="font-semibold">{config.currency}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Method</p>
                    <p className="font-semibold capitalize">{config.calculationMethod}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Effective From</p>
                    <p className="font-semibold">
                      {new Date(config.effectiveFrom).toLocaleDateString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-500">Effective To</p>
                    <p className="font-semibold">
                      {config.effectiveTo
                        ? new Date(config.effectiveTo).toLocaleDateString()
                        : 'Active'}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-500">Tax Brackets</p>
                    <p className="font-semibold">{config.taxBrackets?.length || 0} brackets</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Status</p>
                    <Badge variant={config.isActive ? 'success' : 'secondary'}>
                      {config.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

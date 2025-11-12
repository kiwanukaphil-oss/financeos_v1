// pages/admin/SocialSecurityConfigurations.tsx
/**
 * Social Security Configuration List Page
 * Displays and manages NSSF/NHIF configurations
 */

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Building2, PlusCircle, Edit, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface SocialSecurityConfiguration {
  id: string;
  jurisdiction: string;
  schemeName: string;
  employeeRate: number;
  employerRate: number;
  calculationBase: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
  hasSalaryCap: boolean;
  salaryCap: number | null;
  hasMinimumContribution: boolean;
  minimumContribution: number | null;
  hasMaximumContribution: boolean;
  maximumContribution: number | null;
  currency: string;
}

export default function SocialSecurityConfigurationsPage() {
  const navigate = useNavigate();
  const [configs, setConfigs] = useState<SocialSecurityConfiguration[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState({
    jurisdiction: 'all',
    schemeName: 'all',
  });

  useEffect(() => {
    fetchConfigs();
  }, [filter]);

  const fetchConfigs = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filter.jurisdiction !== 'all') params.append('jurisdiction', filter.jurisdiction);
      if (filter.schemeName !== 'all') params.append('schemeName', filter.schemeName);

      const response = await fetch(`/api/admin/social-security-configurations?${params}`);
      const data = await response.json();

      if (data.success) {
        setConfigs(data.data);
      }
    } catch (error) {
      console.error('Error fetching social security configurations:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to deactivate this configuration?')) return;

    try {
      const response = await fetch(`/api/admin/social-security-configurations/${id}`, {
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
          <div className="flex items-center gap-3 mb-2">
            <Building2 className="h-8 w-8 text-green-600" />
            <h1 className="text-3xl font-bold">Social Security Configurations</h1>
          </div>
          <p className="text-gray-600">Manage NSSF, NHIF, and other social security contributions</p>
        </div>
        <div className="flex gap-3">
          <Button
            variant="outline"
            onClick={() => navigate('/admin/tax-management')}
          >
            Back to Dashboard
          </Button>
          <Button
            onClick={() => navigate('/admin/social-security-configurations/new')}
            className="bg-green-600 hover:bg-green-700"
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
                <option value="NG">Nigeria</option>
                <option value="GH">Ghana</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Scheme Name</label>
              <select
                value={filter.schemeName}
                onChange={(e) => setFilter({ ...filter, schemeName: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
              >
                <option value="all">All Schemes</option>
                <option value="NSSF">NSSF</option>
                <option value="NHIF">NHIF</option>
                <option value="Pension">Pension</option>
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
            <Building2 className="h-16 w-16 mx-auto mb-4 text-gray-300" />
            <p className="text-gray-500 mb-4">No configurations found</p>
            <Button onClick={() => navigate('/admin/social-security-configurations/new')}>
              Create First Configuration
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {configs.map((config) => (
            <Card key={config.id} className="border-l-4 border-l-green-500 hover:shadow-lg transition-shadow">
              <CardHeader>
                <div className="flex justify-between items-start">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      {config.schemeName} - {config.jurisdiction}
                      {config.isActive ? (
                        <Badge className="bg-green-100 text-green-800">Active</Badge>
                      ) : (
                        <Badge variant="secondary">Inactive</Badge>
                      )}
                    </CardTitle>
                    <CardDescription className="mt-2">
                      Employee: {(Number(config.employeeRate) * 100).toFixed(1)}% |
                      Employer: {(Number(config.employerRate) * 100).toFixed(1)}% |
                      Total: {((Number(config.employeeRate) + Number(config.employerRate)) * 100).toFixed(1)}%
                    </CardDescription>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => navigate(`/admin/social-security-configurations/${config.id}/edit`)}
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
                <div className="grid grid-cols-2 md:grid-cols-5 gap-4 text-sm">
                  <div>
                    <p className="text-gray-500">Calculation Base</p>
                    <p className="font-semibold capitalize">{config.calculationBase.replace('_', ' ')}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Salary Cap</p>
                    <p className="font-semibold">
                      {config.hasSalaryCap && config.salaryCap
                        ? `${config.currency} ${config.salaryCap.toLocaleString()}`
                        : 'None'}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-500">Max Contribution</p>
                    <p className="font-semibold">
                      {config.hasMaximumContribution && config.maximumContribution
                        ? `${config.currency} ${config.maximumContribution.toLocaleString()}`
                        : 'None'}
                    </p>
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
                        : 'Present'}
                    </p>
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

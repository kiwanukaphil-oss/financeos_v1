// pages/admin/TaxManagementDashboard.tsx
/**
 * Unified Tax Management Dashboard
 * World-class UX for managing all tax configurations (PAYE, NSSF, WHT) across jurisdictions
 */

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DollarSign,
  Building2,
  FileText,
  Plus,
  Calculator,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Eye,
  Edit
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getAuthHeaders } from '../../services/api';

interface TaxConfigSummary {
  paye: {
    exists: boolean;
    config?: any;
    status: 'active' | 'inactive' | 'fallback' | 'expiring';
  };
  nssf: {
    exists: boolean;
    config?: any;
    status: 'active' | 'inactive' | 'fallback' | 'expiring';
  };
  wht: {
    exists: boolean;
    config?: any;
    status: 'active' | 'inactive' | 'fallback' | 'expiring';
  };
}

interface Jurisdiction {
  code: string;
  name: string;
  currency: string;
  flag: string;
}

export default function TaxManagementDashboard() {
  const navigate = useNavigate();
  const [jurisdictions, setJurisdictions] = useState<Jurisdiction[]>([]);
  const [selectedJurisdiction, setSelectedJurisdiction] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [configs, setConfigs] = useState<Record<string, TaxConfigSummary>>({});

  useEffect(() => {
    loadJurisdictions();
  }, []);

  useEffect(() => {
    if (jurisdictions.length > 0) {
      loadAllConfigurations();
    }
  }, [jurisdictions]);

  const loadJurisdictions = async () => {
    try {
      const response = await fetch('/api/admin/jurisdictions/active', {
        headers: getAuthHeaders()
      });
      const data = await response.json();

      if (data.success) {
        // Map API response to component interface
        const mappedJurisdictions = data.jurisdictions.map((j: any) => ({
          code: j.code,
          name: j.name,
          currency: j.defaultCurrency,
          flag: j.flagEmoji || '🌍',
        }));

        setJurisdictions(mappedJurisdictions);

        // Set first jurisdiction as selected by default
        if (mappedJurisdictions.length > 0) {
          setSelectedJurisdiction(mappedJurisdictions[0].code);
        }
      }
    } catch (error) {
      console.error('Error loading jurisdictions:', error);
    }
  };

  const loadAllConfigurations = async () => {
    setLoading(true);
    try {
      const configData: Record<string, TaxConfigSummary> = {};

      // Load configurations for each jurisdiction
      for (const jurisdiction of jurisdictions) {
        configData[jurisdiction.code] = await loadJurisdictionConfigs(jurisdiction.code);
      }

      setConfigs(configData);
    } catch (error) {
      console.error('Error loading configurations:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadJurisdictionConfigs = async (jurisdiction: string): Promise<TaxConfigSummary> => {
    try {
      // Load PAYE configuration
      const payeRes = await fetch(`/api/admin/tax-configurations?jurisdiction=${jurisdiction}&taxType=income_tax`, {
        headers: getAuthHeaders()
      });
      const payeData = await payeRes.json();
      const payeConfig = payeData.success && payeData.data.length > 0 ? payeData.data[0] : null;

      // Load NSSF configuration
      const nssfRes = await fetch(`/api/admin/social-security-configurations?jurisdiction=${jurisdiction}`, {
        headers: getAuthHeaders()
      });
      const nssfData = await nssfRes.json();
      const nssfConfig = nssfData.success && nssfData.data.length > 0 ? nssfData.data[0] : null;

      // Load WHT configuration
      const whtRes = await fetch(`/api/admin/withholding-tax-configurations?jurisdiction=${jurisdiction}`, {
        headers: getAuthHeaders()
      });
      const whtData = await whtRes.json();
      const whtConfig = whtData.success && whtData.data.length > 0 ? whtData.data[0] : null;

      return {
        paye: {
          exists: !!payeConfig,
          config: payeConfig,
          status: payeConfig?.isActive ? getConfigStatus(payeConfig) : 'fallback',
        },
        nssf: {
          exists: !!nssfConfig,
          config: nssfConfig,
          status: nssfConfig?.isActive ? getConfigStatus(nssfConfig) : 'fallback',
        },
        wht: {
          exists: !!whtConfig,
          config: whtConfig,
          status: whtConfig?.isActive ? getConfigStatus(whtConfig) : 'fallback',
        },
      };
    } catch (error) {
      console.error(`Error loading configs for ${jurisdiction}:`, error);
      return {
        paye: { exists: false, status: 'fallback' },
        nssf: { exists: false, status: 'fallback' },
        wht: { exists: false, status: 'fallback' },
      };
    }
  };

  const getConfigStatus = (config: any): 'active' | 'inactive' | 'expiring' => {
    if (!config.isActive) return 'inactive';

    if (config.effectiveTo) {
      const daysUntilExpiry = Math.ceil(
        (new Date(config.effectiveTo).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24)
      );
      if (daysUntilExpiry <= 30) return 'expiring';
    }

    return 'active';
  };

  const getStatusBadge = (status: 'active' | 'inactive' | 'fallback' | 'expiring') => {
    switch (status) {
      case 'active':
        return <Badge className="bg-green-100 text-green-800 border-green-300"><CheckCircle2 className="h-3 w-3 mr-1" />Active</Badge>;
      case 'expiring':
        return <Badge className="bg-yellow-100 text-yellow-800 border-yellow-300"><AlertTriangle className="h-3 w-3 mr-1" />Expiring Soon</Badge>;
      case 'inactive':
        return <Badge className="bg-gray-100 text-gray-800 border-gray-300"><XCircle className="h-3 w-3 mr-1" />Inactive</Badge>;
      case 'fallback':
        return <Badge className="bg-red-100 text-red-800 border-red-300"><RefreshCw className="h-3 w-3 mr-1" />Using Fallback</Badge>;
    }
  };

  const selectedJurisdictionData = jurisdictions.find(j => j.code === selectedJurisdiction);
  const currentConfigs = configs[selectedJurisdiction];

  return (
    <div className="container mx-auto py-8 px-4">
      {/* Header */}
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold">Tax Configuration Management</h1>
          <p className="text-gray-600 mt-2">
            Manage PAYE, NSSF, and WHT configurations across all jurisdictions
          </p>
        </div>
        <div className="flex gap-3">
          <Button
            variant="outline"
            onClick={() => navigate('/admin/tax-calculator')}
            className="flex items-center gap-2"
          >
            <Calculator className="h-4 w-4" />
            Tax Calculator
          </Button>
          <Button
            onClick={() => navigate('/admin/tax-configurations/new')}
            className="bg-blue-600 hover:bg-blue-700 flex items-center gap-2"
          >
            <Plus className="h-4 w-4" />
            New Configuration
          </Button>
        </div>
      </div>

      {/* Jurisdiction Selector */}
      <Card className="mb-6">
        <CardContent className="pt-6">
          <div className="flex items-center gap-2 mb-4">
            <span className="text-sm font-medium text-gray-700">Select Jurisdiction:</span>
          </div>
          <div className="flex flex-wrap gap-3">
            {jurisdictions.map((jurisdiction) => {
              const isSelected = selectedJurisdiction === jurisdiction.code;
              const hasConfigs = configs[jurisdiction.code];
              const allConfigured = hasConfigs?.paye.exists && hasConfigs?.nssf.exists && hasConfigs?.wht.exists;
              const partialConfigured = hasConfigs && (hasConfigs.paye.exists || hasConfigs.nssf.exists || hasConfigs.wht.exists);

              return (
                <button
                  key={jurisdiction.code}
                  onClick={() => setSelectedJurisdiction(jurisdiction.code)}
                  className={`
                    relative px-6 py-4 rounded-lg border-2 transition-all
                    ${isSelected
                      ? 'border-blue-500 bg-blue-50 shadow-md'
                      : 'border-gray-200 hover:border-gray-300 bg-white'
                    }
                  `}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-3xl">{jurisdiction.flag}</span>
                    <div className="text-left">
                      <div className="font-semibold text-gray-900">{jurisdiction.name}</div>
                      <div className="text-xs text-gray-500">{jurisdiction.code} • {jurisdiction.currency}</div>
                    </div>
                  </div>
                  {/* Configuration Status Indicator */}
                  {hasConfigs && (
                    <div className="absolute -top-2 -right-2">
                      {allConfigured ? (
                        <div className="h-6 w-6 rounded-full bg-green-500 border-2 border-white flex items-center justify-center">
                          <CheckCircle2 className="h-4 w-4 text-white" />
                        </div>
                      ) : partialConfigured ? (
                        <div className="h-6 w-6 rounded-full bg-yellow-500 border-2 border-white flex items-center justify-center">
                          <AlertTriangle className="h-4 w-4 text-white" />
                        </div>
                      ) : (
                        <div className="h-6 w-6 rounded-full bg-red-500 border-2 border-white flex items-center justify-center">
                          <XCircle className="h-4 w-4 text-white" />
                        </div>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Configuration Cards */}
      {loading ? (
        <div className="text-center py-12">
          <RefreshCw className="h-8 w-8 animate-spin mx-auto mb-4 text-gray-400" />
          <p className="text-gray-500">Loading configurations...</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-2xl font-bold">
              {selectedJurisdictionData?.flag} {selectedJurisdictionData?.name} Tax Configurations
            </h2>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate(`/admin/tax-preview?jurisdiction=${selectedJurisdiction}`)}
              className="flex items-center gap-2"
            >
              <Eye className="h-4 w-4" />
              Preview All
            </Button>
          </div>

          {/* PAYE Card */}
          <Card className="border-l-4 border-l-indigo-500 hover:shadow-lg transition-shadow">
            <CardHeader>
              <div className="flex justify-between items-start">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-lg bg-indigo-100 flex items-center justify-center">
                    <DollarSign className="h-6 w-6 text-indigo-600" />
                  </div>
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      PAYE (Income Tax)
                      {currentConfigs?.paye && getStatusBadge(currentConfigs.paye.status)}
                    </CardTitle>
                    <CardDescription className="mt-1">
                      {currentConfigs?.paye.exists
                        ? currentConfigs.paye.config.configName
                        : 'No configuration found - Using system fallback'
                      }
                    </CardDescription>
                  </div>
                </div>
                <div className="flex gap-2">
                  {currentConfigs?.paye.exists ? (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navigate(`/admin/tax-configurations/${currentConfigs.paye.config.id}`)}
                      >
                        <Eye className="h-4 w-4 mr-1" />
                        View
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navigate(`/admin/tax-configurations/${currentConfigs.paye.config.id}/edit`)}
                      >
                        <Edit className="h-4 w-4 mr-1" />
                        Edit
                      </Button>
                    </>
                  ) : (
                    <Button
                      variant="default"
                      size="sm"
                      onClick={() => navigate(`/admin/tax-configurations/new?jurisdiction=${selectedJurisdiction}&taxType=income_tax`)}
                      className="bg-indigo-600 hover:bg-indigo-700"
                    >
                      <Plus className="h-4 w-4 mr-1" />
                      Create Config
                    </Button>
                  )}
                </div>
              </div>
            </CardHeader>
            {currentConfigs?.paye.exists && (
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                  <div>
                    <p className="text-gray-500">Method</p>
                    <p className="font-semibold capitalize">{currentConfigs.paye.config.calculationMethod}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Tax Brackets</p>
                    <p className="font-semibold">{currentConfigs.paye.config.taxBrackets?.length || 0} brackets</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Effective From</p>
                    <p className="font-semibold">
                      {new Date(currentConfigs.paye.config.effectiveFrom).toLocaleDateString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-500">Effective To</p>
                    <p className="font-semibold">
                      {currentConfigs.paye.config.effectiveTo
                        ? new Date(currentConfigs.paye.config.effectiveTo).toLocaleDateString()
                        : 'Present'
                      }
                    </p>
                  </div>
                </div>
              </CardContent>
            )}
          </Card>

          {/* NSSF Card */}
          <Card className="border-l-4 border-l-green-500 hover:shadow-lg transition-shadow">
            <CardHeader>
              <div className="flex justify-between items-start">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-lg bg-green-100 flex items-center justify-center">
                    <Building2 className="h-6 w-6 text-green-600" />
                  </div>
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      NSSF (Social Security)
                      {currentConfigs?.nssf && getStatusBadge(currentConfigs.nssf.status)}
                    </CardTitle>
                    <CardDescription className="mt-1">
                      {currentConfigs?.nssf.exists
                        ? currentConfigs.nssf.config.schemeName || 'Social Security Configuration'
                        : 'No configuration found - Using system fallback'
                      }
                    </CardDescription>
                  </div>
                </div>
                <div className="flex gap-2">
                  {currentConfigs?.nssf.exists ? (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navigate(`/admin/social-security-configurations/${currentConfigs.nssf.config.id}`)}
                      >
                        <Eye className="h-4 w-4 mr-1" />
                        View
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navigate(`/admin/social-security-configurations/${currentConfigs.nssf.config.id}/edit`)}
                      >
                        <Edit className="h-4 w-4 mr-1" />
                        Edit
                      </Button>
                    </>
                  ) : (
                    <Button
                      variant="default"
                      size="sm"
                      onClick={() => navigate(`/admin/social-security-configurations/new?jurisdiction=${selectedJurisdiction}`)}
                      className="bg-green-600 hover:bg-green-700"
                    >
                      <Plus className="h-4 w-4 mr-1" />
                      Create Config
                    </Button>
                  )}
                </div>
              </div>
            </CardHeader>
            {currentConfigs?.nssf.exists && (
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                  <div>
                    <p className="text-gray-500">Employee Rate</p>
                    <p className="font-semibold">{(currentConfigs.nssf.config.employeeRate * 100).toFixed(1)}%</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Employer Rate</p>
                    <p className="font-semibold">{(currentConfigs.nssf.config.employerRate * 100).toFixed(1)}%</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Salary Cap</p>
                    <p className="font-semibold">
                      {currentConfigs.nssf.config.hasSalaryCap && currentConfigs.nssf.config.salaryCap
                        ? `${selectedJurisdictionData?.currency} ${currentConfigs.nssf.config.salaryCap.toLocaleString()}`
                        : 'None'
                      }
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-500">Max Contribution</p>
                    <p className="font-semibold">
                      {currentConfigs.nssf.config.hasMaximumContribution && currentConfigs.nssf.config.maximumContribution
                        ? `${selectedJurisdictionData?.currency} ${currentConfigs.nssf.config.maximumContribution.toLocaleString()}`
                        : 'None'
                      }
                    </p>
                  </div>
                </div>
              </CardContent>
            )}
          </Card>

          {/* WHT Card */}
          <Card className="border-l-4 border-l-orange-500 hover:shadow-lg transition-shadow">
            <CardHeader>
              <div className="flex justify-between items-start">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-lg bg-orange-100 flex items-center justify-center">
                    <FileText className="h-6 w-6 text-orange-600" />
                  </div>
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      WHT (Withholding Tax)
                      {currentConfigs?.wht && getStatusBadge(currentConfigs.wht.status)}
                    </CardTitle>
                    <CardDescription className="mt-1">
                      {currentConfigs?.wht.exists
                        ? `${currentConfigs.wht.config.whtType} - ${(currentConfigs.wht.config.whtRate * 100).toFixed(1)}%`
                        : 'No configuration found - Using system fallback'
                      }
                    </CardDescription>
                  </div>
                </div>
                <div className="flex gap-2">
                  {currentConfigs?.wht.exists ? (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navigate(`/admin/withholding-tax-configurations/${currentConfigs.wht.config.id}`)}
                      >
                        <Eye className="h-4 w-4 mr-1" />
                        View
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navigate(`/admin/withholding-tax-configurations/${currentConfigs.wht.config.id}/edit`)}
                      >
                        <Edit className="h-4 w-4 mr-1" />
                        Edit
                      </Button>
                    </>
                  ) : (
                    <Button
                      variant="default"
                      size="sm"
                      onClick={() => navigate(`/admin/withholding-tax-configurations/new?jurisdiction=${selectedJurisdiction}`)}
                      className="bg-orange-600 hover:bg-orange-700"
                    >
                      <Plus className="h-4 w-4 mr-1" />
                      Create Config
                    </Button>
                  )}
                </div>
              </div>
            </CardHeader>
            {currentConfigs?.wht.exists && (
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                  <div>
                    <p className="text-gray-500">WHT Type</p>
                    <p className="font-semibold capitalize">{currentConfigs.wht.config.whtType.replace('_', ' ')}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Rate</p>
                    <p className="font-semibold">{(currentConfigs.wht.config.whtRate * 100).toFixed(1)}%</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Calculation Base</p>
                    <p className="font-semibold capitalize">{currentConfigs.wht.config.calculationBase.replace('_', ' ')}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Exemption Threshold</p>
                    <p className="font-semibold">
                      {currentConfigs.wht.config.hasExemptionThreshold && currentConfigs.wht.config.exemptionThreshold
                        ? `${selectedJurisdictionData?.currency} ${currentConfigs.wht.config.exemptionThreshold.toLocaleString()}`
                        : 'None'
                      }
                    </p>
                  </div>
                </div>
              </CardContent>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

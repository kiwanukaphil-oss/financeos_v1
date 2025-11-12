// pages/admin/TaxCalculator.tsx
/**
 * Interactive Tax Calculator & Preview Tool
 * Allows testing tax calculations for different scenarios before applying configurations
 */

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calculator, Download, ArrowLeft, DollarSign, Building2, FileText } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface TaxBreakdown {
  grossSalary: number;
  nssf: number;
  taxableIncome: number;
  paye: {
    total: number;
    brackets: Array<{
      min: number;
      max: number | null;
      rate: number;
      taxAmount: number;
    }>;
  };
  wht: number;
  otherDeductions: number;
  netPay: number;
  effectiveTaxRate: number;
  takeHomePercentage: number;
}

export default function TaxCalculator() {
  const navigate = useNavigate();
  const [jurisdiction, setJurisdiction] = useState('UG');
  const [employmentType, setEmploymentType] = useState<'full_time' | 'contractor'>('full_time');
  const [grossSalary, setGrossSalary] = useState(3000000);
  const [otherDeductions, setOtherDeductions] = useState(0);
  const [loading, setLoading] = useState(false);
  const [breakdown, setBreakdown] = useState<TaxBreakdown | null>(null);
  const [configs, setConfigs] = useState<any>({});

  const currencies: Record<string, string> = {
    UG: 'UGX',
    KE: 'KES',
    RW: 'RWF',
    TZ: 'TZS',
    NG: 'NGN',
    GH: 'GHS',
  };

  useEffect(() => {
    loadConfigurations();
  }, [jurisdiction]);

  useEffect(() => {
    if (configs.paye || configs.nssf || configs.wht) {
      calculateBreakdown();
    }
  }, [grossSalary, employmentType, otherDeductions, configs]);

  const loadConfigurations = async () => {
    setLoading(true);
    try {
      // Load PAYE config
      const payeRes = await fetch(`/api/admin/tax-configurations?jurisdiction=${jurisdiction}&taxType=income_tax`);
      const payeData = await payeRes.json();

      // Load NSSF config
      const nssfRes = await fetch(`/api/admin/social-security-configurations?jurisdiction=${jurisdiction}`);
      const nssfData = await nssfRes.json();

      // Load WHT config
      const whtRes = await fetch(`/api/admin/withholding-tax-configurations?jurisdiction=${jurisdiction}&whtType=contractors`);
      const whtData = await whtRes.json();

      setConfigs({
        paye: payeData.success && payeData.data.length > 0 ? payeData.data[0] : null,
        nssf: nssfData.success && nssfData.data.length > 0 ? nssfData.data[0] : null,
        wht: whtData.success && whtData.data.length > 0 ? whtData.data[0] : null,
      });
    } catch (error) {
      console.error('Error loading configurations:', error);
    } finally {
      setLoading(false);
    }
  };

  const calculateBreakdown = () => {
    if (employmentType === 'contractor') {
      calculateContractorBreakdown();
    } else {
      calculateEmployeeBreakdown();
    }
  };

  const calculateEmployeeBreakdown = () => {
    let nssf = 0;
    let taxableIncome = grossSalary;

    // Calculate NSSF
    if (configs.nssf) {
      let nssfBase = grossSalary;

      // Apply salary cap if exists
      if (configs.nssf.hasSalaryCap && configs.nssf.salaryCap) {
        nssfBase = Math.min(nssfBase, configs.nssf.salaryCap);
      }

      nssf = nssfBase * configs.nssf.employeeRate;

      // Apply maximum contribution if exists
      if (configs.nssf.hasMaximumContribution && configs.nssf.maximumContribution) {
        nssf = Math.min(nssf, configs.nssf.maximumContribution);
      }

      // Apply minimum contribution if exists
      if (configs.nssf.hasMinimumContribution && configs.nssf.minimumContribution) {
        nssf = Math.max(nssf, configs.nssf.minimumContribution);
      }

      taxableIncome -= nssf;
    } else {
      // Fallback: 5% NSSF
      nssf = grossSalary * 0.05;
      taxableIncome -= nssf;
    }

    // Calculate PAYE
    let payeTotal = 0;
    const payeBrackets: any[] = [];

    if (configs.paye && configs.paye.taxBrackets) {
      let remainingIncome = taxableIncome;

      for (const bracket of configs.paye.taxBrackets) {
        if (remainingIncome <= 0) break;

        const bracketMin = bracket.min || bracket.threshold;
        const bracketMax = bracket.max;

        if (remainingIncome > bracketMin) {
          const taxableInBracket = bracketMax
            ? Math.min(remainingIncome - bracketMin, bracketMax - bracketMin)
            : remainingIncome - bracketMin;

          const bracketTax = bracket.baseAmount + (taxableInBracket * bracket.rate);

          payeBrackets.push({
            min: bracketMin,
            max: bracketMax,
            rate: bracket.rate,
            taxAmount: bracketTax,
          });

          payeTotal = bracket.baseAmount + (remainingIncome - bracket.threshold) * bracket.rate;
        }
      }
    } else {
      // Fallback: Progressive tax
      if (taxableIncome > 410000) {
        payeTotal = 30000 + (taxableIncome - 410000) * 0.3;
      } else if (taxableIncome > 335000) {
        payeTotal = 15000 + (taxableIncome - 335000) * 0.2;
      } else if (taxableIncome > 235000) {
        payeTotal = (taxableIncome - 235000) * 0.1;
      }
    }

    const netPay = grossSalary - nssf - payeTotal - otherDeductions;
    const effectiveTaxRate = ((nssf + payeTotal) / grossSalary) * 100;
    const takeHomePercentage = (netPay / grossSalary) * 100;

    setBreakdown({
      grossSalary,
      nssf,
      taxableIncome,
      paye: {
        total: payeTotal,
        brackets: payeBrackets,
      },
      wht: 0,
      otherDeductions,
      netPay,
      effectiveTaxRate,
      takeHomePercentage,
    });
  };

  const calculateContractorBreakdown = () => {
    let wht = 0;

    if (configs.wht) {
      // Check exemption threshold
      if (configs.wht.hasExemptionThreshold && configs.wht.exemptionThreshold && grossSalary < configs.wht.exemptionThreshold) {
        wht = 0;
      } else {
        wht = grossSalary * configs.wht.whtRate;
      }
    } else {
      // Fallback: 6% WHT
      wht = grossSalary * 0.06;
    }

    const netPay = grossSalary - wht - otherDeductions;
    const effectiveTaxRate = (wht / grossSalary) * 100;
    const takeHomePercentage = (netPay / grossSalary) * 100;

    setBreakdown({
      grossSalary,
      nssf: 0,
      taxableIncome: grossSalary,
      paye: { total: 0, brackets: [] },
      wht,
      otherDeductions,
      netPay,
      effectiveTaxRate,
      takeHomePercentage,
    });
  };

  const exportPDF = () => {
    alert('PDF export functionality would be implemented here');
  };

  const currency = currencies[jurisdiction] || 'UGX';

  return (
    <div className="container mx-auto py-8 px-4 max-w-6xl">
      <div className="flex items-center gap-4 mb-6">
        <Button variant="outline" onClick={() => navigate('/admin/tax-management')}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-3">
            <Calculator className="h-8 w-8 text-blue-600" />
            Tax Calculator & Preview
          </h1>
          <p className="text-gray-600 mt-1">Test tax calculations before applying configurations</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Input Form */}
        <div className="lg:col-span-1">
          <Card>
            <CardHeader>
              <CardTitle>Calculation Inputs</CardTitle>
              <CardDescription>Enter the details to calculate taxes</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="jurisdiction">Jurisdiction</Label>
                <Select value={jurisdiction} onValueChange={setJurisdiction}>
                  <SelectTrigger id="jurisdiction">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="UG">🇺🇬 Uganda</SelectItem>
                    <SelectItem value="KE">🇰🇪 Kenya</SelectItem>
                    <SelectItem value="RW">🇷🇼 Rwanda</SelectItem>
                    <SelectItem value="TZ">🇹🇿 Tanzania</SelectItem>
                    <SelectItem value="NG">🇳🇬 Nigeria</SelectItem>
                    <SelectItem value="GH">🇬🇭 Ghana</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="employmentType">Employment Type</Label>
                <Select
                  value={employmentType}
                  onValueChange={(value: any) => setEmploymentType(value)}
                >
                  <SelectTrigger id="employmentType">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="full_time">Full-Time Employee</SelectItem>
                    <SelectItem value="contractor">Contractor</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="grossSalary">
                  {employmentType === 'contractor' ? 'Gross Payment' : 'Gross Salary'}
                </Label>
                <Input
                  id="grossSalary"
                  type="number"
                  value={grossSalary}
                  onChange={(e) => setGrossSalary(parseFloat(e.target.value) || 0)}
                  min="0"
                  step="10000"
                />
                <p className="text-xs text-gray-500 mt-1">In {currency}</p>
              </div>

              <div>
                <Label htmlFor="otherDeductions">Other Deductions</Label>
                <Input
                  id="otherDeductions"
                  type="number"
                  value={otherDeductions}
                  onChange={(e) => setOtherDeductions(parseFloat(e.target.value) || 0)}
                  min="0"
                  step="1000"
                />
                <p className="text-xs text-gray-500 mt-1">Savings, loans, insurance, etc.</p>
              </div>

              <Button onClick={calculateBreakdown} className="w-full" disabled={loading}>
                <Calculator className="h-4 w-4 mr-2" />
                {loading ? 'Loading...' : 'Calculate'}
              </Button>
            </CardContent>
          </Card>

          {/* Configuration Status */}
          <Card className="mt-4">
            <CardHeader>
              <CardTitle className="text-sm">Active Configurations</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <DollarSign className="h-3 w-3 text-indigo-600" />
                  PAYE
                </span>
                <span className={configs.paye ? 'text-green-600' : 'text-red-600'}>
                  {configs.paye ? '✓ Configured' : '✗ Using Fallback'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <Building2 className="h-3 w-3 text-green-600" />
                  NSSF
                </span>
                <span className={configs.nssf ? 'text-green-600' : 'text-red-600'}>
                  {configs.nssf ? '✓ Configured' : '✗ Using Fallback'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <FileText className="h-3 w-3 text-orange-600" />
                  WHT
                </span>
                <span className={configs.wht ? 'text-green-600' : 'text-red-600'}>
                  {configs.wht ? '✓ Configured' : '✗ Using Fallback'}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Results */}
        <div className="lg:col-span-2">
          {breakdown ? (
            <div className="space-y-6">
              {/* Summary Card */}
              <Card className="border-2 border-blue-200">
                <CardHeader>
                  <div className="flex justify-between items-start">
                    <div>
                      <CardTitle className="text-2xl">Tax Breakdown</CardTitle>
                      <CardDescription>
                        {employmentType === 'contractor' ? 'Contractor Payment' : 'Full-Time Employee'} • {jurisdiction}
                      </CardDescription>
                    </div>
                    <Button variant="outline" size="sm" onClick={exportPDF}>
                      <Download className="h-4 w-4 mr-2" />
                      Export PDF
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex justify-between items-center p-4 bg-gray-50 rounded-lg">
                      <span className="text-lg font-medium">Gross {employmentType === 'contractor' ? 'Payment' : 'Salary'}:</span>
                      <span className="text-2xl font-bold">{currency} {breakdown.grossSalary.toLocaleString()}</span>
                    </div>

                    {employmentType === 'full_time' && (
                      <>
                        <div className="flex justify-between items-center p-3 bg-green-50 rounded-lg border-l-4 border-green-500">
                          <span className="text-sm">NSSF Contribution ({configs.nssf ? (configs.nssf.employeeRate * 100).toFixed(1) : '5'}%):</span>
                          <span className="font-semibold text-red-600">-{currency} {breakdown.nssf.toLocaleString()}</span>
                        </div>

                        <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                          <span className="text-sm font-medium">Taxable Income:</span>
                          <span className="font-semibold">{currency} {breakdown.taxableIncome.toLocaleString()}</span>
                        </div>

                        <div className="p-4 bg-indigo-50 rounded-lg border-l-4 border-indigo-500">
                          <div className="flex justify-between items-center mb-3">
                            <span className="text-sm font-semibold">PAYE Calculation:</span>
                            <span className="font-bold text-red-600">-{currency} {breakdown.paye.total.toLocaleString()}</span>
                          </div>
                          {breakdown.paye.brackets.length > 0 && (
                            <div className="space-y-2 text-xs">
                              {breakdown.paye.brackets.map((bracket, idx) => (
                                <div key={idx} className="flex justify-between text-gray-700">
                                  <span>
                                    Bracket {idx + 1}: {currency} {bracket.min.toLocaleString()} - {bracket.max ? `${currency} ${bracket.max.toLocaleString()}` : '∞'} @ {(bracket.rate * 100).toFixed(1)}%
                                  </span>
                                  <span>{currency} {bracket.taxAmount.toLocaleString()}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </>
                    )}

                    {employmentType === 'contractor' && (
                      <div className="p-4 bg-orange-50 rounded-lg border-l-4 border-orange-500">
                        <div className="flex justify-between items-center">
                          <span className="text-sm font-semibold">WHT Deduction ({configs.wht ? (configs.wht.whtRate * 100).toFixed(1) : '6'}%):</span>
                          <span className="font-bold text-red-600">-{currency} {breakdown.wht.toLocaleString()}</span>
                        </div>
                      </div>
                    )}

                    {breakdown.otherDeductions > 0 && (
                      <div className="flex justify-between items-center p-3 bg-gray-100 rounded-lg">
                        <span className="text-sm">Other Deductions:</span>
                        <span className="font-semibold text-red-600">-{currency} {breakdown.otherDeductions.toLocaleString()}</span>
                      </div>
                    )}

                    <div className="flex justify-between items-center p-4 bg-green-100 rounded-lg border-2 border-green-500">
                      <span className="text-lg font-bold">NET PAY:</span>
                      <span className="text-2xl font-bold text-green-700">{currency} {breakdown.netPay.toLocaleString()}</span>
                    </div>

                    <div className="grid grid-cols-2 gap-4 pt-4 border-t">
                      <div className="text-center p-3 bg-blue-50 rounded-lg">
                        <p className="text-xs text-gray-600">Effective Tax Rate</p>
                        <p className="text-xl font-bold text-blue-700">{breakdown.effectiveTaxRate.toFixed(1)}%</p>
                      </div>
                      <div className="text-center p-3 bg-green-50 rounded-lg">
                        <p className="text-xs text-gray-600">Take-Home</p>
                        <p className="text-xl font-bold text-green-700">{breakdown.takeHomePercentage.toFixed(1)}%</p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Configuration Details */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Configuration Details</CardTitle>
                  <CardDescription>Tax rules applied to this calculation</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {employmentType === 'full_time' ? (
                    <>
                      <div>
                        <p className="font-semibold text-indigo-700">PAYE Configuration:</p>
                        <p className="text-gray-700 ml-4">
                          {configs.paye ? configs.paye.configName : 'Using default Uganda PAYE brackets'}
                        </p>
                      </div>
                      <div>
                        <p className="font-semibold text-green-700">NSSF Configuration:</p>
                        <p className="text-gray-700 ml-4">
                          {configs.nssf
                            ? `${configs.nssf.schemeName} - Employee: ${(configs.nssf.employeeRate * 100).toFixed(1)}%, Employer: ${(configs.nssf.employerRate * 100).toFixed(1)}%`
                            : 'Using default 5% employee + 10% employer'
                          }
                        </p>
                      </div>
                    </>
                  ) : (
                    <div>
                      <p className="font-semibold text-orange-700">WHT Configuration:</p>
                      <p className="text-gray-700 ml-4">
                        {configs.wht
                          ? `${configs.wht.whtType} - ${(configs.wht.whtRate * 100).toFixed(1)}%`
                          : 'Using default 6% contractor WHT'
                        }
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          ) : (
            <Card className="h-full flex items-center justify-center">
              <CardContent className="text-center py-12">
                <Calculator className="h-16 w-16 mx-auto mb-4 text-gray-300" />
                <p className="text-gray-500">Enter salary details and click Calculate to see the breakdown</p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

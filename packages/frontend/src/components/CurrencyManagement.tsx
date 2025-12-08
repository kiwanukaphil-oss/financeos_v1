// FILE: packages/frontend/src/components/CurrencyManagement.tsx
import React, { useState, useEffect } from "react";
import {
  DollarSign,
  Plus,
  Edit,
  Trash2,
  TrendingUp,
  TrendingDown,
  Calendar,
  Globe,
  AlertCircle,
  CheckCircle,
  X,
  Search,
  Filter,
  ChevronDown,
  ChevronUp,
  Download,
  Upload,
} from "lucide-react";
import { API_URL, getAuthHeaders } from "../services/api";

const API_BASE = `${API_URL}/api`;

interface ExchangeRate {
  id: string;
  fromCurrency: string;
  toCurrency: string;
  period: string;
  rateDate: string;
  rateType: string;
  exchangeRate: string;
  rateSource: string;
  confidenceLevel: string;
  isActive: boolean;
  isOfficial: boolean;
  createdAt: string;
}

interface FormData {
  fromCurrency: string;
  toCurrency: string;
  period: string;
  rateDate: string;
  rateType: string;
  exchangeRate: string;
  rateSource: string;
  confidenceLevel: string;
}

const currencies = [
  { code: "USD", name: "US Dollar", flag: "🇺🇸" },
  { code: "EUR", name: "Euro", flag: "🇪🇺" },
  { code: "GBP", name: "British Pound", flag: "🇬🇧" },
  { code: "UGX", name: "Ugandan Shilling", flag: "🇺🇬" },
  { code: "KES", name: "Kenyan Shilling", flag: "🇰🇪" },
  { code: "JPY", name: "Japanese Yen", flag: "🇯🇵" },
  { code: "CAD", name: "Canadian Dollar", flag: "🇨🇦" },
  { code: "AUD", name: "Australian Dollar", flag: "🇦🇺" },
];

// Separate Modal Component
interface ExchangeRateModalProps {
  isEdit: boolean;
  formData: FormData;
  onFormDataChange: (data: FormData) => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}

const ExchangeRateModal: React.FC<ExchangeRateModalProps> = ({
  isEdit,
  formData,
  onFormDataChange,
  onSubmit,
  onClose,
}) => (
  <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
    <div className="relative top-20 mx-auto p-5 border w-96 shadow-lg rounded-md bg-white">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-medium text-gray-900">
          {isEdit ? "Edit Exchange Rate" : "Add Exchange Rate"}
        </h3>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
          <X className="h-5 w-5" />
        </button>
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              From Currency
            </label>
            <select
              value={formData.fromCurrency}
              onChange={(e) =>
                onFormDataChange({ ...formData, fromCurrency: e.target.value })
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {currencies.map((curr) => (
                <option key={curr.code} value={curr.code}>
                  {curr.flag} {curr.code}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              To Currency
            </label>
            <select
              value={formData.toCurrency}
              onChange={(e) =>
                onFormDataChange({ ...formData, toCurrency: e.target.value })
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {currencies.map((curr) => (
                <option key={curr.code} value={curr.code}>
                  {curr.flag} {curr.code}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Exchange Rate *
          </label>
          <input
            type="number"
            step="0.0001"
            required
            value={formData.exchangeRate}
            onChange={(e) =>
              onFormDataChange({ ...formData, exchangeRate: e.target.value })
            }
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="Enter exchange rate"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Period (auto-calculated)
            </label>
            <input
              type="text"
              value={formData.period}
              readOnly
              className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-600 cursor-not-allowed"
              placeholder="YYYY-MM"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Rate Date
            </label>
            <input
              type="date"
              value={formData.rateDate}
              onChange={(e) => {
                const date = e.target.value;
                // Auto-derive period (YYYY-MM) from date (YYYY-MM-DD)
                const period = date ? date.substring(0, 7) : "";
                onFormDataChange({
                  ...formData,
                  rateDate: date,
                  period: period
                });
              }}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Rate Type * <span className="text-red-500 font-bold">(REQUIRED FOR CONSOLIDATION)</span>
          </label>
          <select
            value={formData.rateType}
            onChange={(e) =>
              onFormDataChange({ ...formData, rateType: e.target.value })
            }
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
          >
            <option value="closing">Closing Rate (Period-End Spot Rate)</option>
            <option value="average">Average Rate (Period Average)</option>
            <option value="spot">Spot Rate (One-time Transaction)</option>
          </select>
          <p className="mt-2 text-xs text-gray-600 bg-blue-50 p-2 rounded border border-blue-200">
            <strong>⚠️ Consolidation requires BOTH:</strong><br/>
            • <strong>Closing Rate</strong> - For Balance Sheet items (Assets, Liabilities, Equity)<br/>
            • <strong>Average Rate</strong> - For Income Statement items (Revenue, Expenses)
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Rate Source
            </label>
            <select
              value={formData.rateSource}
              onChange={(e) =>
                onFormDataChange({ ...formData, rateSource: e.target.value })
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="manual">Manual Entry</option>
              <option value="BOU">Bank of Uganda</option>
              <option value="CBK">Central Bank of Kenya</option>
              <option value="ECB">European Central Bank</option>
              <option value="BOE">Bank of England</option>
              <option value="FED">Federal Reserve</option>
              <option value="reuters">Reuters</option>
              <option value="bloomberg">Bloomberg</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Confidence
            </label>
            <select
              value={formData.confidenceLevel}
              onChange={(e) =>
                onFormDataChange({
                  ...formData,
                  confidenceLevel: e.target.value,
                })
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end space-x-3 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded-md hover:bg-gray-200"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700"
          >
            {isEdit ? "Update" : "Add"} Rate
          </button>
        </div>
      </form>
    </div>
  </div>
)

const CurrencyManagement = () => {
  const [exchangeRates, setExchangeRates] = useState<ExchangeRate[]>([]);
  const [filteredRates, setFilteredRates] = useState<ExchangeRate[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingRate, setEditingRate] = useState<ExchangeRate | null>(null);
  const [successMessage, setSuccessMessage] = useState<string>("");

  // Filter states
  const [searchTerm, setSearchTerm] = useState("");
  const [filterCurrencyPair, setFilterCurrencyPair] = useState("all");
  const [filterPeriod, setFilterPeriod] = useState("all");
  const [filterRateType, setFilterRateType] = useState("all");
  const [filterStatus, setFilterStatus] = useState("active");
  const [viewMode, setViewMode] = useState<"table" | "grouped">("grouped");

  // Expandable groups state
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());

  // Upload states
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadValidation, setUploadValidation] = useState<any>(null);
  const [uploadResults, setUploadResults] = useState<any>(null);
  const [uploadStep, setUploadStep] = useState<'select' | 'preview' | 'results'>('select');
  const [overwriteMode, setOverwriteMode] = useState(false);

  const [formData, setFormData] = useState(() => {
    const today = new Date().toISOString().split("T")[0];
    const period = today.substring(0, 7); // YYYY-MM
    return {
      fromCurrency: "USD",
      toCurrency: "UGX",
      period: period,
      rateDate: today,
      rateType: "closing",
      exchangeRate: "",
      rateSource: "manual",
      confidenceLevel: "high",
    };
  });

  useEffect(() => {
    fetchExchangeRates();
  }, []);

  useEffect(() => {
    applyFilters();
  }, [exchangeRates, searchTerm, filterCurrencyPair, filterPeriod, filterRateType, filterStatus]);

  const fetchExchangeRates = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/companies/exchange-rates`, { headers: getAuthHeaders() });
      const data = await response.json();
      setExchangeRates(data.exchangeRates || []);
    } catch (error) {
      console.error("Error fetching exchange rates:", error);
    } finally {
      setLoading(false);
    }
  };

  const applyFilters = () => {
    let filtered = [...exchangeRates];

    // Search filter
    if (searchTerm) {
      filtered = filtered.filter(
        (rate) =>
          rate.fromCurrency.toLowerCase().includes(searchTerm.toLowerCase()) ||
          rate.toCurrency.toLowerCase().includes(searchTerm.toLowerCase()) ||
          rate.period.includes(searchTerm) ||
          rate.rateSource.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    // Currency pair filter
    if (filterCurrencyPair !== "all") {
      filtered = filtered.filter(
        (rate) => `${rate.fromCurrency}/${rate.toCurrency}` === filterCurrencyPair
      );
    }

    // Period filter
    if (filterPeriod !== "all") {
      filtered = filtered.filter((rate) => rate.period === filterPeriod);
    }

    // Rate type filter
    if (filterRateType !== "all") {
      filtered = filtered.filter((rate) => rate.rateType === filterRateType);
    }

    // Status filter
    if (filterStatus === "active") {
      filtered = filtered.filter((rate) => rate.isActive);
    } else if (filterStatus === "inactive") {
      filtered = filtered.filter((rate) => !rate.isActive);
    }

    setFilteredRates(filtered);
  };

  // Get unique currency pairs
  const getCurrencyPairs = () => {
    const pairs = new Set(
      exchangeRates.map((rate) => `${rate.fromCurrency}/${rate.toCurrency}`)
    );
    return Array.from(pairs).sort();
  };

  // Get unique periods
  const getPeriods = () => {
    const periods = new Set(exchangeRates.map((rate) => rate.period));
    return Array.from(periods).sort().reverse(); // Most recent first
  };

  // Group rates by currency pair and period
  const getGroupedRates = () => {
    const grouped = new Map<string, Map<string, ExchangeRate[]>>();

    filteredRates.forEach((rate) => {
      const pair = `${rate.fromCurrency}/${rate.toCurrency}`;
      if (!grouped.has(pair)) {
        grouped.set(pair, new Map());
      }
      const pairMap = grouped.get(pair)!;
      if (!pairMap.has(rate.period)) {
        pairMap.set(rate.period, []);
      }
      pairMap.get(rate.period)!.push(rate);
    });

    return grouped;
  };

  const toggleGroup = (groupKey: string) => {
    const newExpanded = new Set(expandedGroups);
    if (newExpanded.has(groupKey)) {
      newExpanded.delete(groupKey);
    } else {
      newExpanded.add(groupKey);
    }
    setExpandedGroups(newExpanded);
  };

  const expandAll = () => {
    const allKeys = new Set<string>();
    const grouped = getGroupedRates();
    grouped.forEach((periods, pair) => {
      periods.forEach((_, period) => {
        allKeys.add(`${pair}-${period}`);
      });
    });
    setExpandedGroups(allKeys);
  };

  const collapseAll = () => {
    setExpandedGroups(new Set());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const submitData = {
        ...formData,
        exchangeRate: parseFloat(formData.exchangeRate),
        rateDate: new Date(formData.rateDate).toISOString(),
      };

      if (editingRate) {
        // Update existing rate
        const response = await fetch(
          `${API_BASE}/companies/exchange-rates/${editingRate.id}`,
          {
            method: "PUT",
            headers: getAuthHeaders(),
            body: JSON.stringify(submitData),
          }
        );
        if (response.ok) {
          await fetchExchangeRates();
          setEditingRate(null);
        }
      } else {
        // Create new rate
        const response = await fetch(`${API_BASE}/companies/exchange-rates`, {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify(submitData),
        });
        if (response.ok) {
          await fetchExchangeRates();
          setShowAddModal(false);
        }
      }
      resetForm();
    } catch (error) {
      console.error("Error saving exchange rate:", error);
    }
  };

  const resetForm = () => {
    const today = new Date().toISOString().split("T")[0];
    const period = today.substring(0, 7); // YYYY-MM
    setFormData({
      fromCurrency: "USD",
      toCurrency: "UGX",
      period: period,
      rateDate: today,
      rateType: "closing",
      exchangeRate: "",
      rateSource: "manual",
      confidenceLevel: "high",
    });
  };

  const openEditModal = (rate: ExchangeRate) => {
    setFormData({
      fromCurrency: rate.fromCurrency,
      toCurrency: rate.toCurrency,
      period: rate.period,
      rateDate: rate.rateDate.split("T")[0],
      rateType: rate.rateType,
      exchangeRate: rate.exchangeRate,
      rateSource: rate.rateSource,
      confidenceLevel: rate.confidenceLevel,
    });
    setEditingRate(rate);
  };

  const formatExchangeRate = (rate: string) => {
    return parseFloat(rate).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    });
  };

  const getCurrencyInfo = (code: string) => {
    return (
      currencies.find((c) => c.code === code) || {
        code,
        name: code,
        flag: "💱",
      }
    );
  };

  const getRateChangeIcon = (rate: ExchangeRate) => {
    // This would compare with previous rate in a real system
    return Math.random() > 0.5 ? (
      <TrendingUp className="h-4 w-4 text-green-500" />
    ) : (
      <TrendingDown className="h-4 w-4 text-red-500" />
    );
  };

  const handleCloseModal = () => {
    setShowAddModal(false);
    setEditingRate(null);
    resetForm();
  };

  const handleDelete = async (rateId: string) => {
    if (!window.confirm("Are you sure you want to delete this exchange rate?")) {
      return;
    }

    try {
      const response = await fetch(
        `${API_BASE}/companies/exchange-rates/${rateId}`,
        {
          method: "DELETE",
          headers: getAuthHeaders(),
        }
      );

      if (response.ok) {
        await fetchExchangeRates();
        alert("Exchange rate deleted successfully!");
      } else {
        throw new Error("Failed to delete exchange rate");
      }
    } catch (error) {
      console.error("Error deleting exchange rate:", error);
      alert("Failed to delete exchange rate. Please try again.");
    }
  };

  const handleAutoCalculateAverage = async () => {
    if (!window.confirm(
      "This will automatically calculate average rates based on closing rates.\n\n" +
      "Formula: Average = (Previous Closing + Current Closing) ÷ 2\n\n" +
      "Existing average rates will be skipped. Continue?"
    )) {
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(
        `${API_BASE}/companies/exchange-rates/auto-calculate-average`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({}),
        }
      );

      if (response.ok) {
        const data = await response.json();
        await fetchExchangeRates();

        const message =
          `✅ Auto-calculation complete!\n\n` +
          `Created: ${data.summary.created} average rate(s)\n` +
          `Skipped: ${data.summary.skipped} (already exist)\n` +
          `Currency Pairs: ${data.summary.currencyPairs}\n\n` +
          (data.createdRates.length > 0
            ? `New rates:\n${data.createdRates.map((r: any) =>
                `  • ${r.pair} ${r.period}: ${r.rate.toFixed(4)} = ${r.calculation}`
              ).join('\n')}`
            : 'No new rates created (all periods already have average rates)');

        setSuccessMessage(message);
        setTimeout(() => setSuccessMessage(""), 10000); // Clear after 10 seconds
      } else {
        const errorData = await response.json();
        throw new Error(errorData.details || "Failed to auto-calculate average rates");
      }
    } catch (error) {
      console.error("Error auto-calculating average rates:", error);
      alert(`Failed to auto-calculate average rates: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadTemplate = () => {
    window.open(`${API_BASE}/companies/exchange-rates/template`, '_blank');
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadFile(file);
    setUploadStep('select');

    // Validate file
    const formData = new FormData();
    formData.append('file', file);
    formData.append('overwriteMode', overwriteMode.toString());

    try {
      const headers = getAuthHeaders();
      delete (headers as any)["Content-Type"]; // Let browser set Content-Type for FormData
      const response = await fetch(`${API_BASE}/companies/exchange-rates/validate-upload`, {
        method: 'POST',
        headers,
        body: formData,
      });

      if (response.ok) {
        const data = await response.json();
        setUploadValidation(data);
        setUploadStep('preview');
      } else {
        const errorData = await response.json();
        alert(`Validation failed: ${errorData.error}`);
        setUploadFile(null);
      }
    } catch (error) {
      console.error('Error validating file:', error);
      alert('Failed to validate file. Please try again.');
      setUploadFile(null);
    }
  };

  const handleBulkUpload = async () => {
    if (!uploadFile) return;

    const formData = new FormData();
    formData.append('file', uploadFile);
    formData.append('overwriteMode', overwriteMode.toString());

    try {
      const uploadHeaders = getAuthHeaders();
      delete (uploadHeaders as any)["Content-Type"]; // Let browser set Content-Type for FormData
      const response = await fetch(`${API_BASE}/companies/exchange-rates/bulk-upload`, {
        method: 'POST',
        headers: uploadHeaders,
        body: formData,
      });

      if (response.ok) {
        const data = await response.json();
        setUploadResults(data);
        setUploadStep('results');
        await fetchExchangeRates(); // Refresh the rates
      } else {
        const errorData = await response.json();
        alert(`Upload failed: ${errorData.error}`);
      }
    } catch (error) {
      console.error('Error uploading file:', error);
      alert('Failed to upload file. Please try again.');
    }
  };

  const handleCloseUploadModal = () => {
    setShowUploadModal(false);
    setUploadFile(null);
    setUploadValidation(null);
    setUploadResults(null);
    setUploadStep('select');
    setOverwriteMode(false);
  };

  if (loading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-gray-200 rounded w-1/4"></div>
          <div className="h-32 bg-gray-200 rounded"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">
            Currency Management
          </h2>
          <p className="text-gray-600 mt-1">
            Manage exchange rates for multi-company consolidation
          </p>
        </div>
        <div className="flex space-x-3">
          <button
            onClick={handleDownloadTemplate}
            className="flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
            title="Download Excel template for bulk upload"
          >
            <Download className="h-4 w-4 mr-2" />
            Download Template
          </button>
          <button
            onClick={() => {
              setShowUploadModal(true);
              setUploadStep('select');
            }}
            className="flex items-center px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
            title="Upload Excel file with exchange rates"
          >
            <Upload className="h-4 w-4 mr-2" />
            Upload Rates
          </button>
          <button
            onClick={handleAutoCalculateAverage}
            className="flex items-center px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors"
            title="Automatically calculate average rates from closing rates"
          >
            <TrendingUp className="h-4 w-4 mr-2" />
            Auto-Calculate Average
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Plus className="h-4 w-4 mr-2" />
            Add Rate
          </button>
        </div>
      </div>

      {/* Success Message */}
      {successMessage && (
        <div className="mb-6 bg-green-50 border-l-4 border-green-400 p-4 rounded-r-lg">
          <div className="flex">
            <div className="flex-shrink-0">
              <CheckCircle className="h-5 w-5 text-green-400" />
            </div>
            <div className="ml-3">
              <h3 className="text-sm font-bold text-green-800">
                Auto-Calculation Complete
              </h3>
              <pre className="mt-2 text-sm text-green-700 whitespace-pre-wrap font-mono">
                {successMessage}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* Info Banner */}
      <div className="mb-6 bg-amber-50 border-l-4 border-amber-400 p-4 rounded-r-lg">
        <div className="flex">
          <div className="flex-shrink-0">
            <AlertCircle className="h-5 w-5 text-amber-400" />
          </div>
          <div className="ml-3">
            <h3 className="text-sm font-bold text-amber-800">
              IMPORTANT: Consolidation Requires TWO Rate Types Per Period
            </h3>
            <div className="mt-2 text-sm text-amber-700">
              <p className="mb-2">
                For each currency pair and period, you must add <strong>BOTH</strong> rate types:
              </p>
              <ul className="list-disc list-inside space-y-1 ml-2">
                <li><strong className="text-blue-700">Closing Rate</strong> - Period-end spot rate for Balance Sheet items (Assets, Liabilities, Equity)</li>
                <li><strong className="text-green-700">Average Rate</strong> - Weighted average for Income Statement items (Revenue, Expenses)</li>
              </ul>
              <p className="mt-2 text-xs italic">
                Example: For KES/USD in period 2025-01, you need one "closing" rate and one "average" rate.
              </p>
              <p className="mt-3 text-xs font-bold text-purple-700">
                💡 TIP: Add only closing rates for multiple periods, then click "Auto-Calculate Average" to generate average rates automatically!
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Exchange Rates Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
        <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Total Rates</p>
              <p className="text-2xl font-bold text-gray-900">
                {exchangeRates.length}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Showing: {filteredRates.length}
              </p>
            </div>
            <Globe className="h-8 w-8 text-blue-600" />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Currency Pairs</p>
              <p className="text-2xl font-bold text-purple-600">
                {getCurrencyPairs().length}
              </p>
            </div>
            <DollarSign className="h-8 w-8 text-purple-600" />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Periods Covered</p>
              <p className="text-2xl font-bold text-indigo-600">
                {getPeriods().length}
              </p>
            </div>
            <Calendar className="h-8 w-8 text-indigo-600" />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Active Rates</p>
              <p className="text-2xl font-bold text-green-600">
                {exchangeRates.filter((r) => r.isActive).length}
              </p>
            </div>
            <TrendingUp className="h-8 w-8 text-green-600" />
          </div>
        </div>
      </div>

      {/* Filters Section */}
      <div className="bg-white rounded-lg shadow border border-gray-200 p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-2">
            <Filter className="h-5 w-5 text-gray-400" />
            <h3 className="text-lg font-semibold text-gray-900">Filters</h3>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setViewMode(viewMode === "table" ? "grouped" : "table")}
              className="px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded hover:bg-gray-200 transition-colors"
            >
              {viewMode === "table" ? "Grouped View" : "Table View"}
            </button>
            {viewMode === "grouped" && (
              <>
                <button
                  onClick={expandAll}
                  className="px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded hover:bg-gray-200 transition-colors"
                >
                  Expand All
                </button>
                <button
                  onClick={collapseAll}
                  className="px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded hover:bg-gray-200 transition-colors"
                >
                  Collapse All
                </button>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          {/* Currency Pair Filter */}
          <select
            value={filterCurrencyPair}
            onChange={(e) => setFilterCurrencyPair(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="all">All Currency Pairs</option>
            {getCurrencyPairs().map((pair) => (
              <option key={pair} value={pair}>
                {pair}
              </option>
            ))}
          </select>

          {/* Period Filter */}
          <select
            value={filterPeriod}
            onChange={(e) => setFilterPeriod(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="all">All Periods</option>
            {getPeriods().map((period) => (
              <option key={period} value={period}>
                {period}
              </option>
            ))}
          </select>

          {/* Rate Type Filter */}
          <select
            value={filterRateType}
            onChange={(e) => setFilterRateType(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="all">All Rate Types</option>
            <option value="closing">Closing Only</option>
            <option value="average">Average Only</option>
            <option value="spot">Spot Only</option>
          </select>

          {/* Status Filter */}
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="all">All Status</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>
        </div>

        {/* Active Filters Display */}
        {(searchTerm || filterCurrencyPair !== "all" || filterPeriod !== "all" || filterRateType !== "all" || filterStatus !== "all") && (
          <div className="mt-4 flex items-center space-x-2">
            <span className="text-sm text-gray-600">Active filters:</span>
            {searchTerm && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                Search: {searchTerm}
                <button
                  onClick={() => setSearchTerm("")}
                  className="ml-1 hover:text-blue-900"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {filterCurrencyPair !== "all" && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800">
                Pair: {filterCurrencyPair}
                <button
                  onClick={() => setFilterCurrencyPair("all")}
                  className="ml-1 hover:text-purple-900"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {filterPeriod !== "all" && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800">
                Period: {filterPeriod}
                <button
                  onClick={() => setFilterPeriod("all")}
                  className="ml-1 hover:text-indigo-900"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {filterRateType !== "all" && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                Type: {filterRateType}
                <button
                  onClick={() => setFilterRateType("all")}
                  className="ml-1 hover:text-green-900"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            <button
              onClick={() => {
                setSearchTerm("");
                setFilterCurrencyPair("all");
                setFilterPeriod("all");
                setFilterRateType("all");
                setFilterStatus("all");
              }}
              className="text-xs text-gray-600 hover:text-gray-900 underline"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* Exchange Rates Display */}
      <div className="bg-white rounded-lg shadow border border-gray-200">
        <div className="px-6 py-4 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">
              Exchange Rates {filteredRates.length > 0 && `(${filteredRates.length})`}
            </h3>
            {filteredRates.length === 0 && (
              <span className="text-sm text-gray-500">No rates match your filters</span>
            )}
          </div>
        </div>

        {viewMode === "grouped" ? (
          // Grouped View
          <div className="divide-y divide-gray-200">
            {Array.from(getGroupedRates().entries()).map(([pair, periods]) => {
              const [fromCurr, toCurr] = pair.split('/');
              const fromCurrency = getCurrencyInfo(fromCurr);
              const toCurrency = getCurrencyInfo(toCurr);

              return (
                <div key={pair} className="border-b border-gray-100 last:border-0">
                  <div className="bg-gray-50 px-6 py-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <span className="text-xl">{fromCurrency.flag}</span>
                        <span className="font-bold text-gray-900 text-lg">{fromCurr}</span>
                        <span className="text-gray-400">→</span>
                        <span className="text-xl">{toCurrency.flag}</span>
                        <span className="font-bold text-gray-900 text-lg">{toCurr}</span>
                        <span className="text-sm text-gray-500">
                          ({Array.from(periods.keys()).length} periods)
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white">
                    {Array.from(periods.entries())
                      .sort(([a], [b]) => b.localeCompare(a))
                      .map(([period, rates]) => {
                        const groupKey = `${pair}-${period}`;
                        const isExpanded = expandedGroups.has(groupKey);
                        const hasClosing = rates.some(r => r.rateType === 'closing');
                        const hasAverage = rates.some(r => r.rateType === 'average');
                        const isComplete = hasClosing && hasAverage;

                        return (
                          <div key={groupKey} className="border-b border-gray-100 last:border-0">
                            <button
                              onClick={() => toggleGroup(groupKey)}
                              className="w-full px-6 py-3 flex items-center justify-between hover:bg-gray-50 transition-colors"
                            >
                              <div className="flex items-center space-x-4">
                                {isExpanded ? (
                                  <ChevronDown className="h-4 w-4 text-gray-400" />
                                ) : (
                                  <ChevronUp className="h-4 w-4 text-gray-400" />
                                )}
                                <Calendar className="h-4 w-4 text-gray-400" />
                                <span className="font-medium text-gray-900">{period}</span>
                                {isComplete ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
                                    ✓ Complete
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-800">
                                    ⚠ Incomplete
                                  </span>
                                )}
                                <span className="text-sm text-gray-500">
                                  {rates.length} rate{rates.length > 1 ? 's' : ''}
                                </span>
                              </div>
                              <div className="flex items-center space-x-2">
                                {hasClosing && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold uppercase bg-blue-100 text-blue-800">
                                    C
                                  </span>
                                )}
                                {hasAverage && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold uppercase bg-green-100 text-green-800">
                                    A
                                  </span>
                                )}
                              </div>
                            </button>

                            {isExpanded && (
                              <div className="px-6 pb-3 bg-gray-50">
                                <div className="space-y-2">
                                  {rates.map((rate) => (
                                    <div
                                      key={rate.id}
                                      className="flex items-center justify-between p-3 bg-white rounded border border-gray-200"
                                    >
                                      <div className="flex items-center space-x-4">
                                        <span
                                          className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold uppercase ${
                                            rate.rateType === 'closing'
                                              ? 'bg-blue-100 text-blue-800 border border-blue-300'
                                              : rate.rateType === 'average'
                                              ? 'bg-green-100 text-green-800 border border-green-300'
                                              : 'bg-gray-100 text-gray-800 border border-gray-300'
                                          }`}
                                        >
                                          {rate.rateType}
                                        </span>
                                        <div>
                                          <div className="text-lg font-semibold text-gray-900">
                                            {formatExchangeRate(rate.exchangeRate)}
                                          </div>
                                          <div className="text-xs text-gray-500">
                                            {new Date(rate.rateDate).toLocaleDateString('en-US', {
                                              year: 'numeric',
                                              month: 'short',
                                              day: 'numeric'
                                            })}
                                          </div>
                                        </div>
                                        <span className="text-xs text-gray-500 px-2 py-1 bg-gray-100 rounded">
                                          {rate.rateSource}
                                        </span>
                                        <div className="flex items-center">
                                          <div
                                            className={`w-2 h-2 rounded-full mr-2 ${
                                              rate.isActive ? "bg-green-400" : "bg-gray-400"
                                            }`}
                                          ></div>
                                          <span
                                            className={`text-xs ${
                                              rate.isActive ? "text-green-600" : "text-gray-500"
                                            }`}
                                          >
                                            {rate.isActive ? "Active" : "Inactive"}
                                          </span>
                                        </div>
                                      </div>
                                      <div className="flex space-x-2">
                                        <button
                                          onClick={() => openEditModal(rate)}
                                          className="text-blue-600 hover:text-blue-900 p-1 rounded"
                                          title="Edit"
                                        >
                                          <Edit className="h-4 w-4" />
                                        </button>
                                        <button
                                          onClick={() => handleDelete(rate.id)}
                                          className="text-red-600 hover:text-red-900 p-1 rounded"
                                          title="Delete"
                                        >
                                          <Trash2 className="h-4 w-4" />
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          // Table View
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Currency Pair
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Rate
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Rate Type
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Period
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Rate Date
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Source
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredRates.map((rate) => {
                const fromCurrency = getCurrencyInfo(rate.fromCurrency);
                const toCurrency = getCurrencyInfo(rate.toCurrency);

                return (
                  <tr key={rate.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center space-x-3">
                        <div className="flex items-center space-x-2">
                          <span className="text-lg">{fromCurrency.flag}</span>
                          <span className="font-medium text-gray-900">
                            {rate.fromCurrency}
                          </span>
                        </div>
                        <span className="text-gray-400">→</span>
                        <div className="flex items-center space-x-2">
                          <span className="text-lg">{toCurrency.flag}</span>
                          <span className="font-medium text-gray-900">
                            {rate.toCurrency}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center space-x-2">
                        <span className="text-lg font-semibold text-gray-900">
                          {formatExchangeRate(rate.exchangeRate)}
                        </span>
                        {getRateChangeIcon(rate)}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold uppercase ${
                          rate.rateType === 'closing'
                            ? 'bg-blue-100 text-blue-800 border border-blue-300'
                            : rate.rateType === 'average'
                            ? 'bg-green-100 text-green-800 border border-green-300'
                            : 'bg-gray-100 text-gray-800 border border-gray-300'
                        }`}
                        title={
                          rate.rateType === 'closing'
                            ? 'Period-End Spot Rate (for Balance Sheet)'
                            : rate.rateType === 'average'
                            ? 'Period Average Rate (for Income Statement)'
                            : 'Spot Rate (one-time transaction)'
                        }
                      >
                        {rate.rateType}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center text-sm text-gray-900">
                        <Calendar className="h-4 w-4 mr-2 text-gray-400" />
                        {rate.period}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">
                        {new Date(rate.rateDate).toLocaleDateString('en-US', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric'
                        })}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          rate.isOfficial
                            ? "bg-blue-100 text-blue-800"
                            : "bg-gray-100 text-gray-800"
                        }`}
                      >
                        {rate.rateSource}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <div
                          className={`w-2 h-2 rounded-full mr-2 ${
                            rate.isActive ? "bg-green-400" : "bg-gray-400"
                          }`}
                        ></div>
                        <span
                          className={`text-sm ${
                            rate.isActive ? "text-green-600" : "text-gray-500"
                          }`}
                        >
                          {rate.isActive ? "Active" : "Inactive"}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                      <div className="flex space-x-2">
                        <button
                          onClick={() => openEditModal(rate)}
                          className="text-blue-600 hover:text-blue-900 p-1 rounded"
                          title="Edit exchange rate"
                        >
                          <Edit className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(rate.id)}
                          className="text-red-600 hover:text-red-900 p-1 rounded"
                          title="Delete exchange rate"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

      {/* Add/Edit Modal */}
      {(showAddModal || editingRate) && (
        <ExchangeRateModal
          isEdit={!!editingRate}
          formData={formData}
          onFormDataChange={setFormData}
          onSubmit={handleSubmit}
          onClose={handleCloseModal}
        />
      )}

      {/* Upload Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-10 mx-auto p-6 border w-full max-w-4xl shadow-lg rounded-lg bg-white">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-bold text-gray-900">
                Bulk Upload Exchange Rates
              </h3>
              <button onClick={handleCloseUploadModal} className="text-gray-400 hover:text-gray-600">
                <X className="h-6 w-6" />
              </button>
            </div>

            {/* Step 1: File Select */}
            {uploadStep === 'select' && (
              <div className="space-y-4">
                <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center">
                  <Upload className="mx-auto h-12 w-12 text-gray-400" />
                  <p className="mt-2 text-sm text-gray-600">
                    Select an Excel file to upload exchange rates
                  </p>
                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={handleFileSelect}
                    className="mt-4"
                  />
                </div>
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <h4 className="font-medium text-blue-900 mb-2">Instructions:</h4>
                  <ol className="list-decimal list-inside text-sm text-blue-800 space-y-1">
                    <li>Download the template using the "Download Template" button</li>
                    <li>Fill in your exchange rates following the template format</li>
                    <li>Save the file and upload it here</li>
                    <li>Review the preview before importing</li>
                  </ol>
                </div>

                {/* Overwrite Mode Option */}
                <div className="border border-orange-300 bg-orange-50 rounded-lg p-4">
                  <label className="flex items-start space-x-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={overwriteMode}
                      onChange={(e) => setOverwriteMode(e.target.checked)}
                      className="mt-1 h-4 w-4 text-orange-600 focus:ring-orange-500 border-gray-300 rounded"
                    />
                    <div className="flex-1">
                      <span className="font-medium text-orange-900">
                        ⚠️ Overwrite existing rates
                      </span>
                      <p className="text-sm text-orange-700 mt-1">
                        If checked, existing rates will be <strong>updated</strong> with new values from the file.
                        Use with caution - this will permanently modify your existing data. If unchecked, duplicates will be skipped.
                      </p>
                    </div>
                  </label>
                </div>
              </div>
            )}

            {/* Step 2: Preview */}
            {uploadStep === 'preview' && uploadValidation && (
              <div className="space-y-4">
                <div className="bg-white border rounded-lg p-4">
                  <h4 className="font-medium text-gray-900 mb-3">Upload Preview</h4>

                  <div className="grid grid-cols-4 gap-4 mb-4">
                    <div className="bg-blue-50 p-3 rounded">
                      <div className="text-sm text-gray-600">Total Rows</div>
                      <div className="text-2xl font-bold text-blue-600">{uploadValidation.validation.totalRows}</div>
                    </div>
                    <div className="bg-green-50 p-3 rounded">
                      <div className="text-sm text-gray-600">Valid Rates</div>
                      <div className="text-2xl font-bold text-green-600">{uploadValidation.validation.validRows}</div>
                    </div>
                    <div className="bg-yellow-50 p-3 rounded">
                      <div className="text-sm text-gray-600">Duplicates</div>
                      <div className="text-2xl font-bold text-yellow-600">{uploadValidation.validation.duplicates}</div>
                    </div>
                    <div className="bg-red-50 p-3 rounded">
                      <div className="text-sm text-gray-600">Errors</div>
                      <div className="text-2xl font-bold text-red-600">{uploadValidation.validation.invalidRows}</div>
                    </div>
                  </div>

                  {uploadValidation.preview && (
                    <div className="space-y-2">
                      <div>
                        <span className="text-sm font-medium text-gray-700">Currency Pairs: </span>
                        <span className="text-sm text-gray-600">{uploadValidation.preview.currencyPairs.join(', ')}</span>
                      </div>
                      <div>
                        <span className="text-sm font-medium text-gray-700">Periods: </span>
                        <span className="text-sm text-gray-600">{uploadValidation.preview.periods.join(', ')}</span>
                      </div>
                    </div>
                  )}

                  {uploadValidation.invalidRows && uploadValidation.invalidRows.length > 0 && (
                    <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded">
                      <h5 className="font-medium text-red-900 mb-2">Validation Errors:</h5>
                      <ul className="text-sm text-red-800 space-y-1">
                        {uploadValidation.invalidRows.slice(0, 5).map((err: any, idx: number) => (
                          <li key={idx}>
                            Row {err.row}: {err.errors.join(', ')}
                          </li>
                        ))}
                        {uploadValidation.invalidRows.length > 5 && (
                          <li className="text-red-600">... and {uploadValidation.invalidRows.length - 5} more errors</li>
                        )}
                      </ul>
                    </div>
                  )}

                  {uploadValidation.duplicates && uploadValidation.duplicates.length > 0 && (
                    <div className={`mt-4 p-3 rounded ${overwriteMode ? 'bg-orange-50 border border-orange-200' : 'bg-yellow-50 border border-yellow-200'}`}>
                      <h5 className={`font-medium mb-2 ${overwriteMode ? 'text-orange-900' : 'text-yellow-900'}`}>
                        Duplicate Rates {overwriteMode ? '(will be updated)' : '(will be skipped)'}:
                      </h5>
                      <ul className="text-sm text-yellow-800 space-y-1">
                        {uploadValidation.duplicates.slice(0, 5).map((dup: any, idx: number) => (
                          <li key={idx}>
                            Row {dup.row}: {dup.pair} - {dup.period} ({dup.rateType})
                          </li>
                        ))}
                        {uploadValidation.duplicates.length > 5 && (
                          <li className="text-yellow-600">... and {uploadValidation.duplicates.length - 5} more duplicates</li>
                        )}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="flex justify-end space-x-3">
                  <button
                    onClick={handleCloseUploadModal}
                    className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded-md hover:bg-gray-200"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleBulkUpload}
                    disabled={!uploadValidation.canImport}
                    className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
                  >
                    Import {overwriteMode
                      ? uploadValidation.validation.validRows
                      : (uploadValidation.validation.validRows - uploadValidation.validation.duplicates)} Rates
                  </button>
                </div>
              </div>
            )}

            {/* Step 3: Results */}
            {uploadStep === 'results' && uploadResults && (
              <div className="space-y-4">
                <div className="bg-white border rounded-lg p-4">
                  <div className="flex items-center mb-4">
                    <CheckCircle className="h-8 w-8 text-green-600 mr-3" />
                    <div>
                      <h4 className="font-medium text-gray-900">Upload Complete!</h4>
                      <p className="text-sm text-gray-600">{uploadResults.message}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-4 mb-4">
                    <div className="bg-green-50 p-3 rounded">
                      <div className="text-sm text-gray-600">Created</div>
                      <div className="text-2xl font-bold text-green-600">{uploadResults.summary.created}</div>
                    </div>
                    <div className="bg-blue-50 p-3 rounded">
                      <div className="text-sm text-gray-600">Updated</div>
                      <div className="text-2xl font-bold text-blue-600">{uploadResults.summary.updated || 0}</div>
                    </div>
                    <div className="bg-yellow-50 p-3 rounded">
                      <div className="text-sm text-gray-600">Skipped</div>
                      <div className="text-2xl font-bold text-yellow-600">{uploadResults.summary.skipped}</div>
                    </div>
                    <div className="bg-red-50 p-3 rounded">
                      <div className="text-sm text-gray-600">Errors</div>
                      <div className="text-2xl font-bold text-red-600">{uploadResults.summary.errors}</div>
                    </div>
                  </div>

                  {uploadResults.created && uploadResults.created.length > 0 && (
                    <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded max-h-60 overflow-y-auto">
                      <h5 className="font-medium text-green-900 mb-2">Created Rates:</h5>
                      <ul className="text-sm text-green-800 space-y-1">
                        {uploadResults.created.map((rate: any, idx: number) => (
                          <li key={idx}>
                            {rate.pair} - {rate.period} ({rate.rateType}): {rate.rate}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {uploadResults.updated && uploadResults.updated.length > 0 && (
                    <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded max-h-60 overflow-y-auto">
                      <h5 className="font-medium text-blue-900 mb-2">Updated Rates:</h5>
                      <ul className="text-sm text-blue-800 space-y-1">
                        {uploadResults.updated.map((rate: any, idx: number) => (
                          <li key={idx}>
                            {rate.pair} - {rate.period} ({rate.rateType}): {rate.oldRate} → {rate.rate}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {uploadResults.errors && uploadResults.errors.length > 0 && (
                    <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded max-h-60 overflow-y-auto">
                      <h5 className="font-medium text-red-900 mb-2">Errors:</h5>
                      <ul className="text-sm text-red-800 space-y-1">
                        {uploadResults.errors.map((err: any, idx: number) => (
                          <li key={idx}>
                            Row {err.row}: {err.error}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="flex justify-end">
                  <button
                    onClick={handleCloseUploadModal}
                    className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700"
                  >
                    Close
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default CurrencyManagement;

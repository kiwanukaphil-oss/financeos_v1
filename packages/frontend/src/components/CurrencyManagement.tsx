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
  X,
} from "lucide-react";

const API_BASE = "http://localhost:3001/api";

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
              <option value="CBK">Bank of Kenya</option>
              <option value="ECB">European Central Bank</option>
              <option value="BOE">Bank of England</option>
              <option value="reuters">Reuters</option>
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
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingRate, setEditingRate] = useState<ExchangeRate | null>(null);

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

  const fetchExchangeRates = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/companies/exchange-rates`);
      const data = await response.json();
      setExchangeRates(data.exchangeRates || []);
    } catch (error) {
      console.error("Error fetching exchange rates:", error);
    } finally {
      setLoading(false);
    }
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
            headers: { "Content-Type": "application/json" },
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
          headers: { "Content-Type": "application/json" },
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
            onClick={() => setShowAddModal(true)}
            className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Plus className="h-4 w-4 mr-2" />
            Add Rate
          </button>
        </div>
      </div>

      {/* Exchange Rates Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
        <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Total Exchange Rates</p>
              <p className="text-2xl font-bold text-gray-900">
                {exchangeRates.length}
              </p>
            </div>
            <Globe className="h-8 w-8 text-blue-600" />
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

        <div className="bg-white rounded-lg shadow border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Currency Pairs</p>
              <p className="text-2xl font-bold text-purple-600">
                {
                  new Set(
                    exchangeRates.map(
                      (r) => `${r.fromCurrency}-${r.toCurrency}`
                    )
                  ).size
                }
              </p>
            </div>
            <DollarSign className="h-8 w-8 text-purple-600" />
          </div>
        </div>
      </div>

      {/* Exchange Rates Table */}
      <div className="bg-white rounded-lg shadow border border-gray-200">
        <div className="px-6 py-4 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900">
            Current Exchange Rates
          </h3>
        </div>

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
              {exchangeRates.map((rate) => {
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
    </div>
  );
};

export default CurrencyManagement;

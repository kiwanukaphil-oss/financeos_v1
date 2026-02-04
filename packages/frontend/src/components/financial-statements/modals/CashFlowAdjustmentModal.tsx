// FILE: packages/frontend/src/components/financial-statements/modals/CashFlowAdjustmentModal.tsx
// Modal for creating/editing cash flow statement manual adjustments

import React, { useState } from "react";
import { X, Save, AlertCircle } from "lucide-react";
import { API_URL, getAuthHeaders } from "../../../services/api";

interface CashFlowAdjustmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  entityType: "group" | "company";
  entityId: string;
  period: string;
  section: "Operating" | "Investing" | "Financing";
  currency: string;
  onSuccess: () => void;
}

const LINE_ITEM_OPTIONS: Record<string, string[]> = {
  Operating: [
    "Other Non-Cash Adjustments",
    "Share-Based Compensation",
    "Gain/Loss on Asset Disposal",
    "Impairment Charges",
    "Provision for Bad Debts",
    "Other Working Capital Adjustments",
  ],
  Investing: [
    "Purchases of Property, Plant and Equipment",
    "Proceeds from Sale of PPE",
    "Purchases of Intangible Assets",
    "Acquisition of Subsidiaries",
    "Proceeds from Sale of Subsidiaries",
    "Investment in Associates",
    "Proceeds from Sale of Investments",
    "Loans Made to Related Parties",
    "Repayment of Loans by Related Parties",
    "Other Investing Activities",
  ],
  Financing: [
    "Proceeds from Issuance of Equity",
    "Repurchase of Treasury Shares",
    "Dividends Paid",
    "Proceeds from Short-term Borrowings",
    "Repayment of Short-term Borrowings",
    "Proceeds from Long-term Debt",
    "Repayment of Long-term Debt",
    "Lease Payments",
    "Other Financing Activities",
  ],
};

const CashFlowAdjustmentModal: React.FC<CashFlowAdjustmentModalProps> = ({
  isOpen,
  onClose,
  entityType,
  entityId,
  period,
  section,
  currency,
  onSuccess,
}) => {
  const [lineItem, setLineItem] = useState("");
  const [customLineItem, setCustomLineItem] = useState("");
  const [adjustmentType, setAdjustmentType] = useState<"addition" | "override">("addition");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [isInflow, setIsInflow] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const finalLineItem = lineItem === "custom" ? customLineItem : lineItem;

    if (!finalLineItem) {
      setError("Please select or enter a line item");
      return;
    }

    if (!description) {
      setError("Please enter a description");
      return;
    }

    const numericAmount = parseFloat(amount);
    if (isNaN(numericAmount) || numericAmount === 0) {
      setError("Please enter a valid amount");
      return;
    }

    // Apply sign based on inflow/outflow
    const finalAmount = isInflow ? Math.abs(numericAmount) : -Math.abs(numericAmount);

    setLoading(true);

    try {
      const response = await fetch(
        `${API_URL}/api/fs-templates/cash-flow-statement/adjustments`,
        {
          method: "POST",
          headers: {
            ...getAuthHeaders(),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            consolidationGroupId: entityType === "group" ? entityId : undefined,
            companyId: entityType === "company" ? entityId : undefined,
            period,
            cashFlowSection: section,
            lineItem: finalLineItem,
            adjustmentType,
            description,
            amount: finalAmount,
            currency,
          }),
        }
      );

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.message || "Failed to create adjustment");
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || "An error occurred");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex min-h-screen items-center justify-center p-4">
        {/* Backdrop */}
        <div className="fixed inset-0 bg-black bg-opacity-50" onClick={onClose} />

        {/* Modal */}
        <div className="relative bg-white rounded-lg shadow-xl max-w-lg w-full">
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900">
              Add {section} Adjustment
            </h3>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="p-4 space-y-4">
            {/* Line Item Selection */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Line Item
              </label>
              <select
                value={lineItem}
                onChange={(e) => setLineItem(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">Select a line item...</option>
                {LINE_ITEM_OPTIONS[section].map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
                <option value="custom">Custom (enter below)</option>
              </select>
            </div>

            {/* Custom Line Item */}
            {lineItem === "custom" && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Custom Line Item Name
                </label>
                <input
                  type="text"
                  value={customLineItem}
                  onChange={(e) => setCustomLineItem(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="Enter custom line item name"
                />
              </div>
            )}

            {/* Adjustment Type */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Adjustment Type
              </label>
              <div className="flex gap-4">
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    checked={adjustmentType === "addition"}
                    onChange={() => setAdjustmentType("addition")}
                    className="text-blue-600"
                  />
                  <span className="text-sm">Add new line</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    checked={adjustmentType === "override"}
                    onChange={() => setAdjustmentType("override")}
                    className="text-blue-600"
                  />
                  <span className="text-sm">Override existing</span>
                </label>
              </div>
            </div>

            {/* Amount */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Amount ({currency})
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="flex-1 border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="0.00"
                  step="0.01"
                />
                <div className="flex border border-gray-300 rounded-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setIsInflow(true)}
                    className={`px-3 py-2 text-sm ${
                      isInflow
                        ? "bg-green-100 text-green-700"
                        : "bg-white text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    Inflow
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsInflow(false)}
                    className={`px-3 py-2 text-sm border-l ${
                      !isInflow
                        ? "bg-red-100 text-red-700"
                        : "bg-white text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    Outflow
                  </button>
                </div>
              </div>
              <p className="text-xs text-gray-500 mt-1">
                {isInflow ? "Cash received (positive)" : "Cash paid (negative)"}
              </p>
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Description
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                placeholder="Describe the reason for this adjustment..."
              />
            </div>

            {/* Error Message */}
            {error && (
              <div className="flex items-center gap-2 text-red-600 text-sm">
                <AlertCircle className="w-4 h-4" />
                {error}
              </div>
            )}

            {/* Actions */}
            <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {loading ? "Saving..." : "Save Adjustment"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default CashFlowAdjustmentModal;

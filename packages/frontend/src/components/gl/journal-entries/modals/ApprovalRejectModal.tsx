// FILE: packages/frontend/src/components/gl/journal-entries/modals/ApprovalRejectModal.tsx
// Modal for approving or rejecting journal entries

import React, { useState } from "react";
import { X, CheckCircle, XCircle } from "lucide-react";
import { formatCurrency } from "../../../../utils/currencyUtils";
import { formatDate } from "../../../../utils/dateUtils";
import { JournalEntry } from "../types";

interface ApprovalRejectModalProps {
  entry: JournalEntry;
  companyCurrency: string;
  onClose: () => void;
  onApprove: (comments?: string) => void;
  onReject: (reason: string) => void;
}

export const ApprovalRejectModal: React.FC<ApprovalRejectModalProps> = ({
  entry,
  companyCurrency,
  onClose,
  onApprove,
  onReject,
}) => {
  const [action, setAction] = useState<"approve" | "reject">("approve");
  const [comments, setComments] = useState("");

  const handleSubmit = () => {
    if (action === "reject" && !comments.trim()) {
      alert("Rejection reason is required");
      return;
    }

    if (action === "approve") {
      onApprove(comments || undefined);
    } else {
      onReject(comments);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-xl font-bold text-gray-900">
            {action === "approve" ? "Approve & Post" : "Reject"} Journal Entry
          </h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="p-6">
          <div className="mb-4 p-4 bg-gray-50 rounded-lg">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="font-medium">Reference:</span>{" "}
                {entry.referenceNumber}
              </div>
              <div>
                <span className="font-medium">Date:</span>{" "}
                {formatDate(entry.transactionDate)}
              </div>
              <div className="col-span-2">
                <span className="font-medium">Description:</span>{" "}
                {entry.description}
              </div>
              <div>
                <span className="font-medium">Amount:</span>{" "}
                {formatCurrency(entry.totalAmountFunctional, companyCurrency)}
              </div>
            </div>
          </div>

          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Action
            </label>
            <div className="flex space-x-4">
              <label className="flex items-center">
                <input
                  type="radio"
                  value="approve"
                  checked={action === "approve"}
                  onChange={() => setAction("approve")}
                  className="mr-2"
                />
                <CheckCircle className="h-5 w-5 text-green-600 mr-1" />
                Approve & Post to GL
              </label>
              <label className="flex items-center">
                <input
                  type="radio"
                  value="reject"
                  checked={action === "reject"}
                  onChange={() => setAction("reject")}
                  className="mr-2"
                />
                <XCircle className="h-5 w-5 text-red-600 mr-1" />
                Reject
              </label>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {action === "approve"
                ? "Comments (Optional)"
                : "Rejection Reason *"}
            </label>
            <textarea
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              rows={4}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder={
                action === "approve"
                  ? "Enter any comments..."
                  : "Please provide a reason for rejection..."
              }
            />
          </div>
        </div>

        <div className="px-6 py-4 border-t border-gray-200 flex justify-end space-x-3">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            className={`px-4 py-2 text-white rounded-lg ${
              action === "approve"
                ? "bg-green-600 hover:bg-green-700"
                : "bg-red-600 hover:bg-red-700"
            }`}
          >
            {action === "approve" ? "Approve & Post to GL" : "Reject Entry"}
          </button>
        </div>
      </div>
    </div>
  );
};

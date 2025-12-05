// FILE: packages/frontend/src/components/gl/journal-entries/modals/ViewJournalEntryModal.tsx
// Read-only view modal for journal entries

import React from "react";
import { X, RotateCcw } from "lucide-react";
import { formatCurrency } from "../../../../utils/currencyUtils";
import { JournalEntry } from "../types";
import { parseAmount } from "../utils";
import { AttachmentManager } from "../components/AttachmentManager";

interface ViewJournalEntryModalProps {
  entry: JournalEntry;
  companyCurrency: string;
  onClose: () => void;
}

export const ViewJournalEntryModal: React.FC<ViewJournalEntryModalProps> = ({
  entry,
  companyCurrency,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-xl font-bold text-gray-900">
            Journal Entry: {entry.referenceNumber}
          </h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-2 gap-4 mb-6">
            <div>
              <p className="text-sm text-gray-500">Date</p>
              <p className="font-medium">
                {new Date(entry.transactionDate).toLocaleDateString()}
              </p>
            </div>
            <div>
              <p className="text-sm text-gray-500">Status</p>
              <p className="font-medium">{entry.status}</p>
            </div>
            <div className="col-span-2">
              <p className="text-sm text-gray-500">Description</p>
              <p className="font-medium">{entry.description}</p>
            </div>
          </div>

          {/* Reversal Information */}
          {(entry.reversalEntry || entry.reversedFrom) && (
            <div className="mb-6 p-4 bg-purple-50 border border-purple-200 rounded-lg">
              <div className="flex items-center mb-2">
                <RotateCcw className="h-5 w-5 text-purple-600 mr-2" />
                <h4 className="font-semibold text-purple-900">
                  Reversal Information
                </h4>
              </div>

              {entry.reversalEntry && (
                <div className="text-sm text-purple-800">
                  <p className="mb-1">
                    <strong>This entry has been reversed</strong>
                  </p>
                  <p>
                    Reversal Entry:{" "}
                    <span className="font-medium">
                      {entry.reversalEntry.referenceNumber}
                    </span>{" "}
                    dated{" "}
                    <span className="font-medium">
                      {new Date(
                        entry.reversalEntry.transactionDate
                      ).toLocaleDateString()}
                    </span>
                  </p>
                  <p className="mt-2 text-xs text-purple-600 italic">
                    Both this entry and the reversal entry appear in the ledger
                    with a net effect of zero.
                  </p>
                </div>
              )}

              {entry.reversedFrom && (
                <div className="text-sm text-purple-800">
                  <p className="mb-1">
                    <strong>This is a reversal entry</strong>
                  </p>
                  <p>
                    Original Entry:{" "}
                    <span className="font-medium">
                      {entry.reversedFrom.referenceNumber}
                    </span>{" "}
                    dated{" "}
                    <span className="font-medium">
                      {new Date(
                        entry.reversedFrom.transactionDate
                      ).toLocaleDateString()}
                    </span>
                  </p>
                  <p className="mt-2 text-xs text-purple-600 italic">
                    This entry reverses the original by flipping all debits and
                    credits.
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                    Account
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                    Entity
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                    Description
                  </th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">
                    Debit
                  </th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">
                    Credit
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {entry.lines.map((line) => (
                  <tr key={line.id}>
                    <td className="px-4 py-2 text-sm">
                      {line.accountCode} - {line.accountName}
                    </td>
                    <td className="px-4 py-2 text-sm text-gray-600">
                      {line.entityName || "-"}
                    </td>
                    <td className="px-4 py-2 text-sm">{line.description}</td>
                    <td className="px-4 py-2 text-sm text-right">
                      {parseAmount(line.debit) > 0
                        ? formatCurrency(parseAmount(line.debit), companyCurrency)
                        : "-"}
                    </td>
                    <td className="px-4 py-2 text-sm text-right">
                      {parseAmount(line.credit) > 0
                        ? formatCurrency(
                            parseAmount(line.credit),
                            companyCurrency
                          )
                        : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Attachments */}
          <AttachmentManager
            journalEntryId={entry.id}
            attachments={entry.attachments || []}
            onAttachmentsChange={() => {}}
            readOnly={true}
          />
        </div>

        <div className="px-6 py-4 border-t border-gray-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

// FILE: packages/frontend/src/components/gl/tabs/GLReconciliationTab.tsx
// GL Reconciliation - Reconcile GL to source systems (Coming Soon)
import React from "react";
import { RefreshCw, Wrench } from "lucide-react";

interface GLReconciliationTabProps {
  selectedCompanyId: string;
}

const GLReconciliationTab: React.FC<GLReconciliationTabProps> = ({ selectedCompanyId }) => {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-12">
      <div className="max-w-2xl mx-auto text-center">
        <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-purple-100 mb-6">
          <RefreshCw className="h-10 w-10 text-purple-600" />
        </div>

        <h3 className="text-2xl font-bold text-gray-900 mb-3">
          GL Reconciliation
        </h3>

        <p className="text-gray-600 mb-6">
          Reconcile general ledger balances to source systems including payroll, AR, AP, and other subsystems.
        </p>

        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6 mb-6">
          <div className="flex items-start">
            <Wrench className="h-6 w-6 text-yellow-600 mt-0.5 mr-3 flex-shrink-0" />
            <div className="text-left">
              <h4 className="text-sm font-semibold text-yellow-900 mb-2">
                Feature Coming Soon
              </h4>
              <p className="text-sm text-yellow-800">
                This feature is currently under development. It will allow you to:
              </p>
              <ul className="mt-3 space-y-1 text-sm text-yellow-800">
                <li className="flex items-start">
                  <span className="mr-2">•</span>
                  <span>Compare GL balances with payroll, AR, and AP subsystems</span>
                </li>
                <li className="flex items-start">
                  <span className="mr-2">•</span>
                  <span>Identify and investigate reconciling items and variances</span>
                </li>
                <li className="flex items-start">
                  <span className="mr-2">•</span>
                  <span>Track reconciliation status by account and period</span>
                </li>
                <li className="flex items-start">
                  <span className="mr-2">•</span>
                  <span>Generate reconciliation reports and audit trails</span>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="text-sm text-gray-500">
          Company ID: {selectedCompanyId}
        </div>
      </div>
    </div>
  );
};

export default GLReconciliationTab;

import React, { ReactNode } from 'react';
import { ErrorBoundary } from '../ui/error-boundary';
import { AlertTriangle, RefreshCw, BarChart3, HelpCircle } from 'lucide-react';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';

interface PayrollErrorBoundaryProps {
  children: ReactNode;
  section?: 'payroll-processing' | 'employee-list' | 'deductions' | 'advances' | 'reports' | 'general';
  resetKeys?: Array<string | number>;
  onReset?: () => void;
}

const PayrollErrorFallback: React.FC<{
  section?: string;
  onReset?: () => void;
  error?: Error;
}> = ({ section, onReset, error }) => {
  const sectionNames: Record<string, string> = {
    'payroll-processing': 'Payroll Processing',
    'employee-list': 'Employee List',
    'deductions': 'Deductions Management',
    'advances': 'Salary Advances',
    'reports': 'Payroll Reports',
    'general': 'Payroll Management',
  };

  const sectionName = section ? sectionNames[section] || section : 'This section';

  return (
    <div className="p-6 bg-gray-50 min-h-[400px] flex items-center justify-center">
      <Card className="max-w-lg w-full border-red-200">
        <CardHeader className="border-b border-red-100">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-red-100 rounded-lg">
              <AlertTriangle className="h-5 w-5 text-red-600" />
            </div>
            <div className="flex-1">
              <CardTitle className="text-lg text-red-900">
                {sectionName} Unavailable
              </CardTitle>
              <p className="text-sm text-gray-600 mt-1">
                An error occurred while loading this section.
              </p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-6 space-y-4">
          {/* User-friendly message */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-start gap-2">
              <HelpCircle className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-medium text-blue-900 mb-1">What can you do?</p>
                <ul className="list-disc list-inside text-blue-800 space-y-1">
                  <li>Click "Try Again" to reload this section</li>
                  <li>Try accessing other sections of the payroll system</li>
                  <li>Check your internet connection</li>
                  <li>If the issue persists, contact support</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Development error details */}
          {process.env.NODE_ENV === 'development' && error && (
            <div className="bg-gray-900 text-gray-100 p-3 rounded-lg">
              <p className="font-semibold text-red-400 text-sm mb-2">
                Development Error:
              </p>
              <pre className="text-xs whitespace-pre-wrap text-gray-300">
                {error.message}
              </pre>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center gap-3 pt-2">
            <Button
              onClick={onReset || (() => window.location.reload())}
              className="flex-1"
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              Try Again
            </Button>
            <Button
              variant="outline"
              onClick={() => (window.location.href = '/payroll')}
              className="flex-1"
            >
              <BarChart3 className="h-4 w-4 mr-2" />
              Go to Payroll Home
            </Button>
          </div>

          {/* Support info */}
          <div className="text-xs text-gray-500 text-center pt-2">
            Your payroll data is safe. No data was lost due to this error.
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

/**
 * Payroll-specific Error Boundary
 *
 * Wraps payroll components with error handling and provides
 * context-appropriate fallback UI for different sections.
 *
 * Features:
 * - Section-specific error messages
 * - Isolated error handling (errors don't crash entire app)
 * - Automatic error logging
 * - Reset functionality
 *
 * @example
 * ```tsx
 * <PayrollErrorBoundary section="payroll-processing">
 *   <PayrollProcessing />
 * </PayrollErrorBoundary>
 * ```
 */
export const PayrollErrorBoundary: React.FC<PayrollErrorBoundaryProps> = ({
  children,
  section = 'general',
  resetKeys,
  onReset,
}) => {
  const handleError = (error: Error, errorInfo: React.ErrorInfo) => {
    // Log to console in development
    if (process.env.NODE_ENV === 'development') {
      console.error(`[Payroll Error - ${section}]:`, error, errorInfo);
    }

    // TODO: Log to error reporting service
    // logToSentry({
    //   error,
    //   errorInfo,
    //   tags: {
    //     section,
    //     module: 'payroll',
    //   },
    // });
  };

  return (
    <ErrorBoundary
      fallback={
        <PayrollErrorFallback
          section={section}
          onReset={onReset}
        />
      }
      onError={handleError}
      resetKeys={resetKeys}
      onReset={onReset}
      isolate={true}
    >
      {children}
    </ErrorBoundary>
  );
};

/**
 * Higher-order component to wrap any component with PayrollErrorBoundary
 */
export function withPayrollErrorBoundary<P extends object>(
  Component: React.ComponentType<P>,
  section?: PayrollErrorBoundaryProps['section']
) {
  return (props: P) => (
    <PayrollErrorBoundary section={section}>
      <Component {...props} />
    </PayrollErrorBoundary>
  );
}

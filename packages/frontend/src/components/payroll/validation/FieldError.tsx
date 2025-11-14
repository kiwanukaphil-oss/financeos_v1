import React from 'react';
import { AlertCircle } from 'lucide-react';

interface FieldErrorProps {
  error?: string;
  className?: string;
}

/**
 * Field Error Component
 *
 * Displays validation errors below form fields
 * Auto-scrolls to first error when validation fails
 */
export const FieldError: React.FC<FieldErrorProps> = ({ error, className = '' }) => {
  if (!error) return null;

  return (
    <div
      className={`flex items-start gap-1.5 mt-1.5 text-sm text-red-600 ${className}`}
      data-error="true"
      role="alert"
      aria-live="polite"
    >
      <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
      <span>{error}</span>
    </div>
  );
};

/**
 * Get field error classes for styling
 */
export const getFieldErrorClass = (hasError: boolean): string => {
  return hasError
    ? 'border-red-300 focus:border-red-500 focus:ring-red-500 bg-red-50'
    : 'border-gray-300 focus:border-blue-500 focus:ring-blue-500';
};

/**
 * Check if a field has an error
 */
export const hasFieldError = (
  errors: Record<string, string>,
  fieldName: string
): boolean => {
  return !!errors[fieldName];
};

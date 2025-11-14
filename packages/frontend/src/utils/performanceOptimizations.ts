/**
 * Performance Optimization Utilities
 *
 * Helper functions and patterns for React performance optimization
 */

import { useRef, useEffect } from 'react';

/**
 * Hook to detect unnecessary re-renders in development
 *
 * Usage:
 * ```tsx
 * useWhyDidYouUpdate('ComponentName', { prop1, prop2, state1 });
 * ```
 */
export function useWhyDidYouUpdate(name: string, props: Record<string, any>) {
  const previousProps = useRef<Record<string, any>>();

  useEffect(() => {
    if (previousProps.current) {
      const allKeys = Object.keys({ ...previousProps.current, ...props });
      const changedProps: Record<string, { from: any; to: any }> = {};

      allKeys.forEach((key) => {
        if (previousProps.current![key] !== props[key]) {
          changedProps[key] = {
            from: previousProps.current![key],
            to: props[key],
          };
        }
      });

      if (Object.keys(changedProps).length > 0) {
        console.log('[why-did-you-update]', name, changedProps);
      }
    }

    previousProps.current = props;
  });
}

/**
 * Debounce helper for expensive operations
 */
export function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeout: NodeJS.Timeout | null = null;

  return function executedFunction(...args: Parameters<T>) {
    const later = () => {
      timeout = null;
      func(...args);
    };

    if (timeout) clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

/**
 * Throttle helper for high-frequency events
 */
export function throttle<T extends (...args: any[]) => any>(
  func: T,
  limit: number
): (...args: Parameters<T>) => void {
  let inThrottle: boolean;

  return function executedFunction(...args: Parameters<T>) {
    if (!inThrottle) {
      func(...args);
      inThrottle = true;
      setTimeout(() => (inThrottle = false), limit);
    }
  };
}

/**
 * Memoization Guidelines:
 *
 * Use useMemo when:
 * - Expensive calculations (filtering, sorting, reducing large arrays)
 * - Object/array creation that's passed to child components
 * - Derived state calculations
 *
 * Use useCallback when:
 * - Functions passed as props to memoized child components
 * - Functions used in dependency arrays of other hooks
 * - Event handlers in lists (to prevent recreating on every render)
 *
 * Use React.memo when:
 * - Component renders often with same props
 * - Component is expensive to render
 * - Component receives object/array props
 *
 * DON'T memoize when:
 * - Calculation is trivial (< 1ms)
 * - Value is primitive and changes frequently
 * - Component is lightweight
 */

/**
 * Performance budget constants
 */
export const PERFORMANCE_BUDGETS = {
  // Maximum time for component render (ms)
  MAX_RENDER_TIME: 16, // 60fps = 16.67ms per frame

  // Thresholds for memoization
  MIN_ITEMS_FOR_MEMO: 50, // Memoize filtering/sorting for 50+ items
  MIN_CALCULATION_TIME: 1, // Memoize if calculation takes > 1ms

  // Virtual scrolling thresholds
  VIRTUAL_SCROLL_THRESHOLD: 100, // Use virtual scrolling for 100+ items

  // Pagination defaults
  DEFAULT_PAGE_SIZE: 25,
  MAX_PAGE_SIZE: 100,
} as const;

/**
 * Check if array should be memoized
 */
export function shouldMemoizeArray<T>(arr: T[]): boolean {
  return arr.length >= PERFORMANCE_BUDGETS.MIN_ITEMS_FOR_MEMO;
}

/**
 * Compare arrays for equality (shallow)
 */
export function arrayEquals<T>(a: T[], b: T[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((item, index) => item === b[index]);
}

/**
 * Compare objects for equality (shallow)
 */
export function shallowEqual(obj1: any, obj2: any): boolean {
  const keys1 = Object.keys(obj1);
  const keys2 = Object.keys(obj2);

  if (keys1.length !== keys2.length) return false;

  return keys1.every((key) => obj1[key] === obj2[key]);
}

export const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
export const isValidPeriod = (v: any): v is string => typeof v === 'string' && PERIOD_RE.test(v);
export const isNonNegNumber = (v: any): v is number => typeof v === 'number' && isFinite(v) && v >= 0;


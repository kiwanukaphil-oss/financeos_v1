import React, { useState, useEffect } from 'react';

export type PeriodType = 'month' | 'quarter' | 'year' | 'range';

interface PeriodSelectorProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
}

export const PeriodSelector: React.FC<PeriodSelectorProps> = ({
  value,
  onChange,
  label = "Period"
}) => {
  const detectPeriodType = (val: string): PeriodType => {
    if (/^\d{4}-\d{2}$/.test(val)) return 'month';
    if (/^\d{4}-Q[1-4]$/.test(val)) return 'quarter';
    if (/^\d{4}$/.test(val)) return 'year';
    if (/^\d{4}-\d{2}:\d{4}-\d{2}$/.test(val)) return 'range';
    return 'month';
  };

  const [periodType, setPeriodType] = useState<PeriodType>(detectPeriodType(value));

  // Update period type when value changes externally
  useEffect(() => {
    setPeriodType(detectPeriodType(value));
  }, [value]);

  const handleTypeChange = (type: PeriodType) => {
    setPeriodType(type);
    // Reset to current period in new format
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const quarter = Math.ceil((now.getMonth() + 1) / 3);

    switch(type) {
      case 'month':
        onChange(`${year}-${month}`);
        break;
      case 'quarter':
        onChange(`${year}-Q${quarter}`);
        break;
      case 'year':
        onChange(`${year}`);
        break;
      case 'range':
        onChange(`${year}-01:${year}-${month}`);
        break;
    }
  };

  return (
    <div className="space-y-3">
      <label className="block text-sm font-medium text-gray-700">{label}</label>

      {/* Period Type Selector */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => handleTypeChange('month')}
          className={`px-3 py-1 text-sm rounded ${
            periodType === 'month'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
          }`}
        >
          Month
        </button>
        <button
          type="button"
          onClick={() => handleTypeChange('quarter')}
          className={`px-3 py-1 text-sm rounded ${
            periodType === 'quarter'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
          }`}
        >
          Quarter
        </button>
        <button
          type="button"
          onClick={() => handleTypeChange('year')}
          className={`px-3 py-1 text-sm rounded ${
            periodType === 'year'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
          }`}
        >
          Year
        </button>
        <button
          type="button"
          onClick={() => handleTypeChange('range')}
          className={`px-3 py-1 text-sm rounded ${
            periodType === 'range'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
          }`}
        >
          Range
        </button>
      </div>

      {/* Period Input - changes based on type */}
      {periodType === 'month' && (
        <input
          type="month"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
        />
      )}

      {periodType === 'quarter' && (
        <div className="flex gap-2">
          <select
            value={value.split('-')[0] || new Date().getFullYear().toString()}
            onChange={(e) => {
              const quarter = value.split('-Q')[1] || '1';
              onChange(`${e.target.value}-Q${quarter}`);
            }}
            className="block w-1/2 px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
          >
            {Array.from({ length: 10 }, (_, i) => new Date().getFullYear() - 5 + i).map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          <select
            value={value.split('-Q')[1] || '1'}
            onChange={(e) => {
              const year = value.split('-')[0];
              onChange(`${year}-Q${e.target.value}`);
            }}
            className="block w-1/2 px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
          >
            <option value="1">Q1 (Jan-Mar)</option>
            <option value="2">Q2 (Apr-Jun)</option>
            <option value="3">Q3 (Jul-Sep)</option>
            <option value="4">Q4 (Oct-Dec)</option>
          </select>
        </div>
      )}

      {periodType === 'year' && (
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
        >
          {Array.from({ length: 10 }, (_, i) => new Date().getFullYear() - 5 + i).map(y => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      )}

      {periodType === 'range' && (
        <div className="flex gap-2 items-center">
          <input
            type="month"
            value={value.split(':')[0] || ''}
            onChange={(e) => {
              const end = value.split(':')[1] || e.target.value;
              onChange(`${e.target.value}:${end}`);
            }}
            className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
          />
          <span className="text-gray-500">to</span>
          <input
            type="month"
            value={value.split(':')[1] || value.split(':')[0] || ''}
            onChange={(e) => {
              const start = value.split(':')[0];
              onChange(`${start}:${e.target.value}`);
            }}
            className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
          />
        </div>
      )}
    </div>
  );
};

/** How a table cell or a stat shows its value. */
export type ValueFormat =
  | 'text' | 'number' | 'integer' | 'currency' | 'percent' | 'date' | 'datetime' | 'boolean';

export interface ValueFormatOptions {
  format?: ValueFormat;
  /** ISO 4217 code. Used by `currency`. */
  currency?: string;
  decimals?: number;
}

export const EMPTY_VALUE = '–';

const toDate = (value: unknown): Date | null => {
  const date = new Date(value as string | number);
  return Number.isNaN(date.getTime()) ? null : date;
};

/**
 * Formats a value in the reader's locale. A value that does not fit the format
 * is shown as it is: a wrong column format should not hide the data.
 */
export const formatValue = (value: unknown, options: ValueFormatOptions = {}): string => {
  if (value === null || value === undefined || value === '') return EMPTY_VALUE;
  const { format = 'text', currency = 'USD', decimals } = options;
  const digits = decimals === undefined ? {} : { minimumFractionDigits: decimals, maximumFractionDigits: decimals };

  if (['number', 'integer', 'currency', 'percent'].includes(format)) {
    const amount = Number(value);
    if (Number.isNaN(amount)) return String(value);
    try {
      switch (format) {
        case 'integer': return new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(amount);
        case 'currency': return new Intl.NumberFormat(undefined, { style: 'currency', currency, ...digits }).format(amount);
        // 12.5 means 12.5 %, which is how people write it.
        case 'percent': return `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 1, ...digits }).format(amount)}%`;
        default: return new Intl.NumberFormat(undefined, digits).format(amount);
      }
    } catch {
      // Not a currency the browser knows.
      return `${amount} ${currency}`;
    }
  }
  if (format === 'date' || format === 'datetime') {
    const date = toDate(value);
    if (!date) return String(value);
    return format === 'date' ? date.toLocaleDateString() : date.toLocaleString();
  }
  if (format === 'boolean') return value === true || value === 'true' ? 'Yes' : 'No';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
};

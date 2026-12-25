import type { InvoiceLineItem } from '../types/proofloop';

export interface CurrencyConfig {
  code: string;
  name: string;
  decimals: number;
}

export const SUPPORTED_CURRENCIES: CurrencyConfig[] = [
  { code: 'USD', name: 'US Dollar ($)', decimals: 2 },
  { code: 'EUR', name: 'Euro (€)', decimals: 2 },
  { code: 'GBP', name: 'British Pound (£)', decimals: 2 },
  { code: 'AUD', name: 'Australian Dollar (A$)', decimals: 2 },
  { code: 'CAD', name: 'Canadian Dollar (C$)', decimals: 2 },
  { code: 'SGD', name: 'Singapore Dollar (S$)', decimals: 2 },
  { code: 'INR', name: 'Indian Rupee (₹)', decimals: 2 },
  { code: 'AED', name: 'UAE Dirham (AED)', decimals: 2 },
  { code: 'JPY', name: 'Japanese Yen (¥)', decimals: 0 },
];

export const COMMON_TIMEZONES: string[] = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

export function getCurrencyDecimals(currency: string): number {
  return SUPPORTED_CURRENCIES.find((c) => c.code === currency)?.decimals ?? 2;
}

/**
 * Parses a decimal string or number into integer minor units without floating-point drift.
 */
export function toMinorUnits(input: string | number, currency = 'USD'): number {
  const decimals = getCurrencyDecimals(currency);
  const str = String(input).trim().replace(/,/g, '');
  if (!str || Number.isNaN(Number(str))) return 0;
  const negative = str.startsWith('-');
  const unsigned = negative ? str.slice(1) : str;
  const [wholePart = '0', fracPart = ''] = unsigned.split('.');
  const cleanWhole = wholePart.replace(/\D/g, '') || '0';
  const paddedFrac = (fracPart.replace(/\D/g, '') + '0'.repeat(decimals)).slice(0, decimals);
  const factor = 10 ** decimals;
  const units = Number(cleanWhole) * factor + (decimals > 0 ? Number(paddedFrac) : 0);
  return negative ? -units : units;
}

export function fromMinorUnits(units: number, currency = 'USD'): number {
  const decimals = getCurrencyDecimals(currency);
  return units / 10 ** decimals;
}

export function formatMoney(units: number, currency = 'USD'): string {
  const decimals = getCurrencyDecimals(currency);
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(units / 10 ** decimals);
  } catch {
    return `${currency} ${(units / 10 ** decimals).toFixed(decimals)}`;
  }
}

export function computeLineTotalCents(quantity: number, unitPriceCents: number): number {
  const safeQty = Math.max(0, Math.round(quantity * 100));
  return Math.round((safeQty * unitPriceCents) / 100);
}

export function computeInvoiceTotals(
  items: InvoiceLineItem[],
  taxRateBps: number,
): { subtotalCents: number; taxCents: number; totalCents: number } {
  const subtotalCents = items.reduce((acc, item) => acc + Math.round(item.lineTotalCents), 0);
  const safeBps = Math.max(0, Math.min(5000, Math.round(taxRateBps)));
  const taxCents = Math.round((subtotalCents * safeBps) / 10000);
  const totalCents = subtotalCents + taxCents;
  return { subtotalCents, taxCents, totalCents };
}

export function formatTimestamp(value: unknown, timezone = 'UTC'): string {
  if (!value) return '—';
  let date: Date | null = null;
  if (typeof value === 'string') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) date = parsed;
  } else if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    date = (value as { toDate: () => Date }).toDate();
  } else if (value instanceof Date) {
    date = value;
  }
  if (!date) return '—';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: timezone || 'UTC',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
}

export function toDateOnlyString(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function addDaysToDateString(dateStr: string, days: number): string {
  const base = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return dateStr;
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

export function daysBetweenDates(startStr: string, endStr: string): number {
  const a = new Date(`${startStr}T00:00:00Z`).getTime();
  const b = new Date(`${endStr}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}

import { Pipe, PipeTransform } from '@angular/core';

/**
 * Formats money for display only.
 * Pass minor = true when the stored value is in minor units (for example cents).
 */
@Pipe({ name: 'money', standalone: true })
export class MoneyPipe implements PipeTransform {
  transform(
    value: number | string | null | undefined,
    currency = 'USD',
    minor = false,
    locale = 'en-US'
  ): string {
    if (value === null || value === undefined || value === '') return '—';

    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return '—';

    const amount = minor ? numeric / 100 : numeric;

    try {
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(amount);
    } catch {
      return `${amount.toFixed(2)} ${currency}`;
    }
  }
}

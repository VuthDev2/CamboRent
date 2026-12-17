import { Pipe, PipeTransform } from '@angular/core';
import { DatePipe } from '@angular/common';

const PORTAL_TIMEZONE = 'Asia/Phnom_Penh';

/**
 * Date pipe for the vendor portal.
 * API dates are UTC; this pipe shows them in Phnom Penh time.
 */
@Pipe({ name: 'appDate', standalone: true })
export class AppDatePipe implements PipeTransform {
  private cache = new Map<string, DatePipe>();

  transform(
    value: string | number | Date | null | undefined,
    format = 'dd MMM yyyy, HH:mm',
    lang = 'en'
  ): string {
    if (!value) return '—';

    const key = `${lang}:${format}`;
    if (!this.cache.has(key)) {
      this.cache.set(key, new DatePipe(lang));
    }

    return this.cache.get(key)!.transform(value, format, PORTAL_TIMEZONE) || '—';
  }
}

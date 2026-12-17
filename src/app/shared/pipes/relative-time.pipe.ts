import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'relativeTime', standalone: true })
export class RelativeTimePipe implements PipeTransform {
  transform(value: string | number | Date | null | undefined, lang = 'en'): string {
    if (!value) return '—';

    const date = new Date(value);
    const diffMs = date.getTime() - Date.now();
    const absMs = Math.abs(diffMs);

    const units: Array<{ unit: Intl.RelativeTimeFormatUnit; ms: number }> = [
      { unit: 'year', ms: 365 * 24 * 3600 * 1000 },
      { unit: 'month', ms: 30 * 24 * 3600 * 1000 },
      { unit: 'day', ms: 24 * 3600 * 1000 },
      { unit: 'hour', ms: 3600 * 1000 },
      { unit: 'minute', ms: 60 * 1000 },
    ];

    const match = units.find((item) => absMs >= item.ms) || units[units.length - 1];
    const amount = Math.round(diffMs / match.ms);

    try {
      return new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }).format(amount, match.unit);
    } catch {
      return date.toISOString();
    }
  }
}

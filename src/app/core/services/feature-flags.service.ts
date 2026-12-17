import { Injectable, signal } from '@angular/core';

/**
 * Small, typed switches for modules that are built but not launched yet.
 * Read them in navigation and guards, not inside page templates.
 */
@Injectable({ providedIn: 'root' })
export class FeatureFlagsService {
  readonly messages = signal(false);
  readonly reports = signal(false);
  readonly team = signal(false);
  readonly earningsStatements = signal(false);
}

import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { statusMeta } from './status-map';

@Component({
  selector: 'v-status-chip',
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span
      class="v-status-chip"
      [class.tone-pending]="meta().tone === 'pending'"
      [class.tone-upcoming]="meta().tone === 'upcoming'"
      [class.tone-active]="meta().tone === 'active'"
      [class.tone-done]="meta().tone === 'done'"
      [class.tone-danger]="meta().tone === 'danger'"
      role="status"
    >
      <span class="material-symbols-outlined" aria-hidden="true">{{ meta().icon }}</span>
      {{ (label() || meta().key) | translate }}
    </span>
  `,
  styles: [
    `
      .v-status-chip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 3px 10px 3px 6px;
        border-radius: 9999px;
        border: 1px solid transparent;
        font-size: 12px;
        line-height: 16px;
        font-weight: 600;
        white-space: nowrap;
      }
      .v-status-chip .material-symbols-outlined {
        font-size: 15px;
      }
      .tone-pending {
        color: var(--v-pending-fg);
        background: var(--v-pending-bg);
        border-color: var(--v-pending-border);
      }
      .tone-upcoming {
        color: var(--v-upcoming-fg);
        background: var(--v-upcoming-bg);
        border-color: var(--v-upcoming-border);
      }
      .tone-active {
        color: var(--v-active-fg);
        background: var(--v-active-bg);
        border-color: var(--v-active-border);
      }
      .tone-done {
        color: var(--v-done-fg);
        background: var(--v-done-bg);
        border-color: var(--v-done-border);
      }
      .tone-danger {
        color: var(--v-danger-fg);
        background: var(--v-danger-bg);
        border-color: var(--v-danger-border);
      }
    `,
  ],
})
export class StatusChipComponent {
  readonly status = input.required<string>();
  // Optional translated label. When empty, the shared key is used.
  readonly label = input<string>('');
  readonly meta = computed(() => statusMeta(this.status()));
}

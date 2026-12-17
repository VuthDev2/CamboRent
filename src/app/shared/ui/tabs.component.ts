import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

export interface TabItem {
  id: string;
  label: string;
  count?: number;
}

@Component({
  selector: 'v-tabs',
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Tabs">
      @for (tab of items(); track tab.id) {
        <button
          type="button"
          role="tab"
          class="tab"
          [class.is-active]="active() === tab.id"
          [attr.aria-selected]="active() === tab.id"
          (click)="active.set(tab.id)"
        >
          {{ tab.label | translate }}
          @if (tab.count !== undefined) {
            <span class="count" [class.count-has]="tab.count > 0">{{ tab.count }}</span>
          }
        </button>
      }
    </div>
  `,
  styles: [
    `
      .tab {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        min-height: 40px;
        padding: 0 12px;
        border: none;
        border-bottom: 2px solid transparent;
        background: transparent;
        color: var(--v-text-muted);
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        transition: color 0.15s ease, border-color 0.15s ease;
      }
      .tab:hover { color: var(--v-text); }
      .tab:focus-visible {
        outline: 2px solid var(--v-accent);
        outline-offset: -2px;
        border-radius: 6px;
      }
      .tab.is-active {
        color: var(--v-brand);
        border-bottom-color: var(--v-brand);
      }
      .count {
        min-width: 20px;
        height: 20px;
        padding: 0 6px;
        border-radius: 9999px;
        background: var(--v-surface-3);
        color: var(--v-text-muted);
        font-size: 11px;
        font-weight: 700;
        line-height: 20px;
        text-align: center;
        font-variant-numeric: tabular-nums;
      }
      .count-has {
        background: var(--v-pending-bg);
        color: var(--v-pending-fg);
      }
    `,
  ],
})
export class TabsComponent {
  readonly items = input.required<TabItem[]>();
  readonly active = model.required<string>();
}

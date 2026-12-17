import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from './toast.service';

@Component({
  selector: 'v-toast-host',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="fixed bottom-4 right-4 z-[1000] flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm"
      aria-live="polite"
      aria-atomic="false"
    >
      @for (toast of toasts.toasts(); track toast.id) {
        <div class="toast" [class]="'toast-' + toast.type" role="status">
          <span class="material-symbols-outlined" style="font-size: 20px" aria-hidden="true">
            {{ toast.type === 'success' ? 'check_circle' : toast.type === 'error' ? 'error' : 'info' }}
          </span>

          <p class="flex-1 text-[13px] leading-[20px] m-0">{{ toast.message }}</p>

          @if (toast.actionLabel) {
            <button type="button" class="action" (click)="runAction(toast.id, toast.action)">
              {{ toast.actionLabel }}
            </button>
          }

          <button type="button" class="close" aria-label="Close" (click)="toasts.dismiss(toast.id)">
            <span class="material-symbols-outlined" style="font-size: 18px">close</span>
          </button>
        </div>
      }
    </div>
  `,
  styles: [
    `
      .toast {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 12px;
        border-radius: var(--v-radius-card);
        border: 1px solid var(--v-border);
        background: var(--v-surface);
        color: var(--v-text);
        box-shadow: var(--v-shadow-pop);
      }
      .toast-success { border-color: var(--v-active-border); }
      .toast-success > .material-symbols-outlined { color: var(--v-active-fg); }
      .toast-error { border-color: var(--v-danger-border); }
      .toast-error > .material-symbols-outlined { color: var(--v-danger-fg); }
      .toast-info { border-color: var(--v-upcoming-border); }
      .toast-info > .material-symbols-outlined { color: var(--v-upcoming-fg); }
      .action {
        border: none;
        background: transparent;
        color: var(--v-brand);
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
      }
      .close {
        border: none;
        background: transparent;
        color: var(--v-text-subtle);
        cursor: pointer;
        display: flex;
        align-items: center;
      }
      .close:focus-visible,
      .action:focus-visible {
        outline: 2px solid var(--v-accent);
        outline-offset: 2px;
        border-radius: 4px;
      }
    `,
  ],
})
export class ToastHostComponent {
  readonly toasts = inject(ToastService);

  runAction(id: number, action?: () => void) {
    action?.();
    this.toasts.dismiss(id);
  }
}

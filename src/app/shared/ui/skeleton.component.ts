import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'v-skeleton',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div [attr.aria-busy]="true" [attr.aria-label]="'Loading'" role="status">
      @switch (variant()) {
        @case ('card') {
          <div class="v-card p-5">
            <div class="bar" style="width: 40%; height: 12px"></div>
            <div class="bar mt-3" style="width: 65%; height: 24px"></div>
            <div class="bar mt-3" style="width: 30%; height: 12px"></div>
          </div>
        }
        @case ('table') {
          <div class="v-card p-2">
            @for (row of rows(); track row) {
              <div class="flex items-center gap-4 px-3 py-3">
                <div class="bar" style="width: 32px; height: 32px; border-radius: 9999px"></div>
                <div class="flex-1">
                  <div class="bar" style="width: 45%; height: 12px"></div>
                  <div class="bar mt-2" style="width: 25%; height: 10px"></div>
                </div>
                <div class="bar" style="width: 72px; height: 12px"></div>
              </div>
            }
          </div>
        }
        @default {
          <div class="bar" [style.width]="width()" style="height: 12px; border-radius: 6px"></div>
        }
      }
    </div>
  `,
  styles: [
    `
      .bar {
        background: var(--v-surface-3);
        border-radius: 6px;
        animation: v-pulse 1.4s ease-in-out infinite;
      }
      @keyframes v-pulse {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.45; }
      }
      @media (prefers-reduced-motion: reduce) {
        .bar { animation: none; }
      }
    `,
  ],
})
export class SkeletonComponent {
  readonly variant = input<'line' | 'card' | 'table'>('line');
  readonly width = input<string>('100%');
  readonly rows = input<number[]>([1, 2, 3, 4]);
}

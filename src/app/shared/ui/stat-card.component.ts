import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'v-stat-card',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading()) {
      <div class="v-card p-5" aria-busy="true" [attr.aria-label]="'VENDOR.COMMON.LOADING' | translate">
        <div class="h-3 w-24 rounded" style="background: var(--v-surface-3)"></div>
        <div class="h-7 w-32 rounded mt-3" style="background: var(--v-surface-3)"></div>
        <div class="h-3 w-20 rounded mt-3" style="background: var(--v-surface-3)"></div>
      </div>
    } @else {
      <div class="v-card p-5 transition-colors" [class.hover:border]="!!link()">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="text-[12px] leading-[16px] font-semibold uppercase tracking-wide m-0" style="color: var(--v-text-subtle)">
              {{ label() | translate }}
            </p>

            <div class="flex items-baseline gap-2 mt-2">
              <span class="text-[24px] leading-[32px] font-bold v-tabular" style="color: var(--v-text)">
                {{ value() }}
              </span>
              @if (trend() !== null) {
                <span
                  class="text-[12px] font-semibold v-tabular"
                  [style.color]="trend()! >= 0 ? 'var(--v-active-fg)' : 'var(--v-danger-fg)'"
                >
                  {{ trend()! >= 0 ? '+' : '' }}{{ trend() }}%
                </span>
              }
            </div>

            @if (hint()) {
              <p class="text-[12px] leading-[16px] mt-1 mb-0" style="color: var(--v-text-subtle)" [title]="hint()! | translate">
                {{ hint() | translate }}
              </p>
            }
          </div>

          @if (icon()) {
            <span
              class="material-symbols-outlined flex-shrink-0"
              style="font-size: 22px; color: var(--v-brand)"
              aria-hidden="true"
            >{{ icon() }}</span>
          }
        </div>

        @if (link()) {
          <a [routerLink]="link()" class="inline-block mt-3 text-[12px] font-semibold underline-offset-2 hover:underline" style="color: var(--v-brand)">
            {{ 'VENDOR.COMMON.VIEW_DETAILS' | translate }}
          </a>
        }
      </div>
    }
  `,
})
export class StatCardComponent {
  readonly label = input.required<string>();
  readonly value = input<string | number>('—');
  readonly hint = input<string>('');
  readonly icon = input<string>('');
  readonly link = input<string>('');
  readonly loading = input<boolean>(false);
  // Only pass a trend when a previous period exists.
  readonly trend = input<number | null>(null);
}

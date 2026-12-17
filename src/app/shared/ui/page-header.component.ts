import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

export interface Breadcrumb {
  label: string;
  link?: string;
}

@Component({
  selector: 'v-page-header',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-6">
      @if (breadcrumbs().length) {
        <nav class="flex items-center gap-1.5 text-[12px] mb-2" style="color: var(--v-text-subtle)" aria-label="Breadcrumb">
          @for (crumb of breadcrumbs(); track crumb.label; let last = $last) {
            @if (crumb.link && !last) {
              <a [routerLink]="crumb.link" class="hover:underline">{{ crumb.label | translate }}</a>
              <span aria-hidden="true">/</span>
            } @else {
              <span [attr.aria-current]="last ? 'page' : null">{{ crumb.label | translate }}</span>
            }
          }
        </nav>
      }

      <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div class="min-w-0">
          <h1
            class="text-[24px] leading-[32px] font-bold tracking-tight m-0"
            style="color: var(--v-text); font-variant-numeric: tabular-nums"
          >
            {{ title() | translate }}
          </h1>
          @if (description()) {
            <p class="text-[14px] leading-[22px] mt-1 mb-0" style="color: var(--v-text-muted)">
              {{ description() | translate }}
            </p>
          }
        </div>

        <div class="flex items-center gap-2 flex-shrink-0">
          <ng-content />
        </div>
      </div>
    </header>
  `,
})
export class PageHeaderComponent {
  readonly title = input.required<string>();
  readonly description = input<string>('');
  readonly breadcrumbs = input<Breadcrumb[]>([]);
}

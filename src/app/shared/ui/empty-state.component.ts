import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'v-empty-state',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col items-center justify-center text-center px-6 py-12">
      <div
        class="w-12 h-12 rounded-full flex items-center justify-center mb-4"
        style="background: var(--v-brand-soft); color: var(--v-brand)"
        aria-hidden="true"
      >
        <span class="material-symbols-outlined" style="font-size: 24px">{{ icon() }}</span>
      </div>

      <h3 class="text-[16px] leading-[24px] font-bold m-0" style="color: var(--v-text)">
        {{ title() | translate }}
      </h3>

      @if (description()) {
        <p class="text-[13px] leading-[20px] mt-1 mb-0 max-w-sm" style="color: var(--v-text-muted)">
          {{ description() | translate }}
        </p>
      }

      @if (actionLabel() && actionLink()) {
        <a [routerLink]="actionLink()" class="v-btn v-btn-primary mt-5">{{ actionLabel() | translate }}</a>
      } @else {
        <div class="mt-5"><ng-content /></div>
      }
    </div>
  `,
})
export class EmptyStateComponent {
  readonly icon = input<string>('inbox');
  readonly title = input.required<string>();
  readonly description = input<string>('');
  readonly actionLabel = input<string>('');
  readonly actionLink = input<string>('');
}

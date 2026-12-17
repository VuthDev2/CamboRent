import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';

/**
 * Temporary page for routes that belong to a later phase.
 * Each route passes a title and description key in its data.
 */
@Component({
  selector: 'app-vendor-placeholder',
  standalone: true,
  imports: [PageHeaderComponent, EmptyStateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="p-4 md:p-8" style="background: var(--v-page); min-height: 100%">
      <div class="max-w-5xl mx-auto">
        <v-page-header [title]="titleKey" [description]="descriptionKey" />

        <div class="v-card">
          <v-empty-state
            icon="construction"
            title="VENDOR.COMMON.COMING_SOON"
            description="VENDOR.COMMON.COMING_SOON_DESC"
          />
        </div>
      </div>
    </div>
  `,
})
export class VendorPlaceholderComponent {
  private readonly route = inject(ActivatedRoute);
  readonly titleKey = (this.route.snapshot.data['titleKey'] as string) || 'VENDOR.COMMON.COMING_SOON';
  readonly descriptionKey = (this.route.snapshot.data['descriptionKey'] as string) || '';
}

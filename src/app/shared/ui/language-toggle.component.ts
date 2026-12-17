import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LanguageService } from '../../core/services/language.service';

@Component({
  selector: 'v-language-toggle',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="inline-flex items-center rounded-lg border p-0.5" style="border-color: var(--v-border-strong)" role="group" aria-label="Language">
      <button
        type="button"
        class="lang-btn"
        [class.is-active]="lang.currentLang() === 'en'"
        [attr.aria-pressed]="lang.currentLang() === 'en'"
        (click)="lang.switchLang('en')"
      >EN</button>
      <button
        type="button"
        class="lang-btn"
        [class.is-active]="lang.currentLang() === 'km'"
        [attr.aria-pressed]="lang.currentLang() === 'km'"
        (click)="lang.switchLang('km')"
      >ខ្មែរ</button>
    </div>
  `,
  styles: [
    `
      .lang-btn {
        min-width: 40px;
        height: 30px;
        padding: 0 8px;
        border: none;
        border-radius: 6px;
        background: transparent;
        color: var(--v-text-muted);
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        transition: background-color 0.15s ease, color 0.15s ease;
      }
      .lang-btn:hover { background: var(--v-surface-3); }
      .lang-btn.is-active {
        background: var(--v-brand);
        color: var(--v-on-brand);
      }
      .lang-btn:focus-visible {
        outline: 2px solid var(--v-accent);
        outline-offset: 2px;
      }
    `,
  ],
})
export class LanguageToggleComponent {
  readonly lang = inject(LanguageService);
}

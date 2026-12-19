import { Directive, ElementRef, inject, signal } from '@angular/core';

@Directive({
  selector: '[appPlanViewFullscreen]',
  exportAs: 'planViewFullscreen',
  host: {
    '[class.plan-view-expanded]': 'expanded()',
    '(document:fullscreenchange)': 'sync()',
    '(document:keydown.escape)': 'escape()',
  },
})
export class PlanViewFullscreen {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private fallback = false;
  readonly expanded = signal(false);
  readonly notice = signal('');

  async toggle(): Promise<void> {
    this.notice.set('');
    if (this.fallback) {
      this.escape();
      return;
    }
    if (document.fullscreenElement === this.element) {
      try {
        await document.exitFullscreen();
      } catch {
        this.notice.set('Non riesco a chiudere lo schermo intero. Premi Esc.');
      }
      return;
    }
    if (document.fullscreenEnabled && typeof this.element.requestFullscreen === 'function') {
      try {
        await this.element.requestFullscreen();
        return;
      } catch {
        this.notice.set('Il browser non consente lo schermo intero: vista espansa nella pagina.');
      }
    } else {
      this.notice.set('Schermo intero non disponibile: vista espansa nella pagina.');
    }
    this.fallback = true;
    this.sync();
  }

  sync(): void {
    this.expanded.set(this.fallback || document.fullscreenElement === this.element);
  }

  escape(): void {
    if (this.fallback) {
      this.fallback = false;
      this.notice.set('');
      this.sync();
    }
  }
}

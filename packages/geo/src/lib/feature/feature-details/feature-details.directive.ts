import {
  AfterViewInit,
  Directive,
  ElementRef,
  OnDestroy,
  Renderer2,
  inject,
  output
} from '@angular/core';

@Directive({
  // This directive allow to view the route between the user coordinates and the feature
  selector: '[igoFeatureDetailsDirective]'
})
export class FeatureDetailsDirective implements AfterViewInit, OnDestroy {
  private el = inject(ElementRef<HTMLElement>);
  private renderer = inject(Renderer2);
  private removeClickListener?: () => void;

  readonly routingEvent = output<void>();

  ngAfterViewInit(): void {
    this.removeClickListener = this.renderer.listen(
      this.el.nativeElement,
      'click',
      (event: Event) => this.onClick(event)
    );
  }

  ngOnDestroy(): void {
    this.removeClickListener?.();
  }

  private onClick(event: Event): void {
    if (!(event.target instanceof Element)) {
      return;
    }

    if (!event.target.closest('span.routing')) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    this.routingEvent.emit();
  }
}

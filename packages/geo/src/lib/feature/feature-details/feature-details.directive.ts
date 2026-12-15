import { Directive, output } from '@angular/core';

@Directive({
  // This directive allow to view the route between the user coordinates and the feature
  selector: '[igoFeatureDetailsDirective]',
  host: {
    '(click)': 'onClick($event)'
  }
})
export class FeatureDetailsDirective {
  readonly routingEvent = output<void>();

  protected onClick(event: Event): void {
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

import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { FeatureDetailsDirective } from './feature-details.directive';

@Component({
  template: `
    <div
      igoFeatureDetailsDirective
      (routingEvent)="onRouting()"
      (click)="onHostClick()"
    >
      <span class="routing"><b class="icon">go</b></span>
      <span class="other">other</span>
    </div>
  `,
  imports: [FeatureDetailsDirective]
})
class TestHostComponent {
  onRouting = vi.fn();
  onHostClick = vi.fn();
}

describe('FeatureDetailsDirective', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let host: TestHostComponent;
  let element: HTMLElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(TestHostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
  });

  it('should emit routingEvent when clicking on span.routing', () => {
    element.querySelector<HTMLElement>('span.routing')!.click();

    expect(host.onRouting).toHaveBeenCalledTimes(1);
  });

  it('should emit routingEvent when clicking on a child of span.routing', () => {
    element.querySelector<HTMLElement>('b.icon')!.click();

    expect(host.onRouting).toHaveBeenCalledTimes(1);
  });

  it('should not emit routingEvent when clicking elsewhere', () => {
    element.querySelector<HTMLElement>('span.other')!.click();

    expect(host.onRouting).not.toHaveBeenCalled();
  });

  it('should prevent default behavior of the routing click', () => {
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    element.querySelector<HTMLElement>('span.routing')!.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
  });
});

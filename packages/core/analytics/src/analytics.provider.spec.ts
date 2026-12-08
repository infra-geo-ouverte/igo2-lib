import { TestBed } from '@angular/core/testing';

import { ANALYTICS_ADAPTERS, AnalyticsAdapter } from './analytics.interface';
import { provideAnalytics } from './analytics.provider';
import { AnalyticsService } from './analytics.service';

describe('provideAnalytics', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('forwards tracking calls to every configured adapter', () => {
    const adapter: AnalyticsAdapter = {
      setUser: vi.fn(),
      trackSearch: vi.fn(),
      trackEvent: vi.fn(),
      trackLayer: vi.fn()
    };

    TestBed.configureTestingModule({
      providers: [
        provideAnalytics({
          providers: [
            {
              provide: ANALYTICS_ADAPTERS,
              useValue: adapter,
              multi: true
            }
          ]
        })
      ]
    });

    const analytics = TestBed.inject(AnalyticsService);
    analytics.setUser(null);
    analytics.trackSearch('parks', 3);
    analytics.trackEvent('tool', 'activate', 'search');
    analytics.trackLayer('layer', 'add', { name: 'parks' });

    expect(adapter.setUser).toHaveBeenCalledWith(null, undefined);
    expect(adapter.trackSearch).toHaveBeenCalledWith('parks', 3);
    expect(adapter.trackEvent).toHaveBeenCalledWith(
      'tool',
      'activate',
      'search'
    );
    expect(adapter.trackLayer).toHaveBeenCalledWith('layer', 'add', {
      name: 'parks'
    });
  });
});
